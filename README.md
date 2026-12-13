# theme-flipper

Converts between the three shapes themes actually come in. No guessing, no invented colours —
anything the converter cannot map is reported as a note.

| format | where it comes from |
|---|---|
| `css`  | Discord / Spicetify themes: `--accent: #fff;` variables |
| `comfy`| ComfyUI palette JSON: `colors.comfy_base` + `colors.node_slot` |
| `flat` | plain palette JSON: `{ name, accent, background }` |

## Usage

```sh
node bin/flip.mjs dracula.json            # comfy JSON  → CSS on stdout
node bin/flip.mjs my.theme.css            # CSS         → flat JSON
node bin/flip.mjs x.json --to flat --out palette.json
```

## What is lossless

- `css → flat → css` for accent, background and text colour.
- `comfy → flat` keeps the palette's identity: background is `bg-color`, accent is the **most
  saturated node-slot colour** (`comfy_base` is all dark greys, so it is not an accent).

## What is lossy, on purpose

- `comfy → css` drops node slots: CSS has no concept of them.
- ComfyUI theme ↔ Discord theme is *not* a true conversion — different colour models. The flipper
  maps what maps and says nothing about the rest.

## Test

```sh
node test/roundtrip.mjs   # 12 assertions, includes a real ComfyUI palette
```
