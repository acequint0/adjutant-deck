# ADJUTANT DECK

A local control deck like a Touch Portal setup, built from two parts:

- **Web UI** — a neon "ADJUTANT" console page with pages of tiles. Open it on your
  phone browser or on the PC. Each page has its own accent color.
- **Windows helper** — a small always-on-top window that shows the same UI, with a
  tray icon. Minimize or close it and it goes to the tray. Right-click the tray icon
  to show it, toggle "Stay on top", or exit.

Both talk to a Bun helper server on your PC. The server runs the button actions
(media keys, hotkeys, programs) and the Freebuff ask inbox.

## Install

### Windows

Open PowerShell and run:

```powershell
irm https://raw.githubusercontent.com/acequint0/adjutant-deck/main/install.ps1 | iex
```

Or download this project, open its folder, and double-click `install.cmd`.

The installer:

- Downloads the project to `%LOCALAPPDATA%\AdjutantDeck` if it is not there yet.
- Installs Bun if it is missing.
- Installs the dependencies and builds the helper window.
- Adds the project folder to your user PATH.

Then open a new terminal and type `M-Adjutant`.

### Linux

Open a terminal and run:

```sh
curl -fsSL https://raw.githubusercontent.com/acequint0/adjutant-deck/main/install.sh | bash
```

Or from a downloaded copy, run `bash install.sh` in the project folder.

The installer:

- Downloads the project to `~/.local/share/adjutant-deck` if it is not there yet.
- Installs Bun if it is missing.
- Installs the dependencies.
- Creates the `adjutant` command in `~/.local/bin`.
- Adds `~/.local/bin` to your shell config if it is missing from PATH.

Then open a new terminal, run `adjutant`, and open `http://127.0.0.1:8777`.

### Platform support

| Feature | Windows | Linux |
| --- | --- | --- |
| Web UI, pages, tabs, ask inbox | Yes | Yes |
| Helper window with tray icon | Yes | No |
| Key and media actions | Yes | No |
| Lock PC | Yes | No |
| Open a program, file or URL | Yes | Yes (uses `xdg-open`) |
| Run a shell command | Yes (uses `cmd.exe`) | Yes (uses `sh`) |
| Game mode (close or minimize extra apps) | Yes | No |

On Linux, the server, the web UI for phones and browsers, the ask inbox, and the
open and run actions all work. The helper window and key actions are Windows only.

## Run it from a checkout

One command on Windows. Open any terminal (Command Prompt, PowerShell, or
Windows Terminal) and type:

```
M-Adjutant
```

`M-Adjutant.cmd` is in the project folder, and that folder is on your user PATH.
The command does everything:

- Starts the deck server on port 8777 if it is not already running (minimized window).
- Builds the helper window `dist\AdjutantHelper.exe` if it is missing.
- Starts the helper window if it is not already running.
- Prints the PC URL and the phone URL.

If the project folder is not on PATH on a new PC, run `M-Adjutant.cmd` from the
project folder instead, or add the folder to PATH.

Run the parts yourself:

```sh
bun run start          # web server on 0.0.0.0:8777 (phone can connect)
bun run dev            # web server on 127.0.0.1:8777 only
bun run companion      # build and start the Windows helper window
```

The server prints the PC URL and the phone URL (same Wi-Fi). Allow the port on
Windows Firewall when Windows asks. The helper connects to `127.0.0.1:8777`; use
`bun run companion -- --port 9000` if you change the port.

## Pages, colors, buttons

Everything is in `deck.json`. Edit it (or ask Freebuff) and press **RELOAD DECK**
on the OMEGA page, or restart the server.

```json
{
  "id": "alpha",
  "name": "ALPHA",
  "subtitle": "MEDIA",
  "color": "#ff3b3b",
  "buttons": [
    {
      "id": "play",
      "label": "Play / Pause",
      "icon": "play",
      "hint": "MEDIA PLAY",
      "action": { "type": "key", "keys": "VK_MEDIA_PLAY_PAUSE" }
    }
  ]
}
```

- `color` is one hex color per page. It sets the whole UI theme for that page.
- The **PREV** and **NEXT** navigation tiles are drawn by the UI. Each one takes
  exactly one tile slot at the start and end of the grid. Header tabs also jump
  between pages.
- `icon` is one of: `prev`, `play`, `next`, `stop`, `volDown`, `volUp`, `mute`,
  `lock`, `notepad`, `calc`, `task`, `browser`, `snip`, `terminal`, `ask`, `list`,
  `sliders`, `folder`, `doc`, `reload`, `clock`, `game`.
- `state` shows live text on the tile: `"time"`, `"date"`, or `"asks"` (queued asks).
- `label` and `hint` are free text.

### Action types

