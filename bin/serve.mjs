#!/usr/bin/env node
// Theme flipper — dashboard, library and (optional) Telegram bot in one process.
//
//   node bin/serve.mjs                         http://127.0.0.1:8790
//   THEMEFLIP_PORT=9000 node bin/serve.mjs
//   THEMEFLIP_HOST=0.0.0.0 THEMEFLIP_TOKEN=secret node bin/serve.mjs    reachable on the LAN
//   THEMEFLIP_BOT_TOKEN=123:abc node bin/serve.mjs                      also answer /flip in Telegram
//
// The converter is src/formats.mjs — the same file the Madame Haze bot ships as lib/theme-flip.mjs.
// The page is bin/page.html. No build step, no dependencies.
import http from 'node:http';
import { readFileSync, realpathSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { convert, detect, THEME_FLIP_VERSION } from '../src/formats.mjs';
import { fetchText } from '../src/fetch.mjs';
import * as Library from '../src/library.mjs';
import { DATA, VERSION, saveConfig, botToken, allowedChats, mask } from '../src/store.mjs';
import { startBot } from '../src/telegram.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.THEMEFLIP_PORT) || 8790;
const HOST = process.env.THEMEFLIP_HOST || '127.0.0.1';
const TOKEN = process.env.THEMEFLIP_TOKEN || '';
const PAGE = readFileSync(join(HERE, 'page.html'), 'utf8');

const json = (res, code, body) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };
const body = (req) => new Promise((resolve) => { let b = ''; req.on('data', (c) => { b += c; if (b.length > 4e6) req.destroy(); }); req.on('end', () => { try { resolve(JSON.parse(b || '{}')); } catch { resolve({}); } }); });

// ---------------------------------------------------------------- request guard (same as the bot and SiteSentry)
// Without it any web page open in the browser could POST here, and with THEMEFLIP_HOST=0.0.0.0
// /api/fetch would be an open proxy into the LAN.
function isPrivateHost(hostHeader) {
  const h = String(hostHeader || '').toLowerCase().replace(/:\d+$/, '').replace(/^\[|\]$/g, '');
  if (!h) return false;
  if (h === 'localhost' || h === '::1' || /^127\./.test(h)) return true;
  if (/^10\./.test(h) || /^192\.168\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h) || /^169\.254\./.test(h)) return true;
  if (/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(h)) return true;
  if (/^f[cd][0-9a-f]{2}:/.test(h) || /^fe80:/.test(h)) return true;
  return /\.local$|\.ts\.net$|\.lan$|\.home$/.test(h);
}
export function guard(req) {
  const hostHeader = String(req.headers.host || '');
  const hostOnly = hostHeader.toLowerCase().replace(/:\d+$/, '');
  const extra = String(process.env.THEMEFLIP_ALLOWED_HOSTS || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
  if (!isPrivateHost(hostHeader) && !extra.includes(hostOnly)) return [403, `unknown host "${hostOnly}" (add it to THEMEFLIP_ALLOWED_HOSTS if this is yours)`];
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    const origin = req.headers.origin;
    if (origin) { let oh = ''; try { oh = new URL(origin).host.toLowerCase(); } catch { /* junk */ } if (oh !== hostHeader.toLowerCase()) return [403, 'cross-site request refused']; }
    if (req.headers['sec-fetch-site'] === 'cross-site') return [403, 'cross-site request refused'];
    if (!/^application\/json\b/i.test(String(req.headers['content-type'] || ''))) return [415, 'send JSON (content-type: application/json)'];
  }
  return null;
}

let BOT = null;

// Releases are tagged vX.Y.Z on GitHub (THEMEFLIP_REPO, default GeeNuTz/theme-flipper). Checked at most
// once an hour; a private repo or no network just says "could not check", it never blocks anything.
const REPO = process.env.THEMEFLIP_REPO || 'GeeNuTz/theme-flipper';
let updateCache = { at: 0, value: null };
const newer = (a, b) => { const p = (v) => String(v).replace(/^v/, '').split('.').map((x) => parseInt(x, 10) || 0); const [x, y] = [p(a), p(b)]; for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
async function checkUpdates(force = false) {
  if (!force && updateCache.value && Date.now() - updateCache.at < 3600e3) return updateCache.value;
  let value;
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { 'user-agent': 'theme-flipper', accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(10000) });
    if (r.status === 404) value = { current: VERSION, repo: REPO, error: 'no public release found (the repo may be private, or nothing is released yet)' };
    else if (!r.ok) value = { current: VERSION, repo: REPO, error: `GitHub answered ${r.status}` };
    else {
      const j = await r.json();
      const latest = String(j.tag_name || '').replace(/^v/, '');
      value = {
        current: VERSION, latest, repo: REPO, available: newer(latest, VERSION), url: j.html_url, published: j.published_at,
        notes: String(j.body || '').slice(0, 1500),
        assets: (j.assets || []).map((a) => ({ name: a.name, url: a.browser_download_url, size: a.size })),
      };
    }
  } catch (e) { value = { current: VERSION, repo: REPO, error: `could not reach GitHub (${e.message})` }; }
  updateCache = { at: Date.now(), value };
  return value;
}
const botState = () => {
  const { token, from } = botToken();
  const s = BOT ? BOT.state : {};
  return { configured: !!token, from, token: mask(token), username: s.username || null, running: !!s.running, error: s.error || null,
    handled: s.handled || 0, allowedChats: allowedChats(), allowedFromEnv: !!process.env.THEMEFLIP_ALLOWED_CHATS };
};

