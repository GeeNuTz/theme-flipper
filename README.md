# theme-flipper

Converts between the three shapes themes actually come in. No guessing, no invented colours —
anything the converter cannot map is reported as a note.

| format | where it comes from |
|---|---|
| `css`  | Discord / Spicetify themes: `--accent: #fff;` variables |
| `comfy`| ComfyUI palette JSON: `colors.comfy_base` + `colors.node_slot` |
| `revenge` | Revenge (spec 2) manifest: `semanticColors` → Discord semantic names |
| `flat` | plain palette JSON: `{ name, accent, background }` |

## Dashboard

```sh
node bin/serve.mjs        # http://127.0.0.1:8790
```

Paste or drop a theme, pick a target, copy the result. Same conversions as the CLI.

## Usage

```sh
node bin/flip.mjs dracula.json                    # comfy   → CSS
node bin/flip.mjs my.theme.css                    # CSS     → flat JSON
node bin/flip.mjs Aetheris-Revenge.json            # revenge → CSS
node bin/flip.mjs x.json --to revenge --out a.json # flat    → Revenge manifest
node bin/flip.mjs x.json --to comfy --out c.json   # flat    → ComfyUI palette
```

## What is lossless

- `css → flat → css` for accent, background and text colour.
- `comfy → flat` keeps the palette's identity: background is `bg-color`, accent is the **most
  saturated node-slot colour** (`comfy_base` is all dark greys, so it is not an accent).

## What is lossy, on purpose

- `comfy → css` drops node slots: CSS has no concept of them.
- `flat/comfy → revenge` fills only the semantic names a flat palette knows (`BACKGROUND_PRIMARY`,
  `BACKGROUND_ACCENT`, `TEXT_LINK`, `TEXT_NORMAL`); a Revenge source keeps all of its own names.
- `→ comfy` seeds node slots from the accent, because ComfyUI has no single accent colour. The CLI prints a
  note when that happens.
- ComfyUI theme ↔ Discord theme is *not* a true conversion — different colour models. The flipper
  maps what maps and says nothing about the rest.

## Test

```sh
node test/roundtrip.mjs   # 12 assertions, includes a real ComfyUI palette
```
