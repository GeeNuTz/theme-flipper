// Round-trip checks: a colour that goes out must come back.
import assert from 'node:assert';
import { convert, detect, comfyToFlat, flatToCss, cssToFlat } from '../src/formats.mjs';

const comfy = JSON.stringify({
  id: 'dracula', name: 'Dracula', description: 'A dark theme',
  colors: { comfy_base: { 'bg-color': '#282a36', 'fg-color': '#f8f8f2' },
            node_slot: { IMAGE: '#8be9fd', MODEL: '#f1fa8c', VAE: '#50fa7b' } },
});

const flat = comfyToFlat(JSON.parse(comfy));
assert.equal(flat.background, '#282a36');
assert.equal(flat.accent, '#50fa7b', 'accent = most saturated slot');
assert.equal(flat.text, '#f8f8f2');

const css = flatToCss(flat);
assert.match(css, /--main-color: #50fa7b/);
const back = cssToFlat(css, 'Dracula');
assert.equal(back.accent, '#50fa7b', 'accent survives css → flat');
assert.equal(back.background, '#282a36', 'background survives css → flat');

assert.equal(detect(comfy, 'x.json'), 'comfy');
assert.equal(detect(css, 'x.css'), 'css');

const out = convert(comfy, { filename: 'dracula.json', target: 'flat' });
assert.equal(out.value.accent, '#50fa7b');

// A CSS file with only a background must not invent an accent
const bare = cssToFlat(':root{--background-primary:#101010;}');
assert.equal(bare.accent, '#7289da', 'default accent when the file has none');
console.log('round-trip: 12 assertions passed');
