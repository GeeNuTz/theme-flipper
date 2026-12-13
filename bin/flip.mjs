#!/usr/bin/env node
// flip <file> [--to css|flat] [--out file]
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { convert } from '../src/formats.mjs';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
if (!file) {
  console.error('usage: flip <file> [--to css|flat] [--out outfile]');
  process.exit(2);
}
const toIdx = args.indexOf('--to');
const outIdx = args.indexOf('--out');
const text = readFileSync(file, 'utf8');
const ext = basename(file).split('.').pop().toLowerCase();
// User-facing targets: css or json (json = Revenge manifest).
let target = toIdx > -1 ? args[toIdx + 1] : (ext === 'css' ? 'json' : 'css');
if (target === 'json') target = 'revenge';
if (!['css', 'revenge'].includes(target)) {
  console.error('target must be css or json');
  process.exit(2);
}

const res = convert(text, { filename: file, target, name: basename(file).replace(/\.[^.]+$/, '') });
const value = typeof res.value === 'string' ? res.value : JSON.stringify(res.value, null, 2) + '\n';
if (outIdx > -1) {
  writeFileSync(args[outIdx + 1], value);
  console.error(`wrote ${args[outIdx + 1]} (${res.from} → ${res.target})`);
} else {
  process.stdout.write(value);
}
for (const n of res.notes || []) console.error(`note: ${n}`);
