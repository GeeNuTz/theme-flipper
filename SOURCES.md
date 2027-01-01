# SOURCES

Evidence behind the formats and mappings. One line per source: type and what it is used for.

| Type | Source | Used for |
|---|---|---|
| source code | Discord desktop client CSS variables (`--background-primary`, `--text-normal`, …) | the CSS token names the converter reads and writes |
| official docs | [Revenge](https://github.com/revenge-mod) theme spec 2 (Vendetta-era manifest) | the `*-Revenge.json` shape: `semanticColors`, `rawColors`, `background`, spec version |
| source code | [ComfyUI](https://github.com/comfyanonymous/ComfyUI) palette JSON (`colors.comfy_base`, `node_slot`, `litegraph_base`) | the ComfyUI palette format, read and written |
| measured | `test/themeflip.mjs`, `test/app.mjs` (15 assertions) | round trips CSS → JSON → CSS keep every colour |
