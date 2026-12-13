# Changelog

## [0.1.0] - 2026-12-13

### 🚀 First release

- Format detection for `css`, `comfy` and `flat` palettes.
- Conversions: `comfy → flat`, `css → flat`, `flat → css`, `flat → json`.
- CLI `bin/flip.mjs` (stdout or `--out`), notes for everything that cannot be mapped.
- Round-trip test with a real ComfyUI palette (Dracula): accent resolves to `#50fa7b` on `#282a36`.
