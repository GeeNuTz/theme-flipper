// The standalone app around the converter: dashboard API, request guard, library, settings,
// the optional Telegram bot's parsing, and the network rule for links from chats.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.THEMEFLIP_DATA = mkdtempSync(join(tmpdir(), 'tf-'));
delete process.env.THEMEFLIP_BOT_TOKEN;
const { server } = await import('../bin/serve.mjs');
const TG = await import('../src/telegram.mjs');
const { fetchText } = await import('../src/fetch.mjs');

const CSS = '/**\n * @name Night Test\n */\n:root{--background-primary:#101018;--background-secondary:#16161f;--text-normal:#e0e0f0;--brand-500:#8a5cf6}\n.theme-light{--background-primary:#fafafa;--text-normal:#202020}';

await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const call = (path, opts = {}) => fetch(base + path, { ...opts, headers: { 'content-type': 'application/json', ...(opts.headers || {}) } });
test.after(() => server.close());

test('flip: CSS to Revenge keeps dark and light, reports contrast', async () => {
  const r = await call('/api/flip', { method: 'POST', body: JSON.stringify({ text: CSS, target: 'json' }) });
  const j = await r.json();
  assert.equal(r.status, 200);
  assert.equal(j.target, 'revenge');
  assert.equal(j.name, 'Night Test');
  const v = JSON.parse(j.value);
  assert.deepEqual(v.semanticColors.BACKGROUND_PRIMARY.slice(0, 2), ['#101018', '#fafafa']);
  assert.ok(j.report.contrast.length >= 1);
});

test('flip: an edited swatch is what gets exported', async () => {
  const r = await call('/api/flip', { method: 'POST', body: JSON.stringify({ text: CSS, target: 'css', overrides: { BACKGROUND_PRIMARY: { dark: '#000000' } } }) });
  const j = await r.json();
  assert.match(j.value, /--background-primary:\s*#000000/);
});

test('guard: other sites and other hosts are refused, plain-text posts too', async () => {
  assert.equal((await call('/api/flip', { method: 'POST', headers: { origin: 'https://evil.example' }, body: '{}' })).status, 403);
  assert.equal((await fetch(base + '/api/flip', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: '{}' })).status, 415);
  // fetch() will not send a foreign Host header; a raw request will (that is what DNS rebinding does)
  const { request } = await import('node:http');
  const status = await new Promise((resolve) => request({ host: '127.0.0.1', port: server.address().port, path: '/api/status', headers: { host: 'evil.example' } }, (res) => { res.resume(); resolve(res.statusCode); }).end());
  assert.equal(status, 403);
});

test('library: a flipped file is saved and listed; removing works', async () => {
  const add = await (await call('/api/themes', { method: 'POST', body: JSON.stringify({ text: CSS, filename: 'Night-Test.theme.css', variants: 'base' }) })).json();
  assert.equal(add.theme.id, 'night-test');
  assert.equal(add.theme.accent, '#8a5cf6');
  const list = await (await call('/api/themes')).json();
  assert.equal(list.themes.length, 1);
  const del = await (await call('/api/themes/night-test', { method: 'DELETE' })).json();
  assert.equal(del.themes.length, 0);
});

test('settings: a malformed token or chat id is refused; a good one is saved masked', async () => {
  assert.equal((await call('/api/settings', { method: 'POST', body: JSON.stringify({ botToken: 'nope' }) })).status, 400);
  assert.equal((await call('/api/settings', { method: 'POST', body: JSON.stringify({ allowedChats: 'abc' }) })).status, 400);
  const ok = await (await call('/api/settings', { method: 'POST', body: JSON.stringify({ botToken: '123456789:AAEexampleexampleexampleexample12', allowedChats: '1036162174, -1001234567890' }) })).json();
  assert.equal(ok.bot.configured, true);
  assert.equal(ok.bot.token, '123456789:…le12');
  assert.deepEqual(ok.bot.allowedChats, ['1036162174', '-1001234567890']);
  const off = await (await call('/api/settings', { method: 'POST', body: JSON.stringify({ botToken: '' }) })).json();
  assert.equal(off.bot.configured, false);
});

test('telegram: /flip arguments, file names, and the default direction', () => {
  assert.deepEqual(TG.parseFlipArgs('/flip@MissBot https://x.y/a.css json fill'), { link: 'https://x.y/a.css', target: 'revenge', fill: true });
  assert.deepEqual(TG.parseFlipArgs('comfy'), { link: null, target: 'comfy', fill: false });
  assert.equal(TG.outName('Night Test', 'revenge'), 'Night-Test-Revenge.json');
  assert.equal(TG.outName('x', 'css'), 'x.theme.css');
  const out = TG.flipForChat(CSS, { filename: 'Night.theme.css' });
  assert.equal(out.target, 'revenge');            // a CSS file flips to mobile by default
  assert.match(out.caption, /Night Test/);
});

test('links from Telegram never reach the local network', async () => {
  await assert.rejects(fetchText('http://127.0.0.1:1/x.css'), /local network/);
  await assert.rejects(fetchText('http://192.168.0.10:8788/'), /local network/);
  await assert.rejects(fetchText('file:///etc/passwd'), /http/);
});
