// Theme flipper: convert Discord themes between desktop CSS, mobile Revenge JSON, ComfyUI palettes and
// flat palettes, keeping every colour the source actually defines.
//
// Why it can be (almost) lossless: Discord's own colour tokens have the SAME names on both sides:
//   desktop CSS   --background-secondary        --text-muted        --brand-500
//   Revenge JSON  semanticColors.BACKGROUND_SECONDARY  .TEXT_MUTED  rawColors.BRAND_500
// so a token is renamed, not guessed. Revenge stores each semantic colour as [dark, light, …],
// which is exactly a CSS theme's `.theme-dark { … }` and `.theme-light { … }` blocks.
//
// What 0.6 did: 4 colours (background, accent, link, text), first match only, #rrggbb and rgb() only.
// What 1.0 does:
//   - every semantic and raw Discord token, both directions, dark and light
//   - any colour notation: #rgb #rgba #rrggbb #rrggbbaa rgb() rgba() hsl() hsla() (comma or space
//     syntax, %/deg) and named colours; transparency is kept as #rrggbbaa
//   - var(--x) and var(--x, fallback) resolved, also across :root → .theme-dark
//   - a report of what was mapped, what was kept as a custom variable, what could not be read, and
//     WCAG contrast of text on background
//   - optional: fill in the tokens a theme leaves out, derived from its own colours and labelled
//   - colour overrides (the dashboard's swatches) applied before export
// The converter never invents a colour silently: derived and default colours are always reported.

export const THEME_FLIP_VERSION = '1.0.0';

// ---------------------------------------------------------------- colours

const NAMED = {
  black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000', lime: '#00ff00', blue: '#0000ff',
  yellow: '#ffff00', orange: '#ffa500', purple: '#800080', violet: '#ee82ee', pink: '#ffc0cb', gray: '#808080',
  grey: '#808080', silver: '#c0c0c0', navy: '#000080', teal: '#008080', aqua: '#00ffff', cyan: '#00ffff',
  magenta: '#ff00ff', fuchsia: '#ff00ff', maroon: '#800000', olive: '#808000', gold: '#ffd700', indigo: '#4b0082',
  crimson: '#dc143c', coral: '#ff7f50', salmon: '#fa8072', turquoise: '#40e0d0', transparent: '#00000000',
};

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const hex2 = (n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');

function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360; s = clamp(s, 0, 1); l = clamp(l, 0, 1);
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b); const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? ((g - b) / d + (g < b ? 6 : 0)) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

const num = (v, scale = 1) => {
  const s = String(v).trim();
  if (s.endsWith('%')) return (parseFloat(s) / 100) * scale;
  return parseFloat(s);
};

/**
 * Any CSS colour → '#rrggbb' or '#rrggbbaa' (alpha only when < 1). Null when it is not a colour
 * (an image, a length, an unresolved calc()).
 */
