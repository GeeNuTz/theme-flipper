#!/usr/bin/env node
// theme-flip <file|url> [--to css|json|comfy|flat] [--fill] [--out file] [--name "Name"] [--report]
//
//   theme-flip Aetheris.theme.css                 → Revenge JSON on stdout
//   theme-flip Aetheris-Revenge.json --out a.css  → desktop CSS into a.css
//   theme-flip https://…/Midnight.theme.css --to comfy --fill
//   theme-flip theme.css --report                 → every colour with where it came from
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { convert, summary, analyze } from '../src/formats.mjs';
import { fetchText } from '../src/fetch.mjs';

const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(n); return i > -1 ? args[i + 1] : null; };
const has = (n) => args.includes(n);
const valueFlags = new Set(['--to', '--out', '--name']);
const input = args.find((a, i) => !a.startsWith('--') && !valueFlags.has(args[i - 1]));
if (!input || has('--help') || has('-h')) {
  console.error('usage: theme-flip <file|url> [--to css|json|comfy|flat] [--fill] [--out file] [--name "Name"] [--report]');
  process.exit(input ? 0 : 2);
}

const src = /^https?:\/\//i.test(input) ? await fetchText(input, { allowPrivate: true }) : { text: readFileSync(input, 'utf8'), name: basename(input) };
const name = flag('--name') || src.name.replace(/\.(theme\.)?(css|json)$/i, '').replace(/-Revenge$/i, '');

if (has('--report')) {
  const s = summary(analyze(src.text, { filename: src.name, name }));
  console.log(`${s.name} · from ${s.from} · ${s.semantic} Discord colours · ${s.raw} palette · ${s.custom} custom${s.light ? ' · dark + light' : ''}`);
  for (const t of s.tokens) console.log(`${t.css.padEnd(38)} ${String(t.dark || '—').padEnd(10)} ${String(t.light || '').padEnd(10)} ${t.origin === 'theme' ? '' : t.origin}`);
  for (const c of s.contrast) console.log(`contrast ${c.variant}: ${c.pair} ${c.ratio}:1${c.ok ? '' : '  ⚠ low'}`);
  process.exit(0);
}

const TARGETS = { css: 'css', json: 'revenge', revenge: 'revenge', comfy: 'comfy', flat: 'flat' };
const isCss = /\.css$/i.test(src.name) || !/^\s*[{[]/.test(src.text);
const target = TARGETS[String(flag('--to') || (isCss ? 'json' : 'css')).toLowerCase()];
if (!target) { console.error('--to must be css, json, comfy or flat'); process.exit(2); }

const res = convert(src.text, { filename: src.name, target, name, fill: has('--fill') });
const value = typeof res.value === 'string' ? res.value : JSON.stringify(res.value, null, 2) + '\n';
const out = flag('--out');
if (out) { writeFileSync(out, value); console.error(`wrote ${out} (${res.from} → ${res.target})`); }
else process.stdout.write(value);
const r = res.report;
console.error(`${r.semantic} Discord colours · ${r.raw} palette · ${r.custom} custom${r.light ? ' · dark + light' : ''}${r.derived ? ` · ${r.derived} derived` : ''}`);
for (const n of res.notes || []) console.error(`note: ${n}`);
