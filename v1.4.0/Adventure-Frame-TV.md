# The Digital Table · Play around a tabletop TV

With a TV connected as a second display, the GM runs the campaign in one browser window and shares a separate view with the group. The same session can include online players through the host edition. A TV shows shared party sight. Online players can have individual sight.

## Which controls do I need?

For physical miniatures and paper sheets, start with **Overview** and **TV setup**. You can leave the online room closed.

| In Player display | What it does | Who sees the result |
| --- | --- | --- |
| **Overview** | Check the player view, open or close the TV, switch artwork and map, share a handout or black out the screen. | The preview is private. What you choose to show also goes to online players. |
| **TV setup** | Hide digital pieces, set the size of a square and lock the map in place. | TV only. The GM map keeps its tokens. |
| **Seat cards** | Add optional character cards around the TV. | Anyone at the TV can see them. |
| **Visibility** | Choose whether to share the scene name, turns, enemies, HP, rolls and timers. | TV and online players. |

**Overview** shows the shared view. With the TV closed, it uses a sample widescreen size. Use **View → Preview player sight** on the GM map to inspect an individual character’s vision. The **Map position** navigator is a private GM tool that can show hidden map art.

## Prepare sight and lighting

On the left, choose **Walls** to trace a room and add doors. Choose **Done** to hide the guides. The small door markers belong to the GM. Under **Lights**, tap to place a radial source or drag to set its range. Tap the bulb to edit it. Move the shared party marker or an individual miniature to check that carried light travels with the token and fixed lights stay in place.

Use **Lights → Vision** to choose a token and limit how far it sees. **Global** lights all ground in sight. Closed doors and walls still block sight. Turn Global off to require light or darkvision. Preview the party before exposing the TV. The TV always uses shared sight. The controls and markers stay on the GM screen.

This guide uses the grouped toolbar. To use the previous layout, turn off **Settings → Appearance → Group map tools**. Open **More** for Walls, Lights and Lighting, and use **Minis** on the left for tracking.

## Show two clues side by side

Choose **Player display → Overview → Share handout**. Select a picture in **Artwork**, then a second picture or a **Journal** entry. You can upload several pictures at once. Each check mark adds an item to the private preview. Select it again to remove it. Only choose entries whose full text and artwork the players may see.

**Automatic** puts two handouts side by side on a wide screen and stacks them on a tall screen. Up to eight can share a display. For more than two, the group fits into a grid. Use **Side by side** or **Stacked** to force a row or column. The arrow buttons change the order.

For a custom layout, drag the lower-right corner to resize a handout, then drag it to move. A full-screen handout needs shrinking before it can move. The selector below the preview lets you reach an obscured item and bring it to the front. With a handout focused, press arrow keys to move it or Shift + arrow keys to resize it. **Position and size** takes percentages of the screen. **Auto arrange** resets the layout.

**Show to players** replaces the map or scene temporarily. **Edit handouts** lets you work privately until you choose **Update display**. Under blackout, select **Keep hidden** and reveal when ready. Sharing from a single file or journal entry directly replaces the selection. Use the editor to add to it.

For a touch TV or a second mouse, choose **Arrange on TV** in Overview. Each change is shared immediately on release, including with any online room. Only the local player window gets handles. Press **Done** there or **Finish arranging** on the GM screen. **End handouts** returns to the same locked map. Moving a handout never changes the grid scale.

## Before placing minis

1. Extend the computer desktop in display settings. Mirroring would show private GM notes. Select **Battle map**. If the image includes printed grid lines, align them first.
2. Choose **Player display → Overview → Open display**. Allow pop-ups if requested. Drag the new window to your TV. Some browsers also offer **Move to second screen**. Double-click that window for full screen. Use 100% browser zoom and disable TV overscan.
3. In **TV setup**, turn on **Use physical miniatures** to hide tokens on the TV and stop following turns. Under **Grid size**, turn on **Auto-size grid for miniatures**. Enter the visible screen diagonal in inches. The initial preset is 55 inches. Set **Base size** to 25.4 mm for one-inch squares or 32 for a 32 mm cell.
4. Turn on **Show reference squares**. For a one-inch grid, check that three squares span 76.2 mm. Calibrate if needed.
5. If you want visible character information, arrange **Seat cards** before locking. Use **Visibility** to choose what gets shared.
6. Open **TV setup → Map position** and center the room. Check the physical size one last time, turn on **Lock table** and place your miniatures.
7. Choose **Done** to return to the GM controls. On the left, use **Tokens → Track miniatures** to tell the app where pieces move. **Close display** shuts the TV window.

## Align a map with a printed grid

Map alignment tells Adventure Frame where the squares are in an image. TV calibration sets the size of each square on the glass. Changing either setting leaves the other intact.

