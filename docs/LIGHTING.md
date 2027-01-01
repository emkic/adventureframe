# Walls, light and fog of war

## Find the tools

**Pan** moves the map or a token. **Ruler** measures distance. Under them, **Tokens**, **View**, **Draw** and **Map** each open a vertical list. The up and down arrows move between commands and Escape closes the list. **Walls** and **Lights** keep their tools open until you choose **Done**, press Escape or select another tool.

Turn off **Settings → Appearance → Group map tools** to restore the previous layout. Look under **More** for drawing, walls, lights, lighting, map settings, assets and token management. **Fog**, **Minis**, **Pan TV** and **Pause** stay on the left. The preference belongs to your browser.

## Try it in two minutes

1. Choose **Battle map → View → Lighting → Add vault map** and select **Add scene**. The new location has editable walls. It can place up to four visible party members and one enemy from your roster. With no party, the map opens empty. Add characters under **Tokens**, choose **Light & vision** for a torch and switch **Lighting** to **Darkness**.
2. Choose **View → Preview player sight**. Switch between **Party sight** and a character. A gold door cuts off the south stair. The stone pillars cast shadows. **Exit preview** returns to the GM tools.
3. Use the hand to click the south door. Drag a torchbearer through the opening. Close the door and try dragging them back. A blocked move leaves the token where it started.
4. Open **View → Lighting** and click the flame beside a torchbearer to extinguish the light. Click it again to relight it. The clock beside a burning torch pauses its timer while the flame stays lit.

The GM can see a dim version of the whole map. Check the player preview before revealing surprises. **B** blacks out the room and second screen together while you prepare.

## Build a map

Choose **Scenes → New map**. Pick slate, parchment or an uploaded image. Blank maps take columns and rows. An image keeps its proportions, so the column count determines the number of rows. Set the distance per square and its unit. The same scale drives the ruler, torch range and darkvision. When a room or player display is active, new maps default to a full coat of painted fog.

Choose **Create map** to open the wall tools. For an existing location, use **Battle map → Walls**. For decorative ink, use **Draw → Draw**.

| Tool | Gesture | Effect |
| --- | --- | --- |
| Wall | Drag a segment, or tap its two endpoints | Stops movement, light and sight |
| Room | Drag a rectangle, or tap opposite corners | Builds four editable walls |
| Door | Tap a wall to insert a one-square door, or drag a wider span over it | A closed door blocks everything. Use the hand to open it for passage, sight and light |
| Window | Tap a wall or drag a span | Lets sight and light through while stopping movement |
| Adjust | Drag a corner or endpoint | Moves all the edges that share that point |
| Remove | Tap a segment | Deletes that segment, leaving a gap |

Choose **Done** to hide the construction lines and return to Pan. The GM keeps small door markers. The first wall on a map with no lighting setting turns on global illumination. An explicit **Manual** setting stays manual.

**Locked** and **Secret** apply to doors you place next. You can use either or both. To edit an existing door, choose **Walls → Door** and tap it, or right-click its marker in Pan. Selecting either restriction closes an open door. A secret door looks like a wall to players, even with outlines enabled. Its purple GM marker opens the settings. Turn off **Secret door** to reveal the door. Leave **Locked door** on to keep it shut. A locked door has a red GM marker. Release the lock and open the door separately, or turn on **Open door** before saving. The markers never go to the TV.

Drag a door or window along a slanted wall to cut an opening at the same angle. The preview shows the width along the wall. Switch off grid snapping for a precise width.

Wall snapping uses grid intersections. Nearby endpoints join together so light cannot slip through a tiny gap. Turn off **Snap walls to grid** to trace an illustration. Hold **Alt** for a free point. Use **Escape** to cancel a pending endpoint, or right-click empty space to leave the tool. Zoom with the wheel or a pinch. Pan with the hand or middle mouse button. Undo and redo include barriers, lights, movement, fog and ink.

Under **Manage tokens**, **Place** looks for a free spot near the center, clear of barriers and other figures. The pin beside it lets you choose its starting square. To place an existing piece across a closed wall during setup, select it with the hand and choose **Reposition**. This is a GM action. Normal movement checks the full path of the token, including its width. Move in short legs to turn corners. A two-square creature needs a wider opening than a one-square hero.

For quick setup, **Tokens → GM free move** bypasses walls and grid snapping for the GM. You can also use **Map → Map settings → Ignore walls and snapping**. The map edges still apply. Switching scenes or reloading turns this off. Players remain constrained. Moving a sighted token can reveal terrain immediately, so use blackout before staging a surprise.

