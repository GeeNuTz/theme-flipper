// Theme flipper 1.0. Zero dependencies.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../src/formats.mjs';

const DISCORD_CSS = `/**
 * @name Midnight Haze
 * @description purple night theme
 * @author Gee
 */
@import url("https://example.com/base.css");
:root {
  --brand-500: #8a5cf6;
  --primary-630: hsl(240 7% 15%);
  --accent: var(--brand-500);
  --spacing: 4px;
  --brand-500-hsl: 258 90% 66%;
}
.theme-dark {
  --background-primary: #1a1625;
  --background-secondary: rgb(22 19 32);
  --background-tertiary: rgba(15, 13, 22, 0.9);
  --text-normal: #e6e1f5;
  --text-muted: hsla(250, 12%, 65%, 1);
  --text-link: var(--brand-500);
  --header-primary: #fff;
  --channeltextarea-background: var(--primary-630);
  --interactive-normal: var(--missing, #b9b3cc);
  --my-glow: #ff00aa;
  --background-image: url("https://example.com/bg.png");
}
.theme-light {
  --background-primary: #f7f5fc;
  --text-normal: #2a2438;
}`;

test('every Discord token is kept, not just four', () => {
  const r = T.convert(DISCORD_CSS, { target: 'revenge' });
  const sc = r.value.semanticColors;
  assert.deepEqual(sc.BACKGROUND_PRIMARY, ['#1a1625', '#f7f5fc'], 'dark and light');
  assert.deepEqual(sc.BACKGROUND_SECONDARY, ['#161320']);
  assert.deepEqual(sc.BACKGROUND_TERTIARY, ['#0f0d16e6'], 'transparency kept');
  assert.deepEqual(sc.TEXT_MUTED, ['#9f9bb0'], 'hsla() converted');
  assert.deepEqual(sc.TEXT_LINK, ['#8a5cf6'], 'var() resolved across :root');
  assert.deepEqual(sc.HEADER_PRIMARY, ['#ffffff'], '#fff expanded');
  assert.deepEqual(sc.CHANNELTEXTAREA_BACKGROUND, ['#242429'], 'hsl() via var()');
  assert.deepEqual(sc.INTERACTIVE_NORMAL, ['#b9b3cc'], 'var() fallback used');
  assert.equal(r.value.rawColors.BRAND_500, '#8a5cf6');
  assert.equal(r.value.rawColors.PRIMARY_630, '#242429');
  assert.equal(r.value.name, 'Midnight Haze', 'name from the theme header');
  assert.deepEqual(r.value.authors, [{ name: 'Gee', id: '0' }]);
  assert.equal(r.value.background.url, 'https://example.com/bg.png');
  assert.equal(sc.BRAND_500_HSL, undefined, 'hsl components are not colours');
  assert.ok(r.notes.some((n) => /custom variable/.test(n)), '--my-glow reported as CSS-only');
  assert.ok(r.notes.some((n) => /imports 1 remote/.test(n)));
});

