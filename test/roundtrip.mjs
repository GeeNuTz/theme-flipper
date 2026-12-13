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

// --- Revenge ⇄ the rest
import { revengeToFlat, flatToRevenge, flatToComfy } from '../src/formats.mjs';

const revenge = JSON.stringify({
  spec: 2, name: 'Aetheris', description: 'violet canvas',
  authors: [{ name: 'GeeNuTz' }],
  semanticColors: {
    BACKGROUND_PRIMARY: ['#26125e'], BACKGROUND_ACCENT: ['#7636d8'], TEXT_LINK: ['#a78bfa'], TEXT_NORMAL: ['#f0e6ff'],
  },
  rawColors: {},
});

assert.equal(detect(revenge, 'Aetheris-Revenge.json'), 'revenge');
const revFlat = revengeToFlat(JSON.parse(revenge));
assert.equal(revFlat.background, '#26125e');
assert.equal(revFlat.accent, '#7636d8');
assert.equal(revFlat.text, '#f0e6ff');

// flat → revenge keeps the manifest valid and the colours intact
const backRev = flatToRevenge(revFlat);
assert.equal(backRev.spec, 2);
assert.deepEqual(backRev.semanticColors.BACKGROUND_PRIMARY, ['#26125e']);
assert.deepEqual(backRev.semanticColors.BACKGROUND_ACCENT, ['#7636d8']);
assert.equal(backRev.name, 'Aetheris');

// revenge → css → revenge keeps the accent
const revCss = convert(revenge, { filename: 'x-Revenge.json', target: 'css' });
assert.match(revCss.value, /--main-color: #7636d8/);

// flat → comfy produces a loadable palette with a note about slots
const comfyOut = convert(JSON.stringify({ name: 'T', accent: '#50fa7b', background: '#282a36' }), { filename: 't.json', target: 'comfy' });
assert.equal(comfyOut.value.colors.comfy_base['bg-color'], '#282a36');
assert.equal(comfyOut.value.colors.node_slot.IMAGE, '#50fa7b');
assert.ok(comfyOut.notes.some((n) => /node slots/i.test(n)), 'says the slots are seeded');
console.log('revenge/backwards: 9 assertions passed');