**Scenes → Scene settings → Map** previews the grid, lets you change opacity, columns, units, background and snapping, and applies the draft when you save. **Map settings → Grid opacity** is a live adjustment on the active board. Zero opacity leaves snapping and measurements intact. The editing tools can show alignment guides.

## Place objects and prepare secrets

1. Choose **Map → Map assets** on the left and select a prop, an item under **Artwork** or **Upload image**. For traps, clues and secret doors, turn on **Place hidden** before placing the first copy. **Files → Place on map** always starts hidden.
2. Adjust the width, orientation and eye on the placement bar, then click a point. **Keep placing** repeats until you finish. The hand moves an unlocked prop, and Alt temporarily disables snapping.
3. Click the prop or find it under **Map assets → On map**. Edit size in grid cells, opacity, rotation and reflection. Lock a floor covering to let pointer actions pass through it. Bring it forward or send it behind other objects. Tokens, grid lines and drawings stay above props. An illustration of a pillar or fire needs separate walls or a token light to affect play.
4. Click **Hide asset** or **Reveal asset**. These act immediately. For creatures, use **Hide token** in the token menu or the eye under **Manage tokens**. You can place new tokens hidden, then reveal them one by one. A character hidden in Party stays hidden across every scene, even with a revealed token.
5. Check **View → Preview player sight** before bringing up the TV. In this scene, a hidden token contributes no light or sight and has no player control, sheet, seat card or entry in player initiative. The GM keeps the piece on the map with an eye badge. Timers keep running.

A prop appears only when its center is visible, with the rest clipped to the lit, uncovered map. The GM browser sends the resulting map pixels. Players receive no prop names, positions, editable layers or source files through placement. The built-in images are publicly bundled. Sharing the same artwork as a handout, scene or portrait is a separate disclosure. Hiding something later cannot erase a previous view. Undo and redo can change visibility, so use blackout for private edits.

## Place a fixed light

1. Choose **Lights → Place** and tap the map. A radial light shines in every direction. You can also drag from the center to set the total range. The first fixed light on a manual map turns on darkness. If **Global** is already on, the map stays bright until you turn it off.
2. Drag a bulb to move the light. Tap it to adjust **Brightness**, **Bright light**, **Total range** and color. Brightness sets intensity. A brightness of 0% or switching the light off removes its illumination. Range includes the fading outer area and uses the map’s units.
3. Choose **Cone** for a directional beam. **Beam width** changes the spread. **Direction** turns clockwise from 0° right, through 90° down and 180° left, to 270° up. **Radial** restores a full circle.
4. Use **Defaults** to set up subsequent lights while working on this map. Drag from the source to aim a new cone. Existing lights stay as they are. The map saves placed lights with the campaign. Defaults reset when you change maps or reload.
5. Use **Preview** to see what the party sees. Tap **Done** to hide the bulb markers. In **Lights → Options → Map lights**, you can find and toggle sources even if the GM markers overlap. Open an individual light and use the trash button to remove it. Undo restores it.

A map holds up to 64 fixed lights. Covered lights and lights on a solid wall line are inactive. Put a sconce just inside the room it lights. Sources need a clear path to the lit ground, and at least one observer needs a clear view of it. Lamps stay where you placed them when the party moves.

## Choose who sees what

**Lights → Global** switches between global illumination and darkness. **Lights → Options** or **View → Lighting** opens the full settings.

| Lighting mode | What reaches players |
| --- | --- |
| Manual | The map and visible pieces, except where covered by painted fog. Barriers still stop movement |
| Global illumination | All ground in sight of an observer, up to opaque barriers |
| Darkness | Ground in sight that also has light, plus each observer’s own darkvision |

Choose **Lights → Vision** and select a token to set sight without adding a torch. **Sight range** is the farthest the token can see, including darkvision. Use 0 for unlimited sight on illuminated ground. **Darkvision** lets it see without light within the chosen distance. Use 0 to require light. Neither setting lets it see through walls. **Use darkness on this map** applies to everyone.

Heroes and allies provide sight by default. Enemies can carry light without giving players their view. Configure **Contribute to party sight** on each token. Hidden tokens and tokens under painted fog contribute neither light nor sight. A visible observer keeps its own piece in darkness so it can move.

