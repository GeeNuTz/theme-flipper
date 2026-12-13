# Changelog

## [0.2.0] - 2026-12-13

### 🚀 Revenge, in both directions

- Detect Revenge spec-2 manifests (`semanticColors` + `rawColors`).
- `revenge → flat/css/comfy`, `flat/comfy/css → revenge`, and `→ comfy` as an explicit target.
- A Revenge source keeps every semantic name it had; only the four a flat palette understands are rewritten.
- Tests: 21 assertions across the four formats, including `revenge → css` keeping the accent.

## [0.1.0] - 2026-12-13

### 🚀 First release

- Format detection for `css`, `comfy` and `flat` palettes.
- Conversions: `comfy → flat`, `css → flat`, `flat → css`, `flat → json`.
- CLI `bin/flip.mjs` (stdout or `--out`), notes for everything that cannot be mapped.
- Round-trip test with a real ComfyUI palette (Dracula): accent resolves to `#50fa7b` on `#282a36`.
