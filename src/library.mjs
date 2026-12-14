// The theme library: the list the dashboard shows and the Telegram /themes command answers with.
// Same file shape as the Madame Haze bot's data/themes.json, so a library can be copied either way.
//   { themes: [{ id, name, variants, description, css, revenge, url, accent, background, source }] }
import { join } from 'node:path';
import { DATA, readJson, writeJson } from './store.mjs';
import { analyze, flatOf } from './formats.mjs';
import { fetchText } from './fetch.mjs';

const FILE = join(DATA, 'themes.json');

export function list() {
  const d = readJson(FILE, { themes: [] });
  return Array.isArray(d.themes) ? d.themes : [];
}
function save(themes) { writeJson(FILE, { themes }); return themes; }

const slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'theme';

/** Add (or update by id) a theme read from a file's text. */
export function addFromText(text, { url = '', filename = '', name = '', variants = '' } = {}) {
  const base = String(filename || url.split('?')[0].split('/').pop() || 'theme').replace(/\.(theme\.)?(css|json)$/i, '').replace(/-Revenge$/i, '');
  const model = analyze(text, { filename: filename || url.split('?')[0], name: name || base });
  const f = flatOf(model);
  const entry = {
    id: slug(name || model.name || base),
    name: String(name || model.name || base).slice(0, 60),
    variants: String(variants || '').slice(0, 120),
    description: String(model.description || '').slice(0, 200) || undefined,
    css: model.from === 'css' && url ? url : '',
    revenge: model.from === 'revenge' && url ? url : '',
    url: url || '',
    accent: f.accent || '#7289da',
    background: f.background || '#0d0e12',
    source: model.from === 'comfy' ? 'comfyui' : model.from,
    addedAt: Date.now(),
  };
  const themes = list();
  const i = themes.findIndex((x) => x.id === entry.id);
  if (i === -1) themes.push(entry); else themes[i] = { ...themes[i], ...entry, css: entry.css || themes[i].css, revenge: entry.revenge || themes[i].revenge };
  save(themes);
  return entry;
}

export async function addFromUrl(url, opts = {}) {
  const got = await fetchText(url, { allowPrivate: opts.allowPrivate === true });
  return addFromText(got.text, { ...opts, url: got.url, filename: got.name });
}

export function remove(id) { return save(list().filter((t) => t.id !== id)); }

export function update(id, patch) {
  const themes = list();
  const t = themes.find((x) => x.id === id);
  if (!t) throw new Error('no such theme');
  for (const k of ['name', 'variants', 'description', 'css', 'revenge']) if (typeof patch[k] === 'string') t[k] = patch[k].slice(0, k === 'description' ? 200 : 300);
  save(themes);
  return t;
}