- **View → Fog of war → Cover** hides squares even inside a light radius. **Reveal** removes that cover. **Reveal all** leaves lighting and walls in effect. If the view looks empty, check blackout, painted fog, observers and active lights in that order.
- **Remember explored ground** keeps a dim view of terrain each token previously saw. The map records committed positions. Creatures and fresh GM drawings stay hidden beyond sight. **Reset exploration** forgets earlier terrain. A replacement background clears exploration.
- **Draw barriers for players** controls the outlines. By default these are hidden. Enable them to show the visible walls of a blank map. Collision and sight still work.
- **Individual sight online** gives each assigned player their own view with global illumination or darkness. An unassigned seat sees no map terrain until assigned. With this option off, the group shares sight. A TV or projector uses party sight.
- With **Use physical miniatures** enabled, **Tokens → Track miniatures → Individual** updates the corresponding tokens for the TV and online players. **Party marker** gives the TV a single viewpoint and moves the party’s eligible lights together. It records its own explored ground, leaves individual tokens and timers in place, and never moves online viewpoints. **Manual fog** paints cover over the current lighting. To rely only on painted fog, cover any secrets before selecting **Lighting → Manual**. See [Tabletop TV](TABLETOP.md).

## Light a torch

Right-click a token to open the GM action wheel. **Light torch** adds a default torch if needed. It activates Darkness when lighting was off and keeps global illumination if already selected. **Extinguish** saves the remaining burn time. Relighting a spent torch starts a fresh timer with the existing duration. Pressing **Space** locks movement and leaves burning torches running. Use the clock in **Lighting** to pause an individual timer.

Click a token with the hand, then **Light & vision**. Alternatively, open **Lighting** and use the plus beside the character. Lights and sight settings belong to that token on that map.

- Set **Bright light** and **Total range** in map units. Both are radii measured from the piece’s center. A total range of 40 ft and a bright radius of 20 ft give a further 20 ft of dim light. Select a tint or a custom color.
- Choose **Shadowdark torch** for 30 ft of light and a 60-minute real-time countdown. **5e torch** starts at 20 ft bright and 40 ft total, with the timer off. Metric presets use 9 m and 6/12 m. For other units, the presets use six squares and four/eight squares. Choosing a preset selects darkness. Turn off **Use darkness on this map** before saving to keep global illumination.
- **Burn timer** is optional. Set the duration in minutes. **Light torch** starts the clock. Pause to take a break. Extinguishing saves the remaining time. Relighting a spent torch starts a fresh one. **Refill torch** in the editor resets its duration when you save.
- To give a torch to another character, open the current bearer’s **Light & vision** panel. Choose a token without a light under **Pass torch to**, then select **Pass torch**. Its range, color and remaining time travel with it. With two or more timed lights on this map, **Pause all torches** stops the clocks during a break.
- A running timer uses the GM device clock across reloads and scene changes. At zero, the light goes out and visibility updates. The shared **Systems → Shadowdark → Torch timer** is a separate party reminder. **Lighting → Show torch countdowns** controls the time beside each token. The shared clock appears only once started. Use **Player display → Visibility → Show party torch timer** to hide it independently.
- **Darkvision** gives the observer a distance they can see in darkness. It emits no light for another observer. Set it to zero to disable it.

## Animate the light

Turn on **Animate torchlight** under **Lighting** or in the scene editor. Adjust **Flicker intensity** from 0 to 100% and **Animation speed** from 25 to 250%. The scene shares these settings for fixed lights and carried lights. Each light keeps its own color, bright radius, total radius and optional timer. Steady light is the default on new maps.

Animation modulates a small, masked overlay in the browser. A flicker never extends visibility or requires streaming animation frames to other players. The operating system’s reduced-motion setting and **Settings → Performance → Reduce motion** or **Battery** can keep light steady. Timers still count down.

## Online and offline

Local play, drawing, lighting and the second screen work in the single-file edition. To host a remote game, run the [host edition](HOSTING.md). Keep the GM tab open and awake.

The GM browser masks the map before sending it. Positions and settings for fixed lights, door flags and token sight limits stay off player devices. The relay receives a private list of solid segments for collision checks. It sends each player their selected view and the media used by that view. The GM checks movement again. Visibility follows token centers and straight sight lines on a flat map. Uploaded art needs hand-drawn walls. Light painted into an illustration has no mechanical effect.

Every installation includes the example artwork. A player can retain anything previously shared. For a surprise, prepare your own map under blackout before opening a room. Save the campaign with **Export current**. The backup includes the original artwork, geometry, exploration and clocks, so keep it with the GM.
