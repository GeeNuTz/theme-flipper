# theme-flipper

Converts between the three shapes themes actually come in. No guessing, no invented colours —
anything the converter cannot map is reported as a note.

| format | what it is |
|---|---|
| **CSS** | a Discord / Spicetify theme: `--accent: #fff;` variables in a `.theme.css` |
| **JSON** | a Revenge (spec 2) manifest: `semanticColors` mapped to Discord semantic names, installed on mobile |

## Dashboard

```sh
node bin/serve.mjs        # http://127.0.0.1:8790
```

Paste or drop a theme, pick a target, copy the result. Same conversions as the CLI.

## Usage

```sh
node bin/flip.mjs Aetheris.theme.css               # CSS  → JSON
node bin/flip.mjs Aetheris-Revenge.json            # JSON → CSS
node bin/flip.mjs theme.css  --out theme.json      # same, written to a file
node bin/flip.mjs theme.json --out theme.css
```

## What survives a round trip

- **CSS → JSON → CSS** keeps accent, background and text colour.
- **JSON → CSS → JSON** keeps every semantic colour the manifest had; the four a CSS file can express
  (`BACKGROUND_PRIMARY`, `BACKGROUND_ACCENT`, `TEXT_LINK`, `TEXT_NORMAL`) round-trip exactly.

## What cannot

- A CSS theme only defines the variables it uses; anything else is simply absent, not guessed.
- Revenge's other semantic names have no CSS counterpart and are kept in the JSON, not in the CSS.

## Test

```sh
node test/roundtrip.mjs
```
