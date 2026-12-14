// Where the app keeps its files, and how it writes them.
//
//   THEMEFLIP_DATA=/path   folder for themes.json and config.json (the desktop app passes its user folder)
//   default                ./data next to the repo
//
// Writes are atomic (tmp file, then rename) with the previous file kept as .bak, the same rule the
// bot and SiteSentry follow: a crash mid-write never leaves a half file behind.
import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync, copyFileSync, chmodSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const DATA = process.env.THEMEFLIP_DATA || join(ROOT, 'data');
export const VERSION = (() => { try { return JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version; } catch { return '?'; } })();

export function readJson(file, fallback) {
  for (const f of [file, `${file}.bak`]) {
    try { return JSON.parse(readFileSync(f, 'utf8')); } catch { /* missing or damaged: try the backup */ }
  }
  return fallback;
}

export function writeJson(file, data, { secret = false } = {}) {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}`;
  writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', { mode: secret ? 0o600 : 0o644 });
  if (existsSync(file)) { try { copyFileSync(file, `${file}.bak`); if (secret) chmodSync(`${file}.bak`, 0o600); } catch { /* best effort */ } }
  renameSync(tmp, file);
}

// ---------------------------------------------------------------- settings
// The Telegram bot is optional. Its token comes from THEMEFLIP_BOT_TOKEN, or from the Settings
// panel (saved in config.json, mode 600, never sent back to the page in full).
const CONFIG = join(DATA, 'config.json');
const DEFAULTS = { botToken: '', allowedChats: [], botEnabled: true };

export function loadConfig() {
  const c = { ...DEFAULTS, ...readJson(CONFIG, {}) };
  if (!Array.isArray(c.allowedChats)) c.allowedChats = [];
  return c;
}
export function saveConfig(patch) {
  const c = { ...loadConfig(), ...patch };
  writeJson(CONFIG, c, { secret: true });
  return c;
}
/** The token in use, and where it came from. The environment wins over the file. */
export function botToken() {
  if (process.env.THEMEFLIP_BOT_TOKEN) return { token: process.env.THEMEFLIP_BOT_TOKEN, from: 'env' };
  const c = loadConfig();
  return c.botToken ? { token: c.botToken, from: 'settings' } : { token: '', from: null };
}
export function allowedChats() {
  const env = String(process.env.THEMEFLIP_ALLOWED_CHATS || '').split(',').map((x) => x.trim()).filter(Boolean);
  return env.length ? env : loadConfig().allowedChats.map(String);
}
export function mask(token) { return token ? `${token.split(':')[0]}:…${token.slice(-4)}` : ''; }
