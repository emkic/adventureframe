# Adventure Frame reference

## Controls

| Shortcut | Action |
| --- | --- |
| / or Ctrl/Cmd + K | Find a tool by name or task |
| Arrows, then Enter on the panel tabs | Move to another tab, then open it |
| Left / right with the divider focused | Resize the panel. Press Enter to reset |
| Space | Pause or resume token movement for everyone |
| N / Shift + N | Next / previous turn |
| Left / right arrows | Previous / next scene |
| M | Switch scene art and battle map |
| B | Black out or reveal the player view |
| F | Toggle focus |
| D / J | Dice / journal |
| K / S | Play or pause music / open soundboard |
| 1–9 in the soundboard | Trigger an effect |
| 1–9 with physical miniatures and Individual tracking | Select a seat with the hand or miniature tool, then tap the destination |
| Ctrl/Cmd + Z / Ctrl/Cmd + Shift + Z | Undo / redo a map edit |
| Right-click a token or Shift + F10 on a focused token | Open the GM action wheel |
| Shift + left click as GM | Center the TV and online player maps |
| Shift + left drag as GM | Pan the player view |
| Drag empty space with the hand | Pan your own map |
| Pin tool or player Shift-click | Ping a location |
| Arrow keys with a token focused | Move the token one square |
| Up / down with a map tool focused | Move through tools and read their hints |
| Alt while drawing walls, placing or dragging props | Ignore grid snapping |
| H with an unlocked prop focused | Hide or reveal that prop |
| Right-click empty map space | Return to the hand tool |
| Escape / ? | Go back / open help |

On phones, tabs sit below the map. Choose **Turns** for initiative or **Audio** for music and effects. Tap the same tab again to close it. Portrait and landscape layouts support touch, pan and pinch zoom.

## Your data

Campaigns use IndexedDB, with browser storage and session-only fallbacks. New backup files handle large media collections one file at a time. Work in one GM tab per campaign. The current browser profile and address matter. The single-file and hosted editions have separate storage. The optional Briar Bridge adventure is a separate public example. Campaigns created or changed on your device stay local until you share a view or backup. **Export current** writes a private `.adventure.json` containing notes, characters, history, maps, original uploads, audio and installed systems. A player invitation never needs that file. Keep backups before changing browser, file location or host. Browser cleanup and private browsing can erase local copies.

Images are resized for display with a maximum long edge of 3,000 pixels. The file picker accepts JPEG, PNG, WebP, GIF and AVIF supported by the browser. Animated images become stills. Import only media you have permission to use. Revealing a file to a player lets them retain a copy. Public scenes and messages travel through your chosen host. Read [hosting and privacy](HOSTING.md) for operating limits.

## Project and verification

The client uses TypeScript and Preact, with local fonts, SVG controls and Web Audio. The server uses only Node.js built-ins. The score is composed and synthesized in `scripts/score.py`. Regeneration is optional and uses Python, NumPy, SciPy and FFmpeg. All five MP3s ship ready to play. The illustrations, portraits and map props were generated for Adventure Frame. Bundled third-party license notices are in `dist/notices.txt` and embedded in the portable file.

In the source project, run the following commands after `npm ci`.

| Command | Result |
| --- | --- |
| `npm run check` | TypeScript checks |
| `npm test` | Dice, rules, map, storage, turn and room tests |
| `npm run build` | Optimized client and offline cache in `dist/` |
| `npm run portable` | Also produces `release/Adventure Frame.html` |
| `npm run test:browser` | Builds both editions and runs the browser scenarios. Supply Chromium on PATH, or set `CHROMIUM_PATH` to its executable. |
| `npm run verify` | Runs type, unit and browser checks |
| `npm run guide` | Captures a hybrid session in Chromium, builds the play guide and three walkthroughs, and packages the offline ZIP with Python 3 |
| `npm run release` | Builds both editions and creates the host and source ZIP files using Python 3 |

Read [the research and design decisions](RESEARCH.md) for sources, the table problems considered and the limits of the implementation.
