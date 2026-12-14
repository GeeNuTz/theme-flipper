# Theme flipper

Converts Discord themes between the four shapes they come in, keeping **every** colour, dark and light:

| format | what it is | file |
| :--- | :--- | :--- |
| **Desktop CSS** | Vencord / BetterDiscord theme with `--background-primary`-style variables | `Name.theme.css` |
| **Revenge JSON** | Discord mobile (Revenge, spec 2): `semanticColors` + `rawColors` | `Name-Revenge.json` |
| **ComfyUI** | a ComfyUI colour palette | `Name-ComfyUI.json` |
| **Flat** | name, accent, background, text, plus every token | `Name.json` |

It's a standalone app: a dashboard in the browser or a desktop window, a theme library, a command-line tool,
and an **optional** Telegram bot. You don't need the Madame Haze bot. If you run her, she has the same
converter (`bot/lib/theme-flip.mjs` is byte-identical to `src/formats.mjs`), and the library files are the
same shape.

## Run it

| how | command | where |
| :--- | :--- | :--- |
| Desktop app | download the AppImage / .exe / .dmg from [Releases](../../releases) | a window |
| Dashboard | `node bin/serve.mjs` | http://127.0.0.1:8790 |
| Command line | `node bin/flip.mjs Aetheris.theme.css` | stdout |

Needs Node 20 or newer. No `npm install`, no dependencies: the app is plain Node. Only the desktop build uses
Electron.

## The dashboard

- **Flip:** load a link, open a file, drop one in, or paste.
  - Pick the target format and watch a small Discord window drawn with the theme's own colours, in dark and
    light.
  - Change any colour in the swatch table; the file is converted again with it.
  - The contrast of text on the background is checked, and low readings are flagged.
  - Export with the right file name, or save it to the library.
- **Library:** the themes you keep, with their colours, links to the desktop and mobile files, and "open in
  flipper". Add one from a raw link.
- **Settings:**
  - **Updates:** checks GitHub Releases and shows the new version, its notes and the downloads.
  - **This app:** version and data folder.
  - **Telegram bot:** optional. Paste a token from @BotFather, and optionally limit it to your chats.

## The command line

```sh
node bin/flip.mjs Aetheris.theme.css                    # → Revenge JSON on stdout
node bin/flip.mjs Aetheris-Revenge.json --out a.css     # → desktop CSS in a.css
node bin/flip.mjs https://…/Midnight.theme.css --to comfy --fill
node bin/flip.mjs theme.css --report                    # every colour, where it came from, contrast
```

`--to css|json|comfy|flat` · `--fill` adds the colours a theme leaves out, derived from its own colours and
marked · `--name "Name"` · `--out file`.

## The optional Telegram bot

Set it up in **Settings → Telegram bot**, or with environment variables (which win over the panel):

| variable | meaning |
| :--- | :--- |
| `THEMEFLIP_BOT_TOKEN` | token from @BotFather |
| `THEMEFLIP_ALLOWED_CHATS` | comma-separated chat ids; empty = anyone who finds the bot |
| `THEMEFLIP_NO_BOT=1` | never start the bot, even with a token saved |

In Telegram:

- `/flip <link> [css|json|comfy|flat] [fill]` converts a theme from a link.
- Send a `.css` or `.json` file (caption `json`, `fill`…) to convert it, or reply `/flip json` to one.
- `/themes` lists the library.

Links sent in a chat are **never fetched from your local network**. A message can't make your machine read
your router page or another device. The bot runs inside the app, so it's on while the app is open.

## Settings and files

| variable | default | |
| :--- | :--- | :--- |
| `THEMEFLIP_PORT` | `8790` | dashboard port |
| `THEMEFLIP_HOST` | `127.0.0.1` | `0.0.0.0` makes it reachable on your LAN |
| `THEMEFLIP_TOKEN` | — | dashboard password; set it whenever the host isn't 127.0.0.1 |
| `THEMEFLIP_ALLOWED_HOSTS` | — | extra host names allowed to open the dashboard |
| `THEMEFLIP_DATA` | `./data` | where `themes.json` and `config.json` live (the desktop app uses your user folder) |
| `THEMEFLIP_REPO` | `GeeNuTz/theme-flipper` | where Settings looks for releases |

- **Atomic writes:** files are written atomically, with the previous version kept as `.bak`.
- **The token stays private:** `config.json` is readable by your user only, and the token is never sent back
  to the page in full.
- **Request guard:** the dashboard refuses requests from other sites and from unknown host names, the same
  guard Madame Haze and SiteSentry use.

## Updating

- **Desktop:** install the new release over the old one. Your library and settings are in your user folder and
  are kept.
- **From the repo:** `git pull`, then restart. `data/` is never touched by git.

## Develop

```sh
npm test          # 15 tests: converter, dashboard API, guard, library, settings, bot parsing, network rule
npm run check     # syntax of every file
npm run dist      # desktop build (needs: cd desktop && npm install)
```

Releases: tag `vX.Y.Z`. CI runs the tests, then builds the AppImage, .exe and .dmg and attaches them to the
release.

## Credits

See [CREDITS.md](CREDITS.md).