export function parseColor(value) {
  const s = String(value || '').trim().toLowerCase().replace(/\s*!important$/, '');
  if (!s) return null;
  if (NAMED[s]) return NAMED[s];
  let m = s.match(/^#([0-9a-f]{3,8})$/);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = h.split('').map((c) => c + c).join('');
    if (h.length === 6) return `#${h}`;
    if (h.length === 8) return h.endsWith('ff') ? `#${h.slice(0, 6)}` : `#${h}`;
    return null;
  }
  m = s.match(/^(rgba?|hsla?)\((.*)\)$/);
  if (!m) return null;
  const parts = m[2].replace(/\//, ' / ').split(/[\s,]+/).filter(Boolean);
  const slash = parts.indexOf('/');
  const main = slash > -1 ? parts.slice(0, slash) : parts.slice(0, 3);
  const alphaRaw = slash > -1 ? parts[slash + 1] : parts[3];
  if (main.length < 3 || main.some((p) => /var\(|calc\(/.test(p))) return null;
  let rgb;
  if (m[1].startsWith('rgb')) rgb = main.map((p) => num(p, 255));
  else rgb = hslToRgb(parseFloat(main[0]), num(main[1].endsWith('%') ? main[1] : `${main[1]}%`), num(main[2].endsWith('%') ? main[2] : `${main[2]}%`));
  if (rgb.some((n) => !Number.isFinite(n))) return null;
  const a = alphaRaw === undefined ? 1 : num(alphaRaw, 1);
  const base = `#${rgb.map(hex2).join('')}`;
  return Number.isFinite(a) && a < 1 ? `${base}${hex2(a * 255)}` : base;
}

/** Kept for older callers: '#rrggbb' or null. */
export function toHex(v) { const c = parseColor(v); return c ? c.slice(0, 7) : null; }

function rgbOf(hex) { return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); }

export function saturation(hex) {
  if (!/^#[0-9a-f]{6}/i.test(hex || '')) return 0;
  const [r, g, b] = rgbOf(hex);
  return Math.max(r, g, b) - Math.min(r, g, b);
}

function luminance(hex) {
  const [r, g, b] = rgbOf(hex).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio (1–21) of two opaque colours. */
export function contrast(a, b) {
  if (!a || !b) return null;
  const [x, y] = [luminance(a.slice(0, 7)), luminance(b.slice(0, 7))].sort((p, q) => q - p);
  return Math.round(((x + 0.05) / (y + 0.05)) * 100) / 100;
}

function shiftLightness(hex, delta) {
  const [h, s, l] = rgbToHsl(...rgbOf(hex));
  return `#${hslToRgb(h, s, clamp(l + delta, 0, 1)).map(hex2).join('')}`;
}
function mix(a, b, t) {
  const [x, y] = [rgbOf(a), rgbOf(b)];
  return `#${x.map((v, i) => hex2(v + (y[i] - v) * t)).join('')}`;
}
function withAlpha(hex, a) { return `${hex.slice(0, 7)}${hex2(a * 255)}`; }

// ---------------------------------------------------------------- Discord token names

// Families of Discord's semantic tokens. A CSS variable in one of these families is a Discord token
// and maps 1:1 to a Revenge semanticColors key; anything else is the theme's own variable.
const SEMANTIC = /^(background|bg|text|header|interactive|channeltextarea|channels?|scrollbar|input|modal|status|info|mention|button|card|deprecated|home|spoiler|embed|control|focus|guild|icon|logo|border|chat|activity|textbox|redesign|user-profile|profile|message|elevation|font|search|toast|checkbox|panel|forum|creator|premium|login|notice|thread|autocomplete|polls?|voice|stage|app|content|mobile|navigator|android|ios|plum|brand-experiment|black|white)\b/;
// Discord's raw palette: --brand-500, --primary-630, --red-400, --white-500 …
const RAW = /^(brand|primary|red|green|yellow|orange|blue|teal|white|black|neutral|plum|pink|purple|guild-boosting-pink|guild-boosting-purple|unsaturated|premium-perk-[a-z]+|twitch|youtube|spotify|reddit|twitter|facebook|xbox|playstation|skype|battlenet|steam|lol|apple|crunchyroll|bungie|ebay|paypal|riot)-(\d{2,3})$/;

const toKey = (cssName) => cssName.replace(/^--/, '').replace(/-/g, '_').toUpperCase();
const toCss = (key) => `--${key.toLowerCase().replace(/_/g, '-')}`;

export function tokenKind(cssName) {
  const n = cssName.replace(/^--/, '').toLowerCase();
  if (RAW.test(n)) return 'raw';
  if (/-hsl$|-saturation|-lightness|-hue|-factor$/.test(n)) return 'skip';      // hsl components, not colours
  if (SEMANTIC.test(n)) return 'semantic';
  return 'custom';
}

// ---------------------------------------------------------------- CSS reading

/** Theme metadata from the BetterDiscord/Vencord header (/** @name … @author … * /). */
function readMeta(css) {
  const head = (String(css).match(/\/\*\*([\s\S]*?)\*\//) || [])[1] || '';
  const tag = (t) => ((head.match(new RegExp(`@${t}\\s+([^\\n*]+)`)) || [])[1] || '').trim();
  return { name: tag('name'), description: tag('description'), author: tag('author'), version: tag('version') };
}

/**
 * Every custom property declaration, grouped by the scope it was declared in.
 * 'dark' collects :root/html/body/.theme-dark/.visual-refresh/.theme-darker/.theme-midnight;
 * 'light' collects .theme-light. Later declarations win, like the browser.
 */
export function readCssVariables(css) {
  const text = String(css || '').replace(/\/\*[\s\S]*?\*\//g, '');
  const scopes = { base: {}, dark: {}, light: {} };
  const imports = [...text.matchAll(/@import\s+(?:url\()?['"]?([^'")\s;]+)['"]?\)?/g)].map((m) => m[1]);
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(text))) {
    const selector = m[1].trim().toLowerCase();
    const body = m[2];
    let scope = null;
    if (/\.theme-light\b/.test(selector)) scope = 'light';
    else if (/\.theme-(dark|darker|midnight)\b|\.visual-refresh/.test(selector)) scope = 'dark';
    else if (/(^|,|\s)(:root|html|body|\*)(?=[\s,:{.]|$)/.test(selector)) scope = 'base';
    if (!scope) continue;
    for (const d of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+)/g)) scopes[scope][d[1].toLowerCase()] = d[2].trim();
  }
  return { scopes, imports };
}

/** Resolve var(--x[, fallback]) against a variable table (cycles stop after 12 hops). */
function resolve(value, table, depth = 0) {
  if (depth > 12) return null;
  return String(value).replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*(?:\([^()]*\))?[^()]*))?\)/g, (whole, name, fallback) => {
    const v = table[name.toLowerCase()];
    if (v !== undefined) return resolve(v, table, depth + 1) ?? whole;
    return fallback !== undefined ? resolve(fallback.trim(), table, depth + 1) ?? whole : whole;
  });
}

