# Changelog

## [1.1.0] - 2026-12-14

### 🚀 Parity with the bot's `/flip`, and a fetcher that refuses the LAN

- `src/formats.mjs` stays byte-identical to the bot's `bot/lib/theme-flip.mjs`
- **`/api/fetch` now uses `src/fetch.mjs`** (shared with the bot): loopback and private LAN addresses are refused,
  every redirect is checked again, and the body stops at 3 MB — a pasted link can no longer make the app read its
  own router or another device on the network

## [1.0.0] - 2026-12-13

### 🚀 The flipper, version one: every colour and a real preview

`src/formats.mjs` is now the same module the bot ships as `bot/lib/theme-flip.mjs`:

- reads **every** colour token in a theme (not just four), keeps unknown CSS variables instead of dropping them
- Discord **dark and light** blocks treated separately
- `analyze()` returns the palette with names, contrast and saturation; `convert()` takes `css`, `revenge`, `comfy`, `flat`
- swatches and a live preview in the dashboard
- 8 tests from the shared suite replace the older 0.5-era round-trip test, which asserted a token name
  (`--main-color`) that the 1.0 module no longer emits by design

## [0.7.1] - 2026-12-13

### 🚀 The app has a build pipeline

`.github/workflows/desktop.yml` builds AppImage / .exe / .dmg on every `v*` tag, one runner per OS — the same layout
SiteSentry uses, so the two products stay symmetrical.

## [0.7.0] - 2026-12-13

### 🚀 It is an app, like SiteSentry

`desktop/` wraps the same dashboard (`bin/serve.mjs`) in an Electron window, with `electron-builder` targets:
AppImage (Linux), NSIS + portable .exe (Windows), dmg (macOS).

```sh
cd desktop && npm install && npm run dist
```

Two separate products, same pattern, separate versions: SiteSentry 1.5.0 · Theme flipper 0.7.0.

## [0.6.0] - 2026-12-13

### 🚀 Load from a link, save either side

- **Load from URL** — paste a theme link (raw GitHub, a site, anything that serves the file) and it lands in the source
  box; `POST /api/fetch` does the download, 3 MB ceiling, real HTTP errors reported
- **Open file…** stays for local files
- **Save result** (converted) and **Save source** (the file you loaded, unchanged), each with the right extension
- Toolbar now reads: `Load from URL · Open file… · Flip · Copy · Save result · Save source · Clear`

Verified: the Aetheris raw link loads **23 952 bytes** and the toolbar exposes all six actions.

## [0.5.2] - 2026-12-13

### 🐛 The half-removal is finished

The UI said CSS and JSON, but the README examples still advertised `comfy` and `flat`, and the CLI accepted them.
Now:

- CLI targets are **css** and **json** (`json` = Revenge manifest); anything else exits with `target must be css or json`
- README examples show only CSS ⇄ JSON, with an honest "what survives / what cannot" section
- generated CSS no longer emits a `--comfy-base` variable

Verified: `theme.css → JSON`, `JSON → CSS`, `--to comfy` rejected.

## [0.5.1] - 2026-12-13

### 📝 The menu says the file type

Targets read **CSS** and **JSON** instead of "CSS variables" / "Revenge manifest". Same two formats — the names are
what you actually get as a file; the README explains that the JSON is the Revenge manifest used on mobile.

## [0.5.0] - 2026-12-13

### 🧹 Two formats, stated honestly

- **ComfyUI removed.** It is a different ecosystem (the Stable Diffusion UI); listing it implied we support themes for
  it. Detection and targets no longer mention it.
- **"flat" was an internal representation, not a format people use.** It is gone from the UI, the README and the
  target list; the two real formats are CSS (Discord/Spicetify) and Revenge (spec 2).
- The README table now says exactly that, and the CLI refuses other targets with a clear message.

## [0.4.0] - 2026-12-13

### 🚀 It behaves like an editor, not a demo

- **Open file…** — a real file picker (`accept=".css,.json"`), not only drag-and-drop
- **Export** with the right extension (`theme.css`, `theme.json`, `theme.revenge.json`, `theme.comfy.json`)
- **The draft survives a reload** (`localStorage`): source and target come back, `Clear` forgets them
- Copy still one click; the lossy-conversion notes still appear under the result
- Header says what it is and what it detects; every control keeps its tooltip

## [0.3.0] - 2026-12-13

### 🚀 It has a dashboard, not only a CLI

`node bin/serve.mjs` → http://127.0.0.1:8790. Paste or **drop a file**, pick a target, `Flip`, `Copy` or `Download`.

- live detection: as you type it says what the source is (`detected: revenge`)
- four targets: CSS variables, flat palette, Revenge manifest, ComfyUI palette
- lossy conversions say so under the result instead of quietly dropping colours
- **tooltips on every control** — source, result, target selector, Flip/Copy/Download/Clear, the detection label
- one file, no build step, no dependencies

Verified: `comfy → css` on a Dracula palette, page serves 10 tooltips.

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