1. Before locking, open **Map → Map settings → Align printed grid** on an image. The editor is also available in **New map** after choosing an image and under **Scene settings → Map**.
2. Pick a clear intersection on the printed grid. Drag to the opposite corner of a block **three squares wide and three squares high**. You can drag in either direction. Use **Zoom into artwork** and **Pan** for a small grid, then return to **Trace 3 × 3**.
3. Inspect the lines far from the sample. A constant offset calls for **First line X (px)** and **First line Y (px)** or the one-pixel arrows. If the error grows across the image, adjust **Cell size (px)**. Measurements refer to the stored image, which may be resized during import.
4. Choose **Apply alignment**. In Scene settings, also choose **Save scene**. **Cancel** discards the preview. **Reset grid** returns to an edge-aligned whole-column grid. Turn **Show grid** off if you prefer just the printed lines. Snapping, fog, walls and distances still use the aligned grid.

The tool expects straight, square cells parallel to the image edges. It supports 4–80 cells across, including fractional margins. It keeps the entire illustration and leaves tokens, walls and props at their existing image positions. If you had painted fog, every new square that overlaps covered ground stays covered. Reveal any extra border squares after checking the player preview.

## Calibrate from a ruler

Turn on **Show reference squares** while viewing a map. At one inch per square, three squares should measure **3 inches or 76.2 mm** across, from the left edge of the first colored square to the right edge of the last. Ignore the white outline. Enter the combined width you actually measured in millimeters. Choose **Calibrate**, then check again. Calibration also works if you do not know the TV’s diagonal. The guide disappears when you leave **Grid size**.

For example, a span of 80 mm at the one-inch setting is about 5% too wide. Enter 80. The new width is the old width multiplied by 76.2 / 80. The displayed diagonal becomes the effective diagonal for this setup.

The browser reports screen dimensions in CSS pixels. Adventure Frame divides the pixel diagonal by the physical diagonal, then multiplies by the base size in inches. A 55-inch 1920 × 1080 screen uses about 40.1 pixels per inch at native scale. The same 55-inch screen at 3840 × 2160 uses about 80.1. Full screen accounts for the browser’s current viewport. Windows, OS scaling, browser zoom and TV overscan can affect the reading. Use 100% browser zoom and check with a ruler on the intended screen. The physical size is saved with the campaign. Recalibrate or update the diagonal for a different TV.

The map’s **Units per cell** controls in-game distance. A five-foot square can still be one inch across. Adjust line opacity from **Scenes → Scene settings → Map**. Use **Map → Map settings** to adjust it live.

## Position a large map

A 55-inch widescreen TV is about 48 × 27 inches before reserving space for cards. A 60-column dungeon will crop when you use one-inch bases. The TV keeps the physical scale.

- **Shift + left click** on the GM map centers both the display and online players. **Shift + drag** moves the player map as you drag, then sends the final center to online players. Your GM map stays still. The **View → Pan player view** tool does the same with mouse or touch. The rectangle shows the visible part of the TV. Escape cancels a drag.
- Drag the player display itself to pan just the TV. This also works with a 180° rotation and a calibrated grid. Moving the camera stops **Center on active token**. You can switch it back on under **TV setup → Map position**.
- **Map position → Fine adjustments → Block dragging on TV** stops accidental drags on the TV itself. The GM can still direct the TV. For real pieces, use **Lock table** instead.
- Under **TV setup → Map position**, click or drag the preview to center an area on the TV. Use arrow keys while the preview has focus to move by one square. The rectangle shows the visible footprint, including the effect of reserved space. This overview is for the GM and can show private map art.
- The center belongs to this scene. Numeric offsets in **Fine adjustments** fine-tune alignment in the current view and reset when changing scenes. **Reset position** restores centered positioning and 100% manual zoom. Selecting a center stops automatic following.
- **Rotate map 180°** turns the TV map. The GM preview stays oriented toward the GM. When using only digital pieces, **Center on active token** can follow a visible turn.
- Automatic sizing takes precedence over manual zoom. Switch it off for fit-to-screen or fine zoom changes of one percentage point.
- In physical mode, the space reserved for the turn ribbon may remain empty after combat to avoid moving the map.

## Keep the map under the pieces

**Lock table** fixes the TV center, scale, rotation and space reserved around the map. Active-token follow stops. Drag to pan the GM map as usual. If you also host a room, Shift commands can still direct online players. Blackout, handouts, changing turns, updating cards and hiding a character leave the locked map in place when it returns.

Use **B** to black out the display or reveal it. This works in the Player display and repositioning panels as well. **Space** pauses token and marker movement independently. Torches keep burning. Use the clock in **View → Lighting** to pause a torch for a break.

Lift the pieces before unlocking to change a scene, background, grid dimensions, rotation or screen setup. The lock is saved with the campaign. On a new display, unlock before entering full screen and recheck the ruler. Changes outside the app, including TV zoom, operating system scaling and moving the browser window, can change the real-world alignment. A smaller window can crop a locked view.

## Update the physical positions

Adventure Frame does not sense the pieces. With **Use physical miniatures** on, choose **Tokens → Track miniatures** on the left. Each map remembers its tracking mode.

