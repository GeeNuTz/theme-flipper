// Optional Telegram bot for the standalone flipper — the same /flip and /themes the Madame Haze bot
// has, without needing the bot. No dependencies: long polling with fetch, files with FormData.
//
//   /flip <link> [css|json|comfy|flat] [fill]    convert a theme from a link
//   send a .css / .json file (caption: json, fill …) or reply /flip json to one
//   /themes                                       the library from the dashboard
//
// It runs only when a token is set (THEMEFLIP_BOT_TOKEN or Settings). With allowed chats set, every
// other chat is ignored. Links from chats are never fetched from the local network (src/fetch.mjs).
import { convert, THEME_FLIP_VERSION } from './formats.mjs';
import { fetchText } from './fetch.mjs';
import { botToken, allowedChats } from './store.mjs';
import * as Library from './library.mjs';

const TARGETS = { css: 'css', json: 'revenge', revenge: 'revenge', mobile: 'revenge', comfy: 'comfy', comfyui: 'comfy', flat: 'flat' };

/** "/flip@MyBot https://x/y.css json fill" → { link, target, fill } — pure, tested. */
export function parseFlipArgs(text = '') {
  const parts = String(text).trim().split(/\s+/).filter(Boolean);
  if (parts[0] && parts[0].startsWith('/')) parts.shift();
  let link = null; let target = null; let fill = false;
  for (const p of parts) {
    const w = p.toLowerCase();
    if (/^https?:\/\//i.test(p)) link = p;
    else if (TARGETS[w]) target = TARGETS[w];
    else if (w === 'fill') fill = true;
  }
  return { link, target, fill };
}

/** File name for a converted theme, matching the dashboard's export. */
export function outName(name, target) {
  const base = String(name || 'theme').replace(/[^\w.-]+/g, '-').replace(/^-|-$/g, '') || 'theme';
  return target === 'css' ? `${base}.theme.css` : target === 'revenge' ? `${base}-Revenge.json` : target === 'comfy' ? `${base}-ComfyUI.json` : `${base}.json`;
}

/** Convert and describe, for both the bot and tests. Default target is the other side of the source. */
export function flipForChat(text, { filename = '', target = null, fill = false } = {}) {
  const guess = /\.json$/i.test(filename) || /^\s*[{[]/.test(text) ? 'css' : 'revenge';
  const out = convert(text, { filename, target: target || guess, name: String(filename || 'theme').replace(/\.(theme\.)?(css|json)$/i, '').replace(/-Revenge$/i, ''), fill });
  const r = out.report;
  const value = typeof out.value === 'string' ? out.value : JSON.stringify(out.value, null, 2) + '\n';
  const lines = [
    `🎛 <b>${esc(r.name || 'theme')}</b> · ${out.from} → ${out.target}`,
    `${r.semantic} Discord colours · ${r.raw} palette · ${r.custom} custom${r.light ? ' · dark + light' : ''}${r.derived ? ` · ${r.derived} derived` : ''}`,
  ];
  const weak = (r.contrast || []).filter((c) => !c.ok);
  if (weak.length) lines.push(`⚠ low contrast: ${weak.map((c) => `${c.pair.toLowerCase().replace(/_/g, ' ')} ${c.ratio}:1`).slice(0, 3).join(', ')}`);
  for (const n of (out.notes || []).slice(0, 4)) lines.push(`· ${esc(n)}`);
  return { file: outName(r.name, out.target), value, caption: lines.join('\n').slice(0, 1000), target: out.target };
}

function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

const HELP = [
  `🎛 <b>Theme flipper</b> v${THEME_FLIP_VERSION}`,
  'Converts Discord themes between desktop CSS (Vencord / BetterDiscord), Revenge JSON (mobile), ComfyUI and a flat palette — every colour, dark and light.',
  '',
  '<code>/flip &lt;link&gt; [css|json|comfy|flat] [fill]</code>',
  'or send a <code>.css</code> / <code>.json</code> file (caption: <code>json</code>, <code>fill</code>…), or reply <code>/flip json</code> to one.',
  '<code>fill</code> adds the colours a theme leaves out, derived from its own and marked.',
  '/themes — the saved library',
].join('\n');

// ---------------------------------------------------------------- the polling loop
export function startBot({ log = console.log } = {}) {
  let stopped = false;
  let offset = 0;
  let current = '';
  let me = null;
  const state = { running: false, username: null, error: null, from: null, handled: 0 };

  const api = async (method, payload, token) => {
    const isForm = payload instanceof FormData;
    const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST', body: isForm ? payload : JSON.stringify(payload || {}),
      headers: isForm ? undefined : { 'content-type': 'application/json' },
      signal: AbortSignal.timeout(method === 'getUpdates' ? 40000 : 30000),
    });
    const j = await r.json().catch(() => ({}));
    if (!j.ok) { const e = new Error(j.description || `HTTP ${r.status}`); e.code = j.error_code; throw e; }
    return j.result;
  };

  async function handle(msg, token) {
    const chatId = msg.chat && msg.chat.id;
    const allow = allowedChats();
    if (allow.length && !allow.includes(String(chatId))) return;          // not one of ours: stay silent
    const text = msg.text || msg.caption || '';
    const cmd = (text.match(/^\/([a-z_]+)(?:@\w+)?/i) || [])[1];
    const reply = (t) => api('sendMessage', { chat_id: chatId, text: t, parse_mode: 'HTML', disable_web_page_preview: true, reply_to_message_id: msg.message_id }, token).catch(() => {});

    if (cmd === 'start' || cmd === 'help') return reply(HELP);
    if (cmd === 'themes') {
      const t = Library.list().filter((x) => x.source !== 'comfyui');
      if (!t.length) return reply('No themes saved yet. Add some in the dashboard.');
      return reply(['🎨 <b>Themes</b>', ...t.map((x) => `• <b>${esc(x.name)}</b>${x.variants ? ` <i>(${esc(x.variants)})</i>` : ''}`
        + `${x.css ? ` — <a href="${esc(x.css)}">desktop</a>` : ''}${x.revenge ? ` · <a href="${esc(x.revenge)}">mobile</a>` : ''}${!x.css && !x.revenge && x.url ? ` — <a href="${esc(x.url)}">file</a>` : ''}`)].join('\n'));
    }

    const doc = msg.document || (cmd === 'flip' && msg.reply_to_message && msg.reply_to_message.document) || null;
    if (cmd !== 'flip' && !doc) return;
    const args = parseFlipArgs(text);
    let source;
    try {
      if (doc) {
        if (doc.file_size > 3 * 1024 * 1024) return reply('That file is over 3 MB.');
        if (!/\.(css|json)$/i.test(doc.file_name || '')) return reply('Send a <code>.css</code> or <code>.json</code> theme file.');
        const f = await api('getFile', { file_id: doc.file_id }, token);
        const r = await fetch(`https://api.telegram.org/file/bot${token}/${f.file_path}`, { signal: AbortSignal.timeout(20000) });
        source = { text: await r.text(), name: doc.file_name };
      } else if (args.link) {
        source = await fetchText(args.link, { allowPrivate: false, agent: 'theme-flipper-bot' });
      } else {
        return reply(HELP);
      }
      const out = flipForChat(source.text, { filename: source.name, target: args.target, fill: args.fill });
      const form = new FormData();
      form.append('chat_id', String(chatId));
      form.append('caption', out.caption);
      form.append('parse_mode', 'HTML');
      form.append('reply_to_message_id', String(msg.message_id));
      form.append('document', new Blob([out.value], { type: out.target === 'css' ? 'text/css' : 'application/json' }), out.file);
      await api('sendDocument', form, token);
      state.handled += 1;
    } catch (e) {
      return reply(`Could not flip that: ${esc(e.message || e)}`);
    }
  }

  (async () => {
    while (!stopped) {
      const { token, from } = botToken();
      if (!token) { state.running = false; state.username = null; await sleep(5000); continue; }
      try {
        if (token !== current) {
          me = await api('getMe', {}, token);
          current = token; offset = 0;
          state.username = me.username; state.from = from; state.error = null; state.running = true;
          await api('setMyCommands', { commands: [
            { command: 'flip', description: 'convert a theme: /flip <link> [css|json|comfy|flat] [fill]' },
            { command: 'themes', description: 'the saved theme library' },
            { command: 'help', description: 'how to use the flipper' },
          ] }, token).catch(() => {});
          log(`telegram: @${me.username} is listening (${from})`);
        }
        const updates = await api('getUpdates', { offset, timeout: 30, allowed_updates: ['message'] }, token);
        for (const u of updates) {
          offset = u.update_id + 1;
          if (u.message) await handle(u.message, token).catch((e) => log(`telegram: ${e.message}`));
        }
      } catch (e) {
        state.error = e.message; state.running = false;
        if (e.code === 401 || e.code === 404) { current = ''; log('telegram: the token was refused — check it in Settings'); await sleep(30000); }
        else if (e.code === 409) { log('telegram: another program is reading this bot (webhook or a second copy) — pausing 60 s'); await sleep(60000); }
        else await sleep(5000);
      }
    }
  })();

  return { state, stop() { stopped = true; } };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
