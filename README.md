# Adventure Frame

Run a tabletop RPG in your browser. Keep notes, tokens and initiative on the game master’s screen while players share a map on a TV. Play offline with physical miniatures and dice, invite remote players or combine both at one table. The art, maps, fonts and music work offline. No subscription or account is required.

## 1.5 preview 5 · Around the campfire

Open **Travel → Camping**. Pick **Forest**, **Jungle**, **Dungeon** or **Road**. Turn on **Show campsite on start**, or use **Preview** and **Show campsite** during a rest. The TV and online seats see the same illustrated watch schedule, current guard and actions. **Map badge** keeps a small clock on the map when the campsite is hidden.

Turn on **Roleplaying scenes** for an optional question each watch. **Check for events** displays a cue before you roll at the table or use the private d6. If you roll an encounter, choose **Show encounter** to display “Encounter!” or your own message. **End encounter** returns to the watch. This also works over the map.

**Finish rest** shows a morning summary until you choose **Done**. The fire follows Shadowdark's campfire rules. In other systems, toggle **Campfire** and use **Publish actions** to share your written tasks.

All four settings and the animation run offline. **Reduce motion** or **Battery** keeps the flame still. [Read the campsite walkthrough](docs/EXPEDITION.md#make-camp).

### The table at a glance

**Press `/` to find a tool.** Type “locked door”, “align hex grid” or “share handouts”. The results show the menu path. Press **Enter** to open one. **Ctrl+K** and **⌘K** also work.

- **Left of the map** • Pan and Ruler stay visible. Choose Tokens, View, Draw, Map, Walls or Lights for related tools. Zoom and fit sit on the opposite edge.
- **Right panel** • Keep one task open beside the map. Turns holds initiative. Scenes, Party, Journal, Travel, Dice and Audio each have a tab. Drag the divider to resize the panel, double-click it to reset, or select the current tab again to collapse. On phones, use the bottom tabs.
- **Top bar** • Open the crest for campaigns, files, systems and settings. Switch between Scene and Battle map in the middle. Use Player display to preview what the group will see. The eye button or **B** blacks out the screen.
- **Online play** • Hosting adds Chat. Players get Chat, Dice, Character, Journal, Table and Settings. Messages and rolls stay beside the map. Check the recipient above the message box before sending a whisper. The TV stays free of controls and chat.

[Find your tools](docs/GUIDE.md#find-your-tools) or open **Adventure-Frame-Guide.html** in the offline kit for screenshots of both sides of the table.

### Travel and camp

This branch includes the next set of tools for running a game in person. **[Read the travel and camp guide](docs/EXPEDITION.md)** or open **Expedition-Guide.html** in the preview’s offline kit. The guide includes a [sample calendar](examples/Wayfarer.calendar.json) and side-by-side examples of what the group sees.

- **Travel** on the right sets a scene’s danger, edits the campaign calendar and opens hex travel or camping. Show the day and danger on the TV and in online rooms. Create custom months or import a JSON or CSV file.
- **Travel → Hex travel → Align to map** matches the grid to two printed hex centers. Zoom in for fine adjustments or measure several steps along a row. New hex maps start dark. Left-click to cycle through dim, opaque and revealed.
- In **Hex travel**, choose **Party pin** on the map to place a single pin. Turn on **Record route** to connect stops. Drag a stop or use **Edit route** to move, insert or remove one. Only the GM sees the trail.
- **Scenes → Add scene** starts with a blank backdrop. Pick **Dark** for a black screen. You can keep the battle map and scene art separate.
- **Camping** tracks actions, watches, interruptions and rest. Shadowdark supports all eight tasks, physical or digital checks, temporary campfire light, supplies and meal bonuses. Other systems use custom watches and written actions.
- **Player display → Announce** sends large text to the group. Preview the font, size and position before showing it.
- **Edit in place.** Right-click a wall, window or door to change its type. Click an initiative number to edit it and choose **Sort by score** when ready.

**Try it in a separate campaign.** Click the campaign name, choose **Import backup** and open [Rainmoot Crossing](examples/Rainmoot-Crossing.adventure.json). Reveal the far bank, make camp in a stone circle, then open a hidden gate at dawn. [Follow the three scenes](docs/EXPEDITION.md#try-rainmoot-crossing) with physical dice and miniatures.

To build this preview from source, run `npm ci` and `npm run portable`, then open `release/Adventure Frame.html`. Run `npm run guide` for the full offline kit. Export a backup before using a preview with a campaign you care about.

## Stable downloads · 1.4.0 · The Digital Table

| Choose an edition | Get started |
| --- | --- |
| **[Play offline · ZIP](https://github.com/emkic/adventureframe/raw/refs/heads/downloads/v1.4.0/Adventure-Frame-Offline.zip)** | For in-person play, extract the ZIP and open **Adventure-Frame.html** in a desktop browser. Allow pop-ups for the second screen. The kit includes three illustrated guides and two practice campaigns. |
| **[Host a multiplayer room · ZIP](https://github.com/emkic/adventureframe/raw/refs/heads/downloads/v1.4.0/Adventure-Frame.zip)** | Install [Node.js 20 or newer](https://nodejs.org/) on the host. Extract the ZIP and run `node server/index.mjs`, double-click **Start.cmd** on Windows or run `sh start.sh` on macOS or Linux. Players join from a browser. |
| **[Build from source · ZIP](https://github.com/emkic/adventureframe/raw/refs/heads/downloads/v1.4.0/Adventure-Frame-Source.zip)** | Extract the project, run `npm ci` and use `npm start` for the host or `npm run portable` for the single-file app. |

[Release notes](https://github.com/emkic/adventureframe/releases/tag/v1.4.0) · [SHA-256 checksums](https://github.com/emkic/adventureframe/blob/downloads/v1.4.0/SHA256SUMS.txt) · [All downloads](https://github.com/emkic/adventureframe/tree/downloads/v1.4.0) · [Quick guide](docs/GUIDE.md) · [Hosting guide](docs/HOSTING.md)

If your browser blocks local files, start the host and visit the address it prints, usually [http://localhost:3000/](http://localhost:3000/).

**Upgrading?** Click the campaign name and choose **Export current** in your existing version. Keep that backup. Use **Import backup** if you move to a different file, browser or host. For online play, end the room and update the host and all browser tabs together.

## What’s new in 1.4

- **Play on a horizontal TV.** Align an imported map from a 3 × 3 grid sample, calibrate the squares with a ruler and lock the map under your miniatures. Track individual seats or a shared party marker. Numbered rings guide everyone when you need to move the map.
- **Find the right tool.** Pan and Ruler stay visible. Open a category for its tools or turn off **Settings → Appearance → Group map tools**. **Player display** separates the live preview, TV setup, seat cards and visibility controls.
- **Build rooms and light them.** Hide construction lines during play. Add locked or secret doors, radial lights and directional beams. Set each token’s sight range and darkvision. Global illumination lights open ground while walls and closed doors still block sight.
- **Share several clues.** Show up to eight handouts together. Two appear side by side on a wide TV. Move and resize them in private or directly on the player display, then return to the locked map.

| GM tracks the miniatures | Players see the same map with space for real pieces |
| --- | --- |
| ![The GM’s bridge map with digital tokens and numbered seat controls](https://raw.githubusercontent.com/emkic/adventureframe/downloads/v1.4.0/Miniatures.jpg) | ![The locked TV shows the bridge without digital tokens and a character card at each edge](https://raw.githubusercontent.com/emkic/adventureframe/downloads/v1.4.0/Tabletop-TV.jpg) |

**Try it in five minutes.** Open **Workshop-Guide.html** from the offline ZIP. In Adventure Frame, click the campaign name, choose **Import backup** and select [The Lantern Key](https://github.com/emkic/adventureframe/raw/refs/heads/downloads/v1.4.0/The-Lantern-Key.adventure.json). Compare the heroes’ sight, show both journal clues and open the secret north door. The example opens as a separate campaign.

## Run the first scene

The built-in campaign **The Shattered Crown** opens at Emberfall Keep. Use these steps to try a scene before you start your own game.

![Emberfall Keep, scene thumbnails, initiative and audio on the GM screen](https://raw.githubusercontent.com/emkic/adventureframe/downloads/v1.4.0/Adventure-Frame.jpg)

1. Open **Scene notes** at Emberfall Keep. The goblin scout has a signet ring and a reason to bargain. The players can follow the courier’s scarf or question the ferryman.
2. Press **K** for the score. In **Audio → Music → Scene sound cues**, switch on **Follow scene changes** if you want music and layers to follow the journey. Select a weather or time label on the scene to change the atmosphere.
3. Choose **Battle map** to put the party on the bridge. Choose **Pan** to drag a token, **View → Fog of war** to cover or reveal squares and **Ruler** for distances. Shift-click the bridge to center the player maps there.
4. Select a name in **Initiative** to adjust HP or conditions. The three dots next to a figure open its sheet. **Next turn** advances the highlighted combatant and counts rounds. Open **Initiative options → Saved encounters** to save or load a lineup.
5. If the group meets the ferryman in **The Gilded Stag**, open **Journal → A letter from the abbey** and choose **Show to players**. This shares the entire entry. Click **End handout** to return to the scene.
6. Click the campaign name and choose **Export current** to save a portable copy. To start a blank roster, use the same menu to create a campaign with the starter adventure switched off.

To compare clues, choose **Player display → Overview → Share handout**. Select artwork and journal entries, then choose **Show to players**. Use **Edit handouts** to prepare changes privately or **Arrange on TV** for live adjustments. See [Handouts on the tabletop](docs/TABLETOP.md#show-two-clues-side-by-side) or open **Handouts-Guide.html** from the offline ZIP.

## Run a turn from the map

Press **F** for **Focus** to hide the header and right panel. On a wide screen the active character and **Next turn** stay above the map. Open **Player display** with the monitor icon. Press **F** again to bring the panels back.

**Right-click a token** to open the GM action wheel. On touchscreens, hold a token with the hand tool. Set the amount in the center and choose **Damage** or **Heal**. The other wedges toggle the torch, hide or reveal this token, open conditions and show details. The wheel stays open for consecutive changes. Press Escape or click outside to close it.

![Lyra’s token wheel with health, torch, visibility and condition controls](https://raw.githubusercontent.com/emkic/adventureframe/downloads/v1.4.0/Token-Wheel.jpg)

**Press Space** to pause or resume all token movement. The GM and players can still pan, change HP and take turns. Real-time torches continue burning. Use **N** and **Shift + N** for the next and previous turns.

**Shift-click** to center the player view or **Shift-drag** to pan it without moving your GM map. **View → Pan player view** also works by touch. An unlocked TV follows the drag live. Online players receive the final center on release, keep their zoom and can still pan independently. These controls preserve fog and sight rules.

## Draw a map and light the dungeon

**Pan** and **Ruler** stay at the top of the left toolbar. Choose **Tokens**, **View**, **Draw** or **Map** to open a column of related tools. **Walls** and **Lights** keep their tools open while you work. To restore the previous layout, turn off **Settings → Appearance → Group map tools**. This choice stays in your browser.

[Around the table](docs/GUIDE.md) walks through the controls. For an interactive comparison of the GM, TV and two player views, open **Adventure-Frame-Guide.html** in the offline ZIP.

For an English Shadowdark adventure, click the campaign title and choose **Play The Dawn Thief**. This makes a new copy, so any games you already saved keep your own text. You can also import the [campaign backup](examples/The-Dawn-Thief.adventure.json). Open **Journal → Embers Beneath the Sea** for the first scene. The Shadowdark torch starts paused. The adventure includes three maps and shareable clues. Keep the campaign file with the GM.

Choose **Scenes → New map** to build on slate, parchment or an uploaded image. In **Battle map → Walls**, drag a room and tap a wall with **Door** to cut an opening. You can make it **Locked**, **Secret** or both. **Done** hides construction lines. Use the small GM door markers to open ordinary doors or change a lock or secret.

In **Lights**, click to place a fixed radial source or drag from its center to size it. Click a bulb to set its bright radius, total range, brightness, color or cone. **Vision** sets a token’s sight and darkvision without lighting a torch. **Global** lights all terrain in sight, respecting walls, closed doors and painted fog. Turn it off for darkness.

| GM places the lights | Players see the lit floor up to the closed doors |
| --- | --- |
| ![The GM sees the full vault and three editable light sources](https://raw.githubusercontent.com/emkic/adventureframe/downloads/v1.4.0/Lantern-Key-GM.jpg) | ![The players see a lit chamber and a blue beam that stops at the top of the stair](https://raw.githubusercontent.com/emkic/adventureframe/downloads/v1.4.0/Lantern-Key-TV.jpg) |

For carried light, select a token and choose **Light & vision** for its bright radius, total range, color, optional timer and darkvision. Use **View → Lighting → Animate torchlight** to enable flicker and adjust its intensity and speed.

Choose **Tokens → GM free move** for moving through walls or off grid. This resets when changing scenes. Players still obey the walls. In this preview, **Turns** opens initiative. Use **Audio → Mixer** to set levels or **Audio → Pin to Turns** to keep playback controls beside initiative. **Scenes → Scene settings** lets you preview the map, adjust grid opacity, choose the opening view, hide a location name, set light and weather, mix a cue and write private notes.

Try **Battle map → View → Lighting → Try a torchlit dungeon** for an editable example. Choose **View → Preview player sight** to check party or individual sight. See [Walls, light and fog of war](docs/LIGHTING.md) for the full controls.

## Place props and hide surprises

Choose **Battle map → Map → Map assets** on the left. Select one of 12 props, find artwork by folder or tag, or upload an image. Turn on **Place hidden** for a trap or clue. Click to place it. The hand moves pieces and opens their size, rotation, opacity, flip and layer controls. Find locked objects in **Map assets → On map**. **Keep placing** lays out repeated copies. Press Escape to finish.

Click a token and choose **Hide token** to hide it in this scene. Use **Tokens → Manage tokens → Place new tokens hidden** to set up an ambush. Use **Party** for campaign-wide character visibility. Hidden tokens contribute no light or sight and leave player controls, initiative and TV cards. The GM can see and reveal them. Visible assets respect fog and line of sight. Players get the map pixels, with the source image kept in the GM’s files. A player may retain anything previously shared.

![The GM sees a hidden scout and a concealed chest among the props on the bridge map](https://raw.githubusercontent.com/emkic/adventureframe/downloads/v1.4.0/Map-Assets.jpg)

## In person

Extend the desktop to keep your GM screen private. Choose **Player display → Overview → Open display**, drag the new window to the TV and double-click it for full screen. Sound plays from the GM computer. Choose **Done** to return to the game with the TV running.

| In Player display | Use it to |
| --- | --- |
| **Overview** | Preview the TV, switch between scene art and the map, or share a handout. **B** hides or reveals the TV and online views. |
| **TV setup** | Size, position and lock the map on the physical screen. |
| **Seat cards** | Optionally put character information at the edges of a tabletop TV. Skip this for paper sheets. |
| **Visibility** | Choose which details the TV and online players see, including initiative, rolls and enemy HP. |

### Put miniatures on a horizontal TV

1. Switch to **Battle map**. If the image has printed squares, choose **Map → Map settings → Align printed grid**. Drag across three squares each way. Check the far edge and apply.
2. In **Player display → TV setup**, switch on **Use physical miniatures**. In **Grid size**, turn on **Auto-size grid for miniatures**, enter the screen diagonal in inches and select the base size. For one-inch squares, the three reference squares should span **76.2 mm**. Enter the actual measurement and choose **Calibrate** if needed.
3. If you want cards, choose **Seat cards → Seat party**. Return to **TV setup → Map position** to center the room. Turn on **Lock table** before setting down the pieces. The lock keeps the map in place even when the GM directs online players. **Block dragging on TV** only blocks drags on the TV.
4. Choose **Tokens → Track miniatures** on the GM map. In **Individual**, choose a character or press **1–9** and tap their new square. **Party marker** moves the group’s shared sight and light. **Manual fog** lets you paint cover or reveal squares.
5. To pan mid-session, use **Reposition miniatures**. Lift the pieces, change the view, then put each visible piece on its numbered ring and select **Finish & lock**.

See the [TV setup and troubleshooting guide](docs/TABLETOP.md) and [illustrated guide chapters](docs/GUIDE.md) for a practice encounter and mixed online play.

| Two clues on the TV | Numbered rings for replacing miniatures |
| --- | --- |
| ![Whisperwood and a letter from the abbey shown side by side](https://raw.githubusercontent.com/emkic/adventureframe/downloads/v1.4.0/Handouts-TV.jpg) | ![A repositioned bridge map with rings showing where to put the four figures](https://raw.githubusercontent.com/emkic/adventureframe/downloads/v1.4.0/Reposition.jpg) |

For physical dice, choose **Turns** and click each initiative number to enter a result. Select **Sort by score** and click a name to set the first turn. For digital rolls use **Roll & start**. Shadowdark tracks clockwise **Crawling** cycles separately from combat rounds. **End combat** returns to the paused exploration turn. In other systems it stops the turn order while retaining the roster. **Turns → Initiative options → Hide combat pane** hides the GM tracker.

## Online

From the running host, choose **Online room → Host online room**. Select a reachable invitation address, send the link or show the QR code, and assign characters. Use **Lock new joins** when the party has arrived. The room supports up to 24 guests. Keep the GM tab open. The host package needs an accessible HTTPS deployment for ordinary Internet play. A localhost address only works on the host computer.

Players can chat, whisper to the GM, roll dice, listen at their own volume, measure and ping. Assigned players can move their figure, use the sheet, adjust HP and end their turn. The Journal is private to each player’s browser and seat. Download your journal before the room closes. Players can hide their own turn ribbon and adjust motion. The GM retains ownership of the campaign. For a mixed group, use **Settings → Table → Player display** during an online game.

## Prepare your campaign

- **Scenes** holds each location’s art, weather, private notes, audio cue and battle map. Click the current title to edit a location, reorder or duplicate it. The thumbnail strip scrolls. The focus button hides the surrounding GM interface.
- **Files** organizes artwork, maps, portraits, characters, handouts, audio and reference PDFs in folders. Search by name or tag, star favorites, import multiple files and move groups together. **Export sheet** includes private GM notes. Use **Export player copy** for the version without those notes. Assigned online players get a filtered sheet.
- **Party** holds heroes, allies and enemies. Add portraits, custom actions, gear and private GM notes. Use the crossed swords to include a figure in initiative. Hiding a figure removes it from player-facing views.
- **Battle map** supports uploads, two blank boards, a square grid, snapping, token size, units, distance, ink, erasing, fog, pings, undo and redo. Movement updates dynamic sight while painted fog stays in place. A new map is covered automatically during live play. The GM can still see beneath it.
- **Dice** understands formulas such as `d20+3`, `2d20kh1`, `4d6kl3`, `d%` and `d8+d4`. Save reusable shortcuts or send `/r 2d6+1` in chat. Check the recipient first. Private GM rolls from the tray stay on the GM computer.
- **Systems** starts neutral. Install **D&D 5e** or **Shadowdark** in one click, or import a [custom JSON definition](examples/wayfarer-system.json). See the [rules guide](docs/RULES.md) for supported mechanics and attribution. Bring your own rulebooks.
- **Audio** has five original instrumental scores, eight ambient layers, twelve synthesized sound effects, mood presets and separate music, ambience and effect volumes. Mute affects your own device. **Stop all** ends the table mix. Import music up to 12 MiB per track and soundboard recordings up to 30 seconds and 2 MiB each.
- **Settings → Appearance** offers High Fantasy, Dark Fantasy, Enchanted Forest, Arcane, Royal Court and black-and-white OSR Ink. **Performance** offers Battery, Balanced and Detail profiles, plus motion and weather controls on each device. Under **Storage** you can check offline readiness, remove unused media or import a backup as a new copy.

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

In the preview, phone tabs sit below the map. Choose **Turns** for initiative or **Audio** for music and effects. Tap the same tab again to close it. Portrait and landscape layouts support touch, pan and pinch zoom.

## Your data

Campaigns use IndexedDB, with browser storage and session-only fallbacks. New backup files handle large media collections one file at a time. Work in one GM tab per campaign. The current browser profile and address matter. The single-file and hosted editions have separate storage. The included adventures are public examples. Campaigns created or changed on your device stay local until you share a view or backup. **Export current** writes a private `.adventure.json` containing notes, characters, history, maps, original uploads, audio and installed systems. A player invitation never needs that file. Keep backups before changing browser, file location or host. Browser cleanup and private browsing can erase local copies.

Images are resized for display with a maximum long edge of 3,000 pixels. The file picker accepts JPEG, PNG, WebP, GIF and AVIF supported by the browser. Animated images become stills. Import only media you have permission to use. Revealing a file to a player lets them retain a copy. Public scenes and messages travel through your chosen host. Read [hosting and privacy](docs/HOSTING.md) for operating limits.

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

Read [the research and design decisions](docs/RESEARCH.md) for sources, the table problems considered and the limits of the implementation.