test('Revenge → CSS → Revenge loses nothing', () => {
  const rev = {
    spec: 2, name: 'Round', description: 'trip', authors: [{ name: 'A' }],
    semanticColors: { BACKGROUND_PRIMARY: ['#101010', '#fafafa'], TEXT_NORMAL: ['#eeeeee'], BACKGROUND_MODIFIER_HOVER: ['#ffffff1a'], MENTION_BACKGROUND: ['#5865f230'] },
    rawColors: { BRAND_500: '#5865f2', RED_400: '#ed4245' },
    background: { url: 'https://x/bg.jpg', blur: 4, alpha: 0.7 },
  };
  const css = T.convert(JSON.stringify(rev), { target: 'css' }).value;
  assert.match(css, /@name Round/);
  assert.match(css, /--background-primary: #101010;/);
  assert.match(css, /\.theme-light[^{]*\{\n {2}--background-primary: #fafafa;/);
  assert.match(css, /--mention-background: #5865f230;/);
  const back = T.convert(css, { target: 'revenge' }).value;
  assert.deepEqual(back.semanticColors, rev.semanticColors);
  assert.deepEqual(back.rawColors, rev.rawColors);
});

test('colour notations', () => {
  const c = T.parseColor;
  assert.equal(c('#abc'), '#aabbcc');
  assert.equal(c('#abcd'), '#aabbccdd');
  assert.equal(c('#AABBCCFF'), '#aabbcc', 'opaque alpha dropped');
  assert.equal(c('rgb(255 0 0 / 50%)'), '#ff000080');
  assert.equal(c('rgba(0,0,0,.5)'), '#00000080');
  assert.equal(c('hsl(0, 100%, 50%)'), '#ff0000');
  assert.equal(c('hsl(120deg 100% 25%)'), '#008000');
  assert.equal(c('rebeccapurple'), null, 'unknown names are not guessed');
  assert.equal(c('transparent'), '#00000000');
  assert.equal(c('calc(var(--x) * 2)'), null);
  assert.equal(c('#ff0000 !important'), '#ff0000');
});

test('contrast is checked and reported', () => {
  const bad = T.convert(':root{--background-primary:#333;--text-normal:#555}', { target: 'css' });
  assert.ok(bad.notes.some((n) => /low contrast/.test(n)));
  assert.equal(T.contrast('#ffffff', '#000000'), 21);
});

test('fill missing: derived from the theme, and labelled', () => {
  const r = T.convert(':root{--background-primary:#202225;--text-normal:#dcddde;--brand-500:#5865f2}', { target: 'revenge', fill: true });
  const sc = r.value.semanticColors;
  for (const k of ['BACKGROUND_SECONDARY', 'BACKGROUND_TERTIARY', 'BACKGROUND_FLOATING', 'TEXT_MUTED', 'HEADER_PRIMARY', 'CHANNELTEXTAREA_BACKGROUND']) assert.ok(sc[k], k);
  assert.ok(r.model.derived.includes('BACKGROUND_SECONDARY'));
  assert.equal(sc.TEXT_LINK[0], '#5865f2', 'links take the brand colour');
  assert.match(T.convert(':root{--background-primary:#202225}', { target: 'css', fill: true }).value, /\/\* derived \*\//);
});

test('edited swatches win', () => {
  const r = T.convert(':root{--background-primary:#202225}', { target: 'revenge', overrides: { BACKGROUND_PRIMARY: '#000000', TEXT_LINK: { dark: '#00ff00', light: '#008800' } } });
  assert.deepEqual(r.value.semanticColors.BACKGROUND_PRIMARY, ['#000000']);
  assert.deepEqual(r.value.semanticColors.TEXT_LINK, ['#00ff00', '#008800']);
  assert.equal(r.report.tokens.find((t) => t.key === 'BACKGROUND_PRIMARY').origin, 'edited');
});

test('ComfyUI both ways, and the old 0.6 API still answers', () => {
  const comfy = { name: 'Neon', colors: { comfy_base: { 'bg-color': '#101418', 'fg-color': '#e0e0e0' }, node_slot: { IMAGE: '#64b5f6', MODEL: '#ff00ff' } } };
  const r = T.convert(JSON.stringify(comfy), { target: 'revenge' });
  assert.equal(r.from, 'comfy');
  assert.deepEqual(r.value.semanticColors.BACKGROUND_PRIMARY, ['#101418']);
  assert.equal(r.value.rawColors.BRAND_500, '#ff00ff', 'the most saturated slot is the accent');
  assert.deepEqual(T.convert(JSON.stringify(comfy), { target: 'comfy' }).value.colors, comfy.colors, 'ComfyUI → ComfyUI keeps the slots');
  assert.equal(T.cssToFlat(DISCORD_CSS).background, '#1a1625');
  assert.equal(T.cssToFlat(DISCORD_CSS).accent, '#8a5cf6');
  assert.equal(T.revengeToFlat({ semanticColors: { BACKGROUND_PRIMARY: ['#111111'], TEXT_LINK: ['#00aaff'] } }).accent, '#00aaff');
  assert.equal(T.toHex('rgb(1,2,3)'), '#010203');
  assert.equal(T.convert('{"name":"x","accent":"#123456","background":"#000"}', { target: 'flat' }).value.background, '#000000');
});

test('a file with no colours says so', () => {
  assert.ok(T.convert('.chat { font-size: 14px }', { target: 'revenge' }).notes.some((n) => /no Discord colour tokens/.test(n)));
});