| Type | Fields | What it does |
| --- | --- | --- |
| `key` | `keys` | Sends a key combo, e.g. `CTRL+SHIFT+ESC`, `WIN+SHIFT+S`, `VK_MEDIA_PLAY_PAUSE` |
| `open` | `target` | Opens a program, file, folder or URL (relative paths use the project folder) |
| `lock` | — | Locks Windows |
| `run` | `command` | Runs a shell command hidden in the background |
| `reload` | — | Reloads `deck.json` for all open UIs and the helper |
| `trim` | — | Game mode: asks first, then closes or minimizes apps not needed for gaming |
| `ask` | — | Focuses the ask bar |
| `requests` | — | Opens the request log |
| `none` | — | Shows the tile only (for clocks) |

## Game mode

The **Game mode** tile on the BETA (SYSTEM) page asks before it does anything.
It offers two choices:

- **CLOSE APPS** — closes browsers, chat apps, media players and Office apps.
- **MINIMIZE ONLY** — takes those apps off the foreground and keeps them open.

It never closes games, Steam, Explorer, the deck server, or the helper window.
On Windows it runs `scripts/trim.ps1` with PowerShell. It does nothing on Linux.

Chrome is kept open when it shows Amazon Luna, because Luna runs games as a
Chrome tab. The script checks the window title, the address bar URL
(`luna.amazon.com`) and the titles of the Chrome tabs. That Chrome window stays
open and on screen in both modes. Other Chrome windows still close or minimize.

## Ask Freebuff

Type a change in the ask bar at the bottom and press Enter (or press `/`).
The server saves it to `inbox/ASKS.md` with a project map and to
`inbox/asks.jsonl`. The **REQUESTS** tile on OMEGA shows the log and how many
asks are queued.

To have the ask sent to an agent automatically, set `ask.command` in `deck.json`
(or the `ADJUTANT_ASK_CMD` environment variable). The command runs with `cmd.exe`
from the project folder and gets these environment variables:

- `ADJUTANT_ASK_TEXT` — the ask text
- `ADJUTANT_ASK_ID` — the ask number
- `ADJUTANT_ASK_FILE` — path to `inbox/ASKS.md`

Example: `"command": "your-agent --prompt \"%ADJUTANT_ASK_TEXT%\""`.
With no command, asks stay queued for Freebuff. In the Freebuff chat, say
"Execute inbox commands". The saved account skill with that name runs the
queued asks from `inbox/ASKS.md`, marks them `done` and writes a short note
back. It works in any local project that has `inbox/ASKS.md`.

## Windows helper details

- Built from `companion/Program.cs` with the C# compiler in .NET Framework and
  the WebView2 runtime that Edge installs on Windows 10/11.
- `companion/vendor/` holds three files from the `Microsoft.Web.WebView2` NuGet
  package: `Microsoft.Web.WebView2.Core.dll`, `Microsoft.Web.WebView2.WinForms.dll`,
  and the x64 `WebView2Loader.dll`.
- `bun run build:companion` writes `dist/AdjutantHelper.exe` and copies the DLLs
  next to it. `dist/` is not committed.

## Project layout

```
install.ps1            Windows installer (run from the web or from the folder)
install.cmd            double-click wrapper for install.ps1
install.sh             Linux installer (run from the web or from the folder)
M-adjutant.cmd         one command launcher for Windows
deck.json              pages, colors, buttons, ask settings
public/                web UI (index.html, style.css, app.js, logo.png)
src/config.ts          deck schema and validation
src/actions.ts         Windows key, open, lock and run actions
src/server.ts          Bun web server, WebSocket state, ask inbox
src/index.ts           command line start
companion/Program.cs   Windows helper window (WinForms + WebView2)
companion/vendor/      WebView2 DLLs needed to build the helper
scripts/               companion build and launch scripts, logo maker, game mode (trim.ps1)
tests/                 focused checks for CLI, keys, and server
inbox/                 generated ask requests (asks.jsonl, ASKS.md)
```

## Reminder — after the first live status

The deck is live when the server and the helper window run on the PC and a phone
on the same Wi-Fi can open and use the deck.

At that point, set up local network names for each service. Goal: type a name
like `deck.home` in any browser on the local network and reach the PC's local
IP address, instead of typing the IP address. Options to choose from later:

- Local DNS on the router (for example dnsmasq or Pi-hole) with one name per
  service, all pointing to this PC's LAN IP.
- A `hosts` file entry on each device (simple, but manual per device).

Use one name per service (for example deck, files, printer) and keep a list of
names and ports in this project.

## Checks

```sh
bun test
bun run typecheck
bun run build
bun run build:companion
```

GitHub Actions runs the tests, typecheck and build on Linux, and the helper
build on Windows, for each push to `main` and each pull request.

## License

MIT. See `LICENSE`.

The WebView2 DLL files in `companion/vendor/` come from the
`Microsoft.Web.WebView2` NuGet package and follow its license.