| Mode | GM action | Effect on the table |
| --- | --- | --- |
| **Individual** | Pick a hero or ally from the strip or **Seating plan**, or press **1–9** with the hand or miniature tool. Tap the destination. | The corresponding token moves, taking its sight and lights with it. This updates assigned online players too. |
| **Party marker** | Select the intended starting hero first. Switch modes and tap to place the group at each new position. | One viewpoint carries the party’s eligible lights and darkvision on the TV. It keeps separate explored ground. Individual positions, personal sight and burn timers stay with each token. |
| **Manual fog** | Use **Cover** and **Reveal** to paint squares. **Cover all** hides the map and selects the reveal brush. | Existing lighting still applies. For painted fog alone, cover secrets first and choose **View → Lighting → Manual**. |

Place a visible hero or ally with sight before starting a party marker. Hidden or fogged tokens supply no light or sight. Changing back to Individual restores the original token positions. Bring them up to date before using those positions for combat. In mixed games, online players continue to see through their tokens even while the TV follows a marker.

Open a door before crossing it. Take long moves around corners in stages. Both position modes respect painted destinations, walls, token size, snapping and movement pause. **Tokens → GM free move** is for setup with the hand. In Individual or Party marker mode, drag to pan your own map. Press **Escape** to return to the hand.

## Move a locked map mid-session

Open **Player display → TV setup → Reposition miniatures**, or use the move button beside the lock on the miniature strip. Start with your digital positions up to date. Blackout and handouts must be off.

1. **Lift.** Match the physical pieces to the numbered rings on the TV. Only public pieces get guides. In group mode one ring represents the party. Keep track of any additional pieces by hand. When everyone has lifted the pieces, choose **Pieces lifted**.
2. **Move map.** Click or drag the GM overview, press its arrow keys to move one square, or choose a recorded piece to center it. Check the off-screen warnings. **Original position** returns to the initial view for placement. The overview can show private artwork.
3. **Place.** Choose **Place pieces**. Put each miniature on the matching ring. Leave off-screen pieces aside. Use **Lift again** for another adjustment. Choose **Finish & lock** to restore the normal display at the new center.

The table stays locked throughout. Movement pauses for the GM and connected players, then returns to its previous state. Clocks keep running, so a piece that loses visibility may lose its ring. A TV number identifies a place in this move only. It can differ from the GM seat shortcut.

## Put a card in front of each player

1. In **Player display → Seat cards**, try **Around**, **Across** or **One side**. The first layout preview is private. Press **Seat party** to put the cards on the TV. It seats visible heroes, or allies if no heroes are available. It also hides the TV turn strip. Pressing it again resets positions.
2. Move the cards in the preview with a finger, mouse or arrow keys. Select the card and rotate it, or choose its facing edge. Add allies individually. Up to sixteen cards can be placed. Reduce **Card size** or change the layout if cards overlap.
3. **Reserve space for cards** docks them at the chosen edges. Otherwise you can position them freely over unused parts of the map. Set **Show TV turn strip** independently of the online view.
4. Open **Choose what appears on cards** and select **Follow play** to prioritize light and resources in exploration and HP and initiative in combat. Choose **Exploration** or **Combat** to keep that arrangement. The card size stays constant.
5. Toggle HP, conditions, current turn, next turn, light timers and resources separately. Turn details require **Visibility → Show initiative**. **Up next** follows the public order and respects skipping downed characters. Countdown labels require **Show torch countdowns**. The party torch is a separate clock.
6. Resources are off by default. Enabling them shares Shadowdark luck or the total number of remaining 5e spell slots with everyone who can see the TV. Hidden characters disappear. Blackout and handouts temporarily hide the cards. When locked, changing card size or adding a new edge may cover the map because the margins are fixed.

The TV window is silent. Connect the GM computer’s audio output to your preferred speakers.

## Practice with The Dawn Thief

Open a fresh copy from the campaign menu. Choose **View → Lighting**, resume Liv Reed’s paused torch and extinguish Runa’s light to isolate Liv’s flame. Switch off **Remember explored ground** if you want to see exactly what the torch reaches. Seat the party, calibrate the TV and lock the table.

Press **1** to select Liv. Move her just above the south door, try to cross it while closed, then open it and tap the floor below the doorway. The floor beyond should light up. Press **Space** to check that movement pauses while her timer keeps counting. Resume movement. Start combat, then end it. The previous crawling turn should return. The TV map should stay registered with a base throughout, and the hidden opposition and private notes should stay off the TV.

## Reduce laptop load

Choose **Settings → Performance**. Battery keeps weather and torches steady, disables blur and lowers the maximum raster size used for lighting. Balanced is the default. Detail favors a sharper map. The choices stay in the browser and apply to its second window. Remote players have their own local controls for motion and weather. The GM controls the resolution of the map sent over the network.

| Profile | GM light layer | Shared map with lighting | Individual map with lighting | Weather |
| --- | --- | --- | --- | --- |
| Battery | 1,024 px | 960 px | 800 px | Still |
| Balanced | 1,920 px | 1,600 px | 1,280 px | Up to 24 fps |
| Detail | 2,560 px | 2,240 px | 1,600 px | Up to 30 fps |

These are maximum long-edge values. The actual size depends on the source image and view. Changing profiles preserves world distances and physical grid size. For the lowest load, turn off weather. Shared sight needs fewer map renders than individual sight. Keep the GM tab open and the computer awake while hosting.