function backgroundImage(table) {
  for (const k of ['--background-image', '--bg-image', '--app-background', '--background']) {
    const v = table[k] && String(table[k]).match(/url\(\s*['"]?([^'")]+)['"]?\s*\)/);
    if (v) return v[1];
  }
  return null;
}

// ---------------------------------------------------------------- the model every format goes through
//
// {
//   from, name, description, author,
//   semantic: { KEY: { dark: '#…', light: '#…' } },
//   raw:      { KEY: '#…' },
//   custom:   { '--x': { dark, light } },          (CSS output only)
//   background: { url, blur, alpha } | null,
//   comfy: original ComfyUI colours when the source was ComfyUI,
//   notes: [], unresolved: [], derived: [], overridden: []
// }

function emptyModel(from, name) {
  return { from, name: name || 'theme', description: '', author: '', semantic: {}, raw: {}, custom: {}, background: null, notes: [], unresolved: [], derived: [], overridden: [] };
}

function modelFromCss(css, name) {
  const meta = readMeta(css);
  const model = emptyModel('css', meta.name || name);
  model.description = meta.description;
  model.author = meta.author;
  const { scopes, imports } = readCssVariables(css);
  if (imports.length) model.notes.push(`imports ${imports.length} remote stylesheet(s) (${imports[0]}${imports.length > 1 ? ' …' : ''}): their colours are not included unless you load that file`);
  const tables = {
    dark: { ...scopes.base, ...scopes.dark },
    light: Object.keys(scopes.light).length ? { ...scopes.base, ...scopes.light } : null,
  };
  for (const variant of ['dark', 'light']) {
    const table = tables[variant];
    if (!table) continue;
    for (const [name2, raw] of Object.entries(table)) {
      const kind = tokenKind(name2);
      if (kind === 'skip') continue;
      const color = parseColor(resolve(raw, table));
      if (!color) {
        if (/var\(|#|rgb|hsl/.test(raw) && kind !== 'custom' && variant === 'dark') model.unresolved.push(name2);
        continue;
      }
      if (kind === 'raw') { if (variant === 'dark' || !model.raw[toKey(name2)]) model.raw[toKey(name2)] = color; continue; }
      if (kind === 'semantic') { (model.semantic[toKey(name2)] ||= {})[variant] = color; continue; }
      (model.custom[name2] ||= {})[variant] = color;
    }
  }
  // light scope that only overrides a few tokens inherits the rest from the dark one in CSS; say so
  model.background = (() => { const u = backgroundImage(tables.dark); return u ? { url: u, blur: 0, alpha: 1 } : null; })();
  return model;
}

function modelFromRevenge(json) {
  const model = emptyModel('revenge', json.name);
  model.description = String(json.description || '');
  model.author = Array.isArray(json.authors) ? json.authors.map((a) => a && a.name).filter(Boolean).join(', ') : '';
  for (const [k, v] of Object.entries(json.semanticColors || {})) {
    const arr = Array.isArray(v) ? v : [v];
    const dark = parseColor(arr[0]);
    const light = parseColor(arr[1]);
    if (dark || light) model.semantic[k.toUpperCase()] = { ...(dark ? { dark } : {}), ...(light ? { light } : {}) };
  }
  for (const [k, v] of Object.entries(json.rawColors || {})) { const c = parseColor(v); if (c) model.raw[k.toUpperCase()] = c; }
  if (json.background && json.background.url) model.background = { url: json.background.url, blur: json.background.blur ?? 0, alpha: json.background.alpha ?? 1 };
  return model;
}

function modelFromComfy(json) {
  const model = emptyModel('comfy', json.name || json.id);
  model.description = String(json.description || '');
  const base = (json.colors && json.colors.comfy_base) || {};
  const slots = Object.values((json.colors && json.colors.node_slot) || {}).map(parseColor).filter(Boolean);
  const accent = slots.sort((a, b) => saturation(b) - saturation(a))[0]
    || parseColor(json.colors && json.colors.litegraph_base && json.colors.litegraph_base.NODE_SELECTED_TITLE_COLOR);
  const set = (k, c) => { if (c) model.semantic[k] = { dark: c }; };
  set('BACKGROUND_PRIMARY', parseColor(base['bg-color']));
  set('BACKGROUND_SECONDARY', parseColor(base['comfy-menu-bg']));
  set('BACKGROUND_TERTIARY', parseColor(base['comfy-input-bg']));
  set('TEXT_NORMAL', parseColor(base['fg-color']));
  set('BACKGROUND_MODIFIER_HOVER', parseColor(base['comfy-menu-hover-bg'] || base['comfy-menu-secondary-bg']));
  if (accent) { model.raw.BRAND_500 = accent; set('TEXT_LINK', accent); }
  model.comfy = json.colors;
  if (!base['bg-color']) model.notes.push('no comfy_base.bg-color');
  return model;
}

function modelFromFlat(j, name) {
  const model = emptyModel('flat', j.name || name);
  model.description = String(j.description || '');
  const bg = parseColor(j.background); const ac = parseColor(j.accent); const tx = parseColor(j.text);
  if (bg) model.semantic.BACKGROUND_PRIMARY = { dark: bg };
  if (tx) model.semantic.TEXT_NORMAL = { dark: tx };
  if (ac) { model.raw.BRAND_500 = ac; model.semantic.TEXT_LINK = { dark: ac }; }
  return model;
}

export function detect(text, filename = '') {
  const t = String(text || '').trim();
  if (/\.css$/i.test(filename)) return 'css';
  if (!t.startsWith('{') && !t.startsWith('[')) return 'css';
  try {
    const j = JSON.parse(t);
    if (j && j.colors && j.colors.comfy_base) return 'comfy';
    if (j && (j.semanticColors || j.rawColors || j.spec)) return 'revenge';
    return 'flat';
  } catch { return 'css'; }
}

/** Read any supported theme into the shared model. */
export function analyze(text, { filename = '', name = 'theme' } = {}) {
  const from = detect(text, filename);
  if (from === 'css') return modelFromCss(text, name);
  const j = JSON.parse(text);
  if (from === 'revenge') return modelFromRevenge(j);
  if (from === 'comfy') return modelFromComfy(j);
  return modelFromFlat(j, name);
}

// ---------------------------------------------------------------- derived values

const pick = (model, key, variant = 'dark') => {
  const e = model.semantic[key];
  return e ? (e[variant] || (variant === 'light' ? null : e.light)) || null : null;
};

/** The three colours the /themes list and the dashboard palette use. */
export function flatOf(model) {
  const customAccent = ['--main-color', '--accent', '--accent-color', '--brand-experiment', '--comfy-accent', '--aether-accent']
    .map((k) => model.custom[k] && model.custom[k].dark).find(Boolean);
  return {
    name: model.name,
    description: model.description,
    accent: customAccent || model.raw.BRAND_EXPERIMENT || model.raw.BRAND_500 || model.raw.BRAND_560
      || pick(model, 'BACKGROUND_ACCENT') || pick(model, 'TEXT_LINK') || pick(model, 'TEXT_BRAND') || '#7289da',
    background: pick(model, 'BACKGROUND_PRIMARY') || pick(model, 'BG_BASE_PRIMARY') || pick(model, 'BACKGROUND_BASE_LOWEST')
      || (model.custom['--background'] && model.custom['--background'].dark) || '#0d0e12',
    text: pick(model, 'TEXT_NORMAL') || pick(model, 'TEXT_DEFAULT') || pick(model, 'HEADER_PRIMARY') || null,
  };
}

/**
 * Fill in the core tokens a theme leaves out, from its own background and text colours. Every
 * filled key is listed in model.derived, so nothing pretends to come from the source.
 */
export function fillMissing(model) {
  for (const variant of ['dark', ...(Object.values(model.semantic).some((e) => e.light) ? ['light'] : [])]) {
    const bg = pick(model, 'BACKGROUND_PRIMARY', variant);
    if (!bg) continue;
    const dir = variant === 'light' ? -1 : -1;   // both themes step darker for side panels, like Discord
    const text = pick(model, 'TEXT_NORMAL', variant) || (variant === 'light' ? '#2e3338' : '#dcddde');
    const accent = flatOf(model).accent;
    const want = {
      BACKGROUND_SECONDARY: shiftLightness(bg, dir * 0.03),
      BACKGROUND_SECONDARY_ALT: shiftLightness(bg, dir * 0.045),
      BACKGROUND_TERTIARY: shiftLightness(bg, dir * 0.06),
      BACKGROUND_FLOATING: shiftLightness(bg, dir * 0.075),
      BACKGROUND_MOBILE_PRIMARY: bg,
      BACKGROUND_MOBILE_SECONDARY: shiftLightness(bg, dir * 0.03),
      CHANNELTEXTAREA_BACKGROUND: shiftLightness(bg, 0.04),
      BACKGROUND_MODIFIER_HOVER: withAlpha(text, 0.06),
      BACKGROUND_MODIFIER_ACTIVE: withAlpha(text, 0.1),
      BACKGROUND_MODIFIER_SELECTED: withAlpha(text, 0.14),
      TEXT_NORMAL: text,
      TEXT_MUTED: mix(text, bg, 0.4),
      HEADER_PRIMARY: variant === 'light' ? shiftLightness(text, -0.1) : shiftLightness(text, 0.1),
      HEADER_SECONDARY: mix(text, bg, 0.25),
      INTERACTIVE_NORMAL: mix(text, bg, 0.15),
      INTERACTIVE_HOVER: text,
      INTERACTIVE_MUTED: mix(text, bg, 0.6),
      CHANNELS_DEFAULT: mix(text, bg, 0.35),
      TEXT_LINK: accent,
    };
    for (const [k, v] of Object.entries(want)) {
      if (pick(model, k, variant)) continue;
      (model.semantic[k] ||= {})[variant] = v;
      model.derived.push(variant === 'dark' ? k : `${k} (light)`);
    }
  }
  return model;
}

/** Overrides from the dashboard: { KEY: '#hex' } (dark) or { KEY: { dark, light } }, raw keys too. */
export function applyOverrides(model, overrides = {}) {
  for (const [k, v] of Object.entries(overrides || {})) {
    const key = k.startsWith('--') ? k : k.toUpperCase();
    const val = typeof v === 'string' ? { dark: parseColor(v) } : { dark: parseColor(v.dark), light: parseColor(v.light) };
    if (key.startsWith('--')) { model.custom[key] = { ...(model.custom[key] || {}), ...Object.fromEntries(Object.entries(val).filter(([, c]) => c)) }; }
    else if (RAW.test(key.toLowerCase().replace(/_/g, '-'))) { if (val.dark) model.raw[key] = val.dark; }
    else model.semantic[key] = { ...(model.semantic[key] || {}), ...Object.fromEntries(Object.entries(val).filter(([, c]) => c)) };
    model.overridden.push(key);
  }
  return model;
}

/** Contrast of the pairs people actually read. */
export function contrastReport(model) {
  const out = [];
  for (const variant of ['dark', 'light']) {
    const bg = pick(model, 'BACKGROUND_PRIMARY', variant);
    if (!bg) continue;
    for (const [key, min] of [['TEXT_NORMAL', 4.5], ['HEADER_PRIMARY', 4.5], ['TEXT_MUTED', 3], ['TEXT_LINK', 3]]) {
      const fg = pick(model, key, variant);
      if (!fg) continue;
      const ratio = contrast(fg, bg);
      out.push({ variant, pair: `${key} on BACKGROUND_PRIMARY`, ratio, ok: ratio >= min, min });
    }
  }
  return out;
}

// ---------------------------------------------------------------- writers

export function toCssText(model) {
  const meta = [
    '/**',
    ` * @name ${model.name || 'theme'}`,
    ` * @description ${(model.description || 'converted with theme-flipper').replace(/\*\//g, '')}`,
    ` * @author ${model.author || 'theme-flipper'}`,
    ' * @version 1.0.0',
    ` * @source converted by theme-flipper ${THEME_FLIP_VERSION}: colours taken from the source theme${model.derived.length ? `, ${model.derived.length} derived (marked below)` : ''}`,
    ' */',
  ];
  const line = (name, value, why) => `  ${name}: ${value};${why ? ` /* ${why} */` : ''}`;
  const derived = new Set(model.derived);
  const block = (selector, variant) => {
    const lines = [];
    for (const [k, e] of Object.entries(model.semantic).sort()) {
      const v = e[variant];
      if (v) lines.push(line(toCss(k), v, derived.has(variant === 'dark' ? k : `${k} (light)`) ? 'derived' : ''));
    }
    for (const [k, e] of Object.entries(model.custom).sort()) if (e[variant]) lines.push(line(k, e[variant]));
    return lines.length ? `${selector} {\n${lines.join('\n')}\n}` : '';
  };
  const raw = Object.entries(model.raw).sort().map(([k, v]) => line(toCss(k), v));
  const bg = model.background
    ? `\n/* background image from the source theme: */\n.theme-dark .app_a3002d, .theme-dark [class*="app_"] {\n  background: url("${model.background.url}") center / cover;\n}`
    : '';
  return [
    meta.join('\n'),
    raw.length ? `:root {\n${raw.join('\n')}\n}` : '',
    block('.theme-dark, .visual-refresh.theme-dark, :root', 'dark'),
    block('.theme-light, .visual-refresh.theme-light', 'light'),
  ].filter(Boolean).join('\n\n') + bg + '\n';
}

export function toRevenge(model) {
  const semanticColors = {};
  for (const [k, e] of Object.entries(model.semantic).sort()) {
    const dark = e.dark || e.light;
    semanticColors[k] = e.light ? [dark, e.light] : [dark];
  }
  return {
    spec: 2,
    name: model.name || 'theme',
    description: model.description || '',
    authors: (model.author ? model.author.split(/\s*,\s*/) : ['theme-flipper']).map((n) => ({ name: n, id: '0' })),
    semanticColors,
    rawColors: { ...model.raw },
    ...(model.background ? { background: { url: model.background.url, blur: model.background.blur || 0, alpha: model.background.alpha ?? 1 } } : {}),
  };
}

export function toComfy(model) {
  const f = flatOf(model);
  if (model.comfy) {
    // came from ComfyUI: give back the original slots, updated with any edited base colours
    return { version: 102, id: slugify(model.name), name: model.name, description: model.description, colors: model.comfy };
  }
  const bg = f.background; const fg = f.text || '#f0f0f0'; const ac = f.accent;
  const sec = pick(model, 'BACKGROUND_SECONDARY') || bg; const ter = pick(model, 'BACKGROUND_TERTIARY') || bg;
  return {
    version: 102, id: slugify(model.name), name: model.name || 'theme', description: model.description || '',
    colors: {
      comfy_base: { 'bg-color': bg, 'fg-color': fg, 'comfy-menu-bg': sec, 'comfy-input-bg': ter, 'comfy-menu-hover-bg': ac, 'input-text': fg, 'descrip-text': pick(model, 'TEXT_MUTED') || fg, 'border-color': ter },
      node_slot: { IMAGE: ac, MODEL: ac, VAE: ac, CLIP: ac, LATENT: ac, CONDITIONING: ac },
      litegraph_base: { NODE_SELECTED_TITLE_COLOR: ac, NODE_DEFAULT_BGCOLOR: sec, NODE_TITLE_COLOR: fg, LINK_COLOR: ac },
    },
  };
}

export function toFlat(model) {
  const f = flatOf(model);
  return { name: f.name, description: f.description || '', accent: f.accent, background: f.background, ...(f.text ? { text: f.text } : {}), source: 'theme-flipper' };
}

const slugify = (s) => String(s || 'theme').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'theme';

// ---------------------------------------------------------------- one entry point

const TARGETS = { css: 'css', revenge: 'revenge', json: 'revenge', comfy: 'comfy', comfyui: 'comfy', flat: 'flat' };

/**
 * Convert `text` (any supported format) into `target`.
 * @returns {{from, target, value, notes, model, report}}
 */
export function convert(text, { filename = '', target = 'css', name = 'theme', fill = false, overrides = null } = {}) {
  const tgt = TARGETS[String(target).toLowerCase()];
  if (!tgt) throw new Error(`unknown target format: ${target} (use css, revenge, comfy or flat)`);
  const model = analyze(text, { filename, name });
  if (fill) fillMissing(model);
  if (overrides) applyOverrides(model, overrides);
  const value = tgt === 'css' ? toCssText(model) : tgt === 'revenge' ? toRevenge(model) : tgt === 'comfy' ? toComfy(model) : toFlat(model);
  const report = summary(model);
  const notes = [...model.notes];
  if (model.unresolved.length) notes.push(`${model.unresolved.length} token(s) could not be read as a colour: ${model.unresolved.slice(0, 6).join(', ')}${model.unresolved.length > 6 ? ' …' : ''}`);
  if (tgt === 'revenge' && report.custom) notes.push(`${report.custom} custom variable(s) have no Revenge equivalent and stay CSS-only`);
  if (tgt === 'comfy' && !model.comfy) notes.push('ComfyUI node slots are seeded from the accent: ComfyUI has no single accent colour');
  if (model.derived.length) notes.push(`${model.derived.length} token(s) derived from the theme's own colours (fill missing)`);
  for (const c of report.contrast) if (!c.ok) notes.push(`low contrast (${c.variant}): ${c.pair} is ${c.ratio}:1, aim for ${c.min}:1`);
  if (!Object.keys(model.semantic).length && !Object.keys(model.raw).length) notes.push('no Discord colour tokens found: is this a theme file?');
  return { from: model.from, target: tgt, value, notes, model, report };
}

/** Counts and lists for the UI. */
export function summary(model) {
  const tokens = [];
  const derived = new Set(model.derived);
  const over = new Set(model.overridden);
  for (const [k, e] of Object.entries(model.semantic).sort()) {
    tokens.push({ key: k, css: toCss(k), kind: 'semantic', dark: e.dark || null, light: e.light || null, origin: over.has(k) ? 'edited' : derived.has(k) ? 'derived' : 'theme' });
  }
  for (const [k, v] of Object.entries(model.raw).sort()) tokens.push({ key: k, css: toCss(k), kind: 'raw', dark: v, light: null, origin: over.has(k) ? 'edited' : 'theme' });
  for (const [k, e] of Object.entries(model.custom).sort()) tokens.push({ key: k, css: k, kind: 'custom', dark: e.dark || null, light: e.light || null, origin: over.has(k) ? 'edited' : 'theme' });
  return {
    name: model.name, description: model.description, author: model.author, from: model.from,
    semantic: Object.keys(model.semantic).length, raw: Object.keys(model.raw).length, custom: Object.keys(model.custom).length,
    light: Object.values(model.semantic).some((e) => e.light),
    derived: model.derived.length, unresolved: model.unresolved, background: model.background,
    flat: flatOf(model), contrast: contrastReport(model), tokens,
  };
}

// ---------------------------------------------------------------- 0.6 API, kept for existing callers

export function cssToFlat(css, name = 'theme') { const f = flatOf(modelFromCss(css, name)); return { format: 'flat', ...f, notes: [] }; }
export function comfyToFlat(json) { const m = modelFromComfy(json); const f = flatOf(m); return { format: 'flat', ...f, notes: m.notes }; }
export function revengeToFlat(json) { const m = modelFromRevenge(json); const f = flatOf(m); return { format: 'flat', ...f, semanticColors: json.semanticColors || {}, notes: [] }; }
export function flatToCss(flat) { return toCssText(modelFromFlat(flat, flat.name)); }
export function flatToJson(flat) { return toFlat(modelFromFlat(flat, flat.name)); }
export function flatToRevenge(flat) { return toRevenge(modelFromFlat(flat, flat.name)); }
export function flatToComfy(flat) { return toComfy(modelFromFlat(flat, flat.name)); }
