# What shaped Adventure Frame

Before building the table I reviewed public project documentation, interface definitions and issue reports for MapTool, Owlbear Rodeo, Roll20, Foundry VTT and related modules. A request in an issue tracker describes a use case at a point in time. Current products may have addressed it. This was a source review, with hands-on testing confined to Adventure Frame.

## The common table

[MapTool’s overview](https://github.com/RPTools/maptool/blob/develop/README.md) describes a system-neutral tabletop spanning map interaction, token properties and states, initiative and chat across local and network games. [Owlbear Rodeo’s SDK](https://github.com/owlbear-rodeo/sdk/blob/main/src/index.ts) separates rooms, players, parties, scenes, tools, viewports and broadcasts.

Adventure Frame keeps a campaign on the GM’s device and treats an online room as temporary. One scene can hold both a cinematic image and a tactical map. The GM can draw, measure and manage fog. Players can zoom independently, signal locations and move the character assigned to them. The player screen and room use the same visibility controls.

## Decisions prompted by play reports

| Question at the table | Evidence | What Adventure Frame does |
| --- | --- | --- |
| Can the GM put art on a TV without running a second game? | [MapTool discussion of streaming to another screen](https://github.com/RPTools/maptool/issues/135) | A separate player window receives the presentation. It has its own full-screen control and no second audio stream. The GM can black it out with B. |
| Will one square really fit the miniatures? | [Projector user asking for fine zoom](https://github.com/RPTools/maptool/issues/6025) and [Material Plane hardware requirements](https://github.com/MaterialFoundry/MaterialPlane/blob/master/README.md) | With the screen diagonal or ruler calibration, cell size follows the external display resolution. A map navigator, one-cell steps and rotation help position oversized battlemaps. Seat cards face each player. Physical pieces keep their place as turns change. |
| Can players see the active figure at high zoom? | [Foundry request for token-following on a shared display](https://github.com/foundryvtt/foundryvtt/issues/1656) | The projector can follow the visible active token without moving the GM’s view. Physical miniatures mode suspends following. |
| Can a figure be visible without giving away its HP or position in the order? | [Foundry combat tracker request](https://github.com/foundryvtt/foundryvtt/issues/4534) | Separate switches govern enemy HP, enemy initiative, all initiative and individual visibility. Private notes stay out of assigned sheets. |
| What if someone drags a token into a room by accident? | [MapTool request for simpler undo](https://github.com/RPTools/maptool/issues/2356) | Moving a token updates sight and preserves painted fog. A map’s recent changes can be undone and redone. Grid adjustments preserve covered areas. New backgrounds start covered during live play. |
| How can sound stay varied at a steady level? | [Foundry request for variable repeat timing](https://github.com/foundryvtt/foundryvtt/issues/4718) and [bulk volume report](https://github.com/foundryvtt/foundryvtt/issues/14669) | Timed ambient accents vary independently. One set of music, ambience and effects faders applies across locations. A cue can recall a track, repeat setting and layer mix. Players opt into listening and retain their own volume. |
| Who owns the last torch? | [Shadowdark NPC torch timer request](https://github.com/Muttley/foundryvtt-shadowdark/issues/1372) | The GM can time a shared party torch or use individual, optional burn clocks on the map. Each light has its own range and expiry. |

## Roll20 references for barriers and sight

I reviewed public community scripts in Roll20’s API repository. These describe behavior and data fields. The drawing tools, renderer and movement checks here are independent implementations.

- [Portal](https://github.com/Roll20/roll20-api-scripts/blob/master/Portal/readme.md) and [UDLWindows](https://github.com/Roll20/roll20-api-scripts/blob/master/UDLWindows/script.json) illustrate how doors and transparent barriers differ. The Adventure Frame editor cuts a real opening into an existing segment when you place a door. A closed door stops both movement and light. A window stops movement.
- [TokenController’s wall checks](https://github.com/Roll20/roll20-api-scripts/blob/master/TokenController/src/walls.js) address movement through barriers. Adventure Frame checks the straight path of a circular piece, including its width, for both drag and keyboard movement. The GM and the relay use the same geometry.
- [UDLTorchLight](https://github.com/Roll20/roll20-api-scripts/blob/master/UDLTorchLight/script.json) exposes separate bright and low light settings and a color. Here the outer radius is labeled **Total range** so players can measure the full distance with the ruler. Timed and untimed torches can coexist.
- [SyncPage](https://github.com/Roll20/roll20-api-scripts/blob/master/SyncPage/src/constants.js) distinguishes exploration, token vision and fog settings. Adventure Frame treats painted cover as the GM’s final say. Optional explored terrain is tracked for each observer. Online players can receive separate masked views.

See [the lighting guide](LIGHTING.md) for a playable demonstration and the limits of the visibility model.

## Rules and extensions

[Roll20 community character sheets](https://github.com/Roll20/roll20-character-sheets/blob/master/README.md) and [API scripts](https://github.com/Roll20/roll20-api-scripts/blob/master/README.md) illustrate two distinct extension needs, presenting information and executing logic. [Foundry’s fifth-edition system](https://github.com/foundryvtt/dnd5e/blob/6.2.x/README.md) and the [community Shadowdark system](https://github.com/Muttley/foundryvtt-shadowdark/blob/develop/README.md) show how much a system can change at the table. The [combat hooks](https://github.com/Muttley/foundryvtt-shadowdark/blob/develop/system/src/hooks/combat.mjs) are a useful example of seating order affecting initiative.

Adventure Frame implements two native play aids and a data-only import format. An imported module names attributes, conditions, a roll, an initiative attribute and a short guide. Its dice use a bounded expression parser. The trade-off is deliberate. No third-party script runs, and complex automation needs a native implementation. See [Rule systems](RULES.md).

## Limits worth knowing

- A browser can hide information only before sharing it. Blackout and undo cannot erase something a player has already seen or saved. The example campaigns, starter illustrations and maps are public, including the starter mysteries. For private adventures, use your own material.
- For uploaded maps, the GM browser flattens the fog and drawing layer into a copy before transmitting partial views. A fully covered board sends no map artwork. Campaign backups contain the originals and all GM notes. Keep them private.
- The room server relays the current player view and holds a short event history in memory. Use a trusted host, a private invitation and HTTPS outside a trusted LAN. An operator of the server is part of the trust boundary.
- A browser reports pixels but cannot reliably know the panel’s physical dimensions. Enter the visible diagonal or measure the three-square guide. The GM still moves matching digital tokens for sight and light.

The browser scenarios in the source edition (`tests/browser.mjs`) exercise projection, assigned sheets, a spectator’s feed, campaign restoration, offline audio and the actual pixels of masked uploads. The room tests (`tests/rooms.test.mjs`) exercise permission boundaries and room isolation.
