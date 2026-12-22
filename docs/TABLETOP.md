# Play around a tabletop TV

With a TV connected as a second display, the GM runs the campaign in one browser window and shares a separate view with the group. The same session can include online players through the host edition. A TV shows shared party sight. Online players can have individual sight.

## Before placing minis

1. Extend the computer desktop in display settings. Mirroring would show private GM notes.
2. Choose **Player display → Open display**. Allow pop-ups if requested. Drag the window to your TV. Some browsers also offer **Move to second screen**. Double-click the player screen to enter full screen. Use the panel’s native aspect ratio and disable overscan or picture zoom.
3. Choose **Player display → Projector**. Switch to **Show battle map** if the map is not active. Check the preview and use **B** to conceal the table while preparing.
4. Enable **Auto-size grid for miniatures**. Select or enter the screen’s visible diagonal in inches. The initial preset is 55 inches. **Base size** defaults to 25.4 mm. Use 32 for a 32 mm cell, or **1 inch** to return to standard squares.
5. Check the guide with a ruler. Set player areas and map position before putting pieces down. Enable **Use physical miniatures** if you want digital tokens hidden. It also disables follow mode and reserves the same space as turns and visibility change.
6. Choose **Visibility** to set which information players see. Adjust the scene title, enemies, enemy HP, turn order, dice and clocks separately. Hiding the GM’s combat pane leaves the shared display alone.

## Calibrate from a ruler

Turn on **Show reference squares** while viewing a map. At one inch per square, three squares should measure **3 inches or 76.2 mm** across, from the left edge of the first colored square to the right edge of the last. Ignore the white outline. Enter the combined width you actually measured in millimeters. Choose **Calibrate**, then check again. Calibration also works if you do not know the TV’s diagonal. The guide disappears when you leave Projector.

For example, a span of 80 mm at the one-inch setting is about 5% too wide. Enter 80. The new width is the old width multiplied by 76.2 / 80. The displayed diagonal becomes the effective diagonal for this setup.

The browser reports screen dimensions in CSS pixels. Adventure Frame divides the pixel diagonal by the physical diagonal, then multiplies by the base size in inches. A 55-inch 1920 × 1080 screen uses about 40.1 pixels per inch at native scale. The same 55-inch screen at 3840 × 2160 uses about 80.1. Full screen accounts for the browser’s current viewport. Windows, OS scaling, browser zoom and TV overscan can affect the reading. Use 100% browser zoom and check with a ruler on the intended screen. The physical size is saved with the campaign. Recalibrate or update the diagonal for a different TV.

The map’s **Units per cell** controls in-game distance. A five-foot square can still be one inch across. Adjust line opacity from **Scenes → Scene settings → Map**. Use **Map settings** to adjust it live.

## Position a large map

A 55-inch widescreen TV is about 48 × 27 inches before reserving space for cards. A 60-column dungeon will crop when you use one-inch bases. The TV keeps the physical scale.

- **Shift + left click** on the GM map centers both the display and online players. **Shift + drag** moves the player map as you drag, then sends the final center to online players. Your GM map stays still. The **Pan player view** tool on the left does the same with mouse or touch. The rectangle shows the visible part of the TV. Escape cancels a drag.
- Drag the player display itself to pan just the TV. This also works with a 180° rotation and a calibrated grid. Moving the camera stops **Center on active token**. You can switch it back on under **Projector**.
- Before putting down miniatures, switch on **Projector → Lock display dragging**. It disables dragging on the TV itself. GM commands still move the map beneath real pieces. Pause token movement with **Space** if you want the digital figures to stay put as well.
- Under **Projector → Map position**, click or drag the preview to center an area on the TV. Use arrow keys while the preview has focus to move by one square. The rectangle shows the visible footprint, including the effect of reserved space. This overview is for the GM and can show private map art.
- The center belongs to this scene. Numeric offsets fine-tune alignment in the current view and reset when changing scenes. **Reset** restores centered positioning and 100% manual zoom. Selecting a center stops automatic following.
- **Rotate map 180°** turns the TV map. The GM preview stays oriented toward the GM. When using only digital pieces, **Center on active token** can follow a visible turn.
- Automatic sizing takes precedence over manual zoom. Switch it off for fit-to-screen or fine zoom changes of one percentage point.
- In physical mode, the space reserved for the turn ribbon may remain empty after combat to avoid moving the map. Changing seating layout, screen size, rotation, offsets, grid settings or visibility controls can move the map. Check alignment before returning pieces to play.

## Put a card in front of each player

1. In **Player display → Areas**, choose **Around**, **Across** or **One side** and press **Seat party**. It seats visible heroes, or allies if no heroes are available. It also hides the TV turn ribbon. Pressing it again resets positions.
2. Move the cards in the preview with a finger, mouse or arrow keys. Select the card and rotate it, or choose its facing edge. Add allies individually. Up to sixteen cards can be placed. Reduce **Card size** or change the layout if cards overlap.
3. **Reserve space for cards** docks them at the chosen edges. Otherwise you can position them freely over unused parts of the map. Set **Show TV turn ribbon** independently of the online view.
4. Each public card shows HP, conditions, initiative or crawling seat, and whose turn it is. Hidden characters disappear. Turn details follow the shared initiative switch. Blackout and handouts temporarily hide the cards.

The system cannot sense physical pieces. Move the matching token on the GM screen to update illumination, explored ground and individual online sight. The TV window is silent, so connect the GM computer’s audio output to your preferred speakers.

## Reduce laptop load

Choose **Settings → Performance**. Battery keeps weather and torches steady, disables blur and lowers the maximum raster size used for lighting. Balanced is the default. Detail favors a sharper map. The choices stay in the browser and apply to its second window. Remote players have their own local controls for motion and weather. The GM controls the resolution of the map sent over the network.

| Profile | GM light layer | Shared map with lighting | Individual map with lighting | Weather |
| --- | --- | --- | --- | --- |
| Battery | 1,024 px | 960 px | 800 px | Still |
| Balanced | 1,920 px | 1,600 px | 1,280 px | Up to 24 fps |
| Detail | 2,560 px | 2,240 px | 1,600 px | Up to 30 fps |

These are maximum long-edge values. The actual size depends on the source image and view. Changing profiles preserves world distances and physical grid size. For the lowest load, turn off weather. Shared sight needs fewer map renders than individual sight. Keep the GM tab open and the computer awake while hosting.