export const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const blocked = guard(req);
  if (blocked) return json(res, blocked[0], { error: blocked[1] });
  if (url.pathname === '/' && req.method === 'GET') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    return res.end(PAGE);
  }
  if (!url.pathname.startsWith('/api/')) return json(res, 404, { error: 'not found' });
  if (TOKEN && req.headers['x-themeflip-token'] !== TOKEN) return json(res, 401, { error: 'token required' });

  try {
    if (url.pathname === '/api/status' && req.method === 'GET') {
      return json(res, 200, { version: VERSION, engine: THEME_FLIP_VERSION, data: DATA, themes: Library.list().length, bot: botState() });
    }

    // the converter — same request and answer as the bot's /api/flip, so the page code is shared
    if (url.pathname === '/api/flip' && req.method === 'POST') {
      const b = await body(req);
      const text = String(b.text || '');
      if (!text.trim()) return json(res, 400, { error: 'paste a theme first' });
      const want = String(b.target || 'css').toLowerCase();
      const target = want === 'json' ? 'revenge' : want;
      if (!['css', 'revenge', 'comfy', 'flat'].includes(target)) return json(res, 400, { error: 'target must be css, json, comfy or flat' });
      const out = convert(text, {
        filename: String(b.filename || ''), target, name: String(b.name || 'theme'),
        fill: b.fill === true, overrides: b.overrides && typeof b.overrides === 'object' ? b.overrides : null,
      });
      const f = out.report.flat;
      return json(res, 200, {
        from: out.from, target: out.target,
        value: typeof out.value === 'string' ? out.value : JSON.stringify(out.value, null, 2) + '\n',
        name: out.report.name, accent: f.accent, background: f.background, text: f.text, description: out.report.description || '',
        notes: out.notes || [], report: out.report, version: THEME_FLIP_VERSION,
      });
    }
    // 1.0 clients and scripts posted here
    if (url.pathname === '/api/convert' && req.method === 'POST') {
      const b = await body(req);
      const out = convert(String(b.text || ''), { filename: String(b.filename || ''), target: b.target === 'json' ? 'revenge' : String(b.target || 'css'), name: String(b.name || 'theme') });
      return json(res, 200, { from: out.from, target: out.target, notes: out.notes || [], value: typeof out.value === 'string' ? out.value : JSON.stringify(out.value, null, 2) + '\n' });
    }

    if (url.pathname === '/api/fetch' && req.method === 'POST') {
      const b = await body(req);
      // the dashboard is yours: a theme on your own LAN is fine here (never from Telegram)
      const got = await fetchText(String(b.url || ''), { allowPrivate: true });
      return json(res, 200, { text: got.text, name: got.name });
    }

    if (url.pathname === '/api/detect' && req.method === 'POST') {
      const b = await body(req);
      return json(res, 200, { format: detect(String(b.text || ''), String(b.filename || '')) });
    }

    // ---------------- library (what /themes answers with)
    if (url.pathname === '/api/themes' && req.method === 'GET') return json(res, 200, { themes: Library.list() });
    if (url.pathname === '/api/themes' && req.method === 'POST') {
      const b = await body(req);
      const entry = b.url
        ? await Library.addFromUrl(String(b.url), { name: b.name, variants: b.variants, allowPrivate: true })
        : Library.addFromText(String(b.text || ''), { name: b.name, variants: b.variants, filename: b.filename });
      return json(res, 200, { ok: true, theme: entry, themes: Library.list() });
    }
    const tm = url.pathname.match(/^\/api\/themes\/([a-z0-9-]+)$/);
    if (tm && req.method === 'DELETE') return json(res, 200, { ok: true, themes: Library.remove(tm[1]) });
    if (tm && req.method === 'PATCH') { const b = await body(req); return json(res, 200, { ok: true, theme: Library.update(tm[1], b), themes: Library.list() }); }

    // ---------------- updates: is there a newer release on GitHub?
    if (url.pathname === '/api/updates' && req.method === 'GET') return json(res, 200, await checkUpdates(url.searchParams.get('force') === '1'));

    // ---------------- settings: the optional Telegram bot
    if (url.pathname === '/api/settings' && req.method === 'GET') return json(res, 200, { bot: botState(), tokenFromEnv: !!process.env.THEMEFLIP_BOT_TOKEN });
    if (url.pathname === '/api/settings' && req.method === 'POST') {
      const b = await body(req);
      const patch = {};
      if (typeof b.botToken === 'string') {
        const t = b.botToken.trim();
        if (t && !/^\d{5,}:[A-Za-z0-9_-]{30,}$/.test(t)) return json(res, 400, { error: 'that does not look like a bot token (123456:ABC…) — get one from @BotFather' });
        patch.botToken = t;
      }
      if (b.allowedChats !== undefined) {
        const list = (Array.isArray(b.allowedChats) ? b.allowedChats : String(b.allowedChats).split(/[\s,]+/)).map((x) => String(x).trim()).filter(Boolean);
        if (list.some((x) => !/^-?\d{3,20}$/.test(x))) return json(res, 400, { error: 'chat ids are numbers, like 123456789 or -1001234567890' });
        patch.allowedChats = list;
      }
      saveConfig(patch);
      return json(res, 200, { ok: true, bot: botState() });
    }

    return json(res, 404, { error: 'not found' });
  } catch (e) {
    return json(res, 400, { error: String(e.message || e) });
  }
});

// Started directly (not imported by a test): listen, and run the bot if one is configured.
const isMain = (() => { try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } })();
if (isMain) {
  server.listen(PORT, HOST, () => {
    console.log(`Theme flipper ${VERSION} (engine ${THEME_FLIP_VERSION}): http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}/`);
    console.log(`data: ${DATA}`);
    if (HOST !== '127.0.0.1' && HOST !== 'localhost' && !TOKEN) console.log('warning: reachable from other devices without THEMEFLIP_TOKEN');
  });
  if (process.env.THEMEFLIP_NO_BOT !== '1') BOT = startBot();
}
