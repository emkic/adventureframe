# Adventure Frame 1.5 preview 5 · Travel and camp

Open **Adventure-Frame.html** from the extracted offline kit. To follow along with the actual GM and player screens, open **Expedition-Guide.html** beside the app. The kit works offline. Use **Export current** in your usual version before trying the preview with an existing campaign. Keep the original backup.

## Find the travel tools

Choose **Travel** in the right panel, or along the bottom on a phone. For a shortcut, press **/** and search for **calendar**, **camping** or **align hex grid**. While hex travel is active, **place party** opens the pin controls directly. Search for **edit route** to jump to the stops on a route you’re recording. If recording is off, that search opens the pin controls and leaves the saved trail alone. The **Party** tab in the right panel always manages characters and creatures.

## At a glance

| At the GM table | What reaches the players |
| --- | --- |
| Right-click a segment with **Pan** or **Walls** and save its new type | The change to movement, light and sight. Secret doors still look like walls. |
| Click the number beside a name in the tracker | The saved score or seat if the character and initiative are visible. |
| **Player display → Overview → Announce** | The published text, font, size and position over the current view. |
| **Travel → Danger level** | A label on this scene and its map. Choose **Off** to remove it. |
| **Travel → Calendar** | The current date if sharing is enabled. Other months stay private. |
| **Travel → Hex travel** | Visible terrain, grid and current party position. The route and its length stay with the GM. |
| **Travel → Camping** | An optional campsite with visible campers, tasks, watches, roleplay and morning results, or just a map badge. GM notes and dice stay private. |

The shared screen can be a TV or online players’ browsers. Open **Player display → Open display** to use the TV. Move that window to an extended screen and double-click for full screen. Use the GM preview before revealing anything. **B** blacks out the view. The same key brings it back.

## Try Rainmoot Crossing

Choose the campaign name → **Import backup** and select **Rainmoot-Crossing.adventure.json**. In the hosted kit it is in **examples**. It opens as a separate Shadowdark campaign with physical miniatures enabled. Open the player display to compare both screens. Read **Scene notes** on your screen for the story. Keep the notes and the backup with the GM. The journal’s two clues are safe to share.

1. **The Flood Road.** A cart is stranded beside the river. Open **Travel → Hex travel**. The group has come 50 yards. Drag **Reveal** over the blue tiles on the east bank, then choose **Party pin** and tap the far end of the bridge. Check the TV for the marker and your own screen for the route. Choose **Done**. Open **Player display → Announce** and show the prepared warning. End it, close the overview and choose **Scenes → The Willow Ring**.
2. **The Willow Ring.** Choose **Travel → Resume camp**. A blue rune glows in the centre of the ring. Ansel has Firewood, Kit has Cook and the other two heroes each watch half the night. Resolve Ansel first. For a rehearsal, enter 18 as the physical d20 result on each task. Watch the light change as the fire catches. Turn on **Map badge**, run both watches, then choose **Review rest**. Check **Ration** for the heroes who eat and **Full rest** for those who recover. **Finish rest** changes 28 Rainmoot to 1 Apple Bloom. Choose **Done**, then **Scenes → The Bell Abbey**.
3. **The Bell Abbey.** The heroes start outside. Find the entrance in the middle of the south wall. Right-click it, turn off **Secret door** and **Locked door**, turn on **Open door**, then save. Watch the nave appear on the TV. Use **Undo map change** to try converting the same segment to a window. A window lets the party see into the abbey while the entrance stays blocked.

The practice map changes scale between scenes. Lift physical miniatures before changing scenes, and calibrate and lock the TV before placing them again. Import the practice file again to start over.

## Run the table

**Change a wall.** Open **Walls** to see every segment. Right-click the middle of the piece you want, or hold it on a touchscreen in Walls. Choose **Wall**, **Window** or **Door** and save. A window passes sight and light but stops movement. A secret door conceals the opening. A locked door needs unlocking before it opens. Changing the whole segment preserves both endpoints. Use the regular Door tool if you want to cut a shorter opening into a long wall. **Undo map change** restores the previous type.

**Update initiative.** Click the number next to a name and type a whole number. Press **Enter** or click away to save. **Escape** cancels. Choose **Sort by score** when you want descending scores. The active character keeps the turn. During a Shadowdark crawl the number represents a seat. Changing it moves that character in the clockwise sequence. For clockwise combat, keep the seats in order and choose the starting character in initiative options.

**Send a message.** Choose **Announce** in the player display overview. The sample stays private while you write. Pick Cinzel, Crimson Pro or Inter, a top, center or bottom position and a size from 2% to 14%. Try a single short sentence at 8%. Messages can be up to 320 characters and shrink to fit smaller screens. **Show announcement** publishes the text over a map, scene or handout. **Edit announcement** changes the draft while the earlier message stays up. Choose **Update announcement** to replace it or **End announcement** to clear it. Blackout temporarily hides the message. The campaign remembers the last text and style, and starts with announcements off.

## Set the date and danger

**Travel** on the right opens the current scene. Pick **Safe**, **Unsafe**, **Risky** or **Deadly**. **Scene settings** also offers this control. The scene label is informational. Keep using your own encounter rolls and frequency. Hiding a location name does not hide the danger or the date.

Choose **Calendar → Months** to name the calendar, rename months, change day counts, move months or add a one-day feast. **Date** lets you choose the day, month and year. Set **Show date to players** and choose **Save calendar**. Use **Advance one day** between scenes as needed. The campaign date uses game time, independently of the computer clock.

**Import & export** can load the supplied **Wayfarer.calendar.json** or a file you make. Opening a file only changes the editor. Review the date and visibility before saving. Export creates a calendar file without campaign notes, characters or scenes. The format uses one-based months and days, up to 48 months, 1–366 days per month, and years 1–999999. Every year follows the same pattern. Files are limited to 128 KiB.

```json
{
  "version": 1,
  "name": "The River Year",
  "year": 12,
  "month": 1,
  "day": 28,
  "visible": true,
  "months": [
    { "name": "High Water", "days": 28 },
    { "name": "First Crossing", "days": 1 },
    { "name": "Dry Season", "days": 35 }
  ]
}
```

A plain array of month objects also works. For a spreadsheet, use two columns in a CSV file. Importing just months starts at day 1 of year 1 with sharing enabled in the draft.

```csv
month,days
High Water,28
First Crossing,1
Dry Season,35
```

## Travel by hex

Start with your map in **Battle map → Map → Map settings → Upload map**. A scene’s art and map can be different. For a clean backdrop, choose **Scenes → Add scene**, name it and keep **Blank** for gray or choose **Dark** for black. No picture is required. Pick the overland map in the **Map** tab.

### Match a printed grid

1. Open **Travel → Hex travel → Align to map**. On an active map, use **Align** in the hex toolbar. The preview stays on the GM screen.
2. With **Pick centers** selected, click the centers of two adjacent printed hexes. You can also drag from one to the next. The overlay finds the spacing and orientation. Drag **A** or **B** to refine a measurement.
3. Check the far edge with the wheel or **+** and **Pan**. If the lines drift, measure a longer straight row. Count the gaps between centers. For six centers, enter **5** under **Steps between centers**, then pick the first and last. You can pan between clicks, then return to **Pick centers** to place B.
4. Use **Drag grid** to slide the whole overlay. Arrow buttons shift it by one stored map pixel. Focus the preview and press **Shift + an arrow key** for 0.1 pixel. Change the line color or opacity to compare. For a rotated scan, enable **Match printed tilt**. Under **Fine adjustments**, set the spacing, height, angle or center in the stored image. Large uploads are scaled down to 3,000 pixels on the longest side. Check the displayed map dimensions before entering exact measurements. A stretched image may need a height other than 100%.
5. Select **Use alignment**. Set the travel distance, initially 6 mi per step. Turn off **Show hex grid** to use only the printed lines. Choose **Start hex travel** or **Apply hex settings** to commit. **Cancel** in the preview discards adjustments. **Cancel** in setup leaves the live map unchanged.

**Practice in the offline kit.** Upload **Greywater-Vale.png** as a map. Small dots mark the centers. Pick two neighbors or use the example in **Expedition-Guide.html → Align**. This print has point-up hexes with 76 pixels between adjacent centers. Its cropped edges leave a fractional number of spacings across.

**No printed lines?** Skip the preview. Pick **Point up** or **Flat top** and change **Hex spacing across**. A larger number makes the hexes smaller. A hex is always one step, whatever its size on screen.

### Control what players see

New hex maps start dark. The GM sees the covered terrain. **Cycle** is selected each time you open the tool. Left-click one dark hex to dim it, click again to make it opaque and a third time to reveal it. The next click returns to dim. A drag cycles each crossed hex once. Choose a brush to paint a specific state directly.

| Brush | What reaches the players |
| --- | --- |
| **Dim** | Terrain remains visible. Adjust the tint under **Setup → Offsets and dimming**. Keep secrets under Hide or Opaque. |
| **Opaque** | A solid blue-gray tile with a visible outline. Terrain and pieces beneath it stay hidden. |
| **Reveal** | Removes the hex cover. Lighting, walls and other fog still apply. |
| **Hide** | Black cover conceals the terrain, pin, pieces and lights in this hex. |

Changing a map while players are connected covers it in square fog. When starting the dark grid, leave **Replace full square fog with dark hexes** on to switch covers in one step. Hand-painted partial square fog stays in place. Manage it separately under **View → Fog of war**.

**Done** ends editing. Reopening the map keeps the explored hexes. **Undo map change** reverses a stroke. **Setup → Use squares** keeps the hex cover. To clear that cover, choose **Setup → Map cover → Revealed** and apply before switching back.

### Place a pin or record a route

- **Pin only** is the default. Choose **Party pin** and click a hex. The next click moves the same pin. **Remove pin** lifts it. Players see the current pin only when the location is visible.
- **Record route** starts a private trail from the current pin. Click each destination to add a numbered stop. The GM sees the shortest hex distance between stops and the total in the chosen unit. Add intermediate stops to count a detour. **Ruler** measures without moving anyone.
- **Edit route** opens a list of stops. Choose **Move** or **Insert after**, then click the target hex. You can also drag a numbered stop directly. The preview stays private until you release it. Escape cancels a pending edit. Use the bin to remove one stop or **Back** to remove the last one. The pin follows the last stop.
- Switch recording off to hide and save the trail. Move the pin freely. Switching recording back on connects the current location to the saved route. **Edit route → Clear route** keeps the pin and turns recording off. Existing multi-stop routes from the first preview stay enabled.

The pin is independent of character tokens and the miniature tracking marker. Moving it grants no sight and leaves the calendar unchanged. Online players cannot move their tokens onto hidden or opaque hexes.

### Realign an explored map

Lift miniatures and unlock the table before changing grid alignment. The new grid starts dark if it would displace painted cover. To carry that work over, choose **Map cover → Move painted cover to nearest hexes**. The pin and route stops snap to the new centers. Check borders and secrets with the player screen blacked out before revealing it. **Undo map change** restores the old alignment and cover.

Snapping and Ruler use hexes during travel. Token sizes, light ranges, walls, square fog and TV calibration retain the original map units. To match the calibrated spacing, use the same number of hex spacings as map columns.

## Make camp

Choose **Travel → Camping**. Heroes are selected initially. Include or remove allies and heroes before starting. For systems other than Shadowdark, choose 1–8 watches of 1–8 hours each. Enter written tasks and select who is on duty for each watch. You can assign multiple people or leave a watch empty.

**Start camp** saves the rest with the campaign. Choose **Forest**, **Jungle**, **Dungeon** or **Road**. **Show campsite on start** shares the illustration on the TV and in online rooms. For a private setup, leave it off, then use **Preview** and **Show campsite**. Change the environment at any time. Older games and reopened campaigns wait for you to show the full scene again.

### Run the player scene

1. **Assign tasks and watches.** The two lists show the visible campers and highlight the current guard. Shadowdark uses the task names and the selected half of Keep Watch. Other systems let you select numbered watches beside each camper. Write player-safe tasks and click **Publish actions**. Later edits stay private until **Update actions**. **Hide actions** removes the shared text. Keep GM secrets in watch notes.
2. **Light the fire.** Shadowdark follows the rules below. Other systems use a visual **Campfire** switch. Battery mode and reduced motion leave the fire steady. Dawn puts it out.
3. **Roleplaying scenes** opens each watch with a question. Choose **Another prompt**, or **End scene** to leave the watch schedule on screen. The prompts are optional and never change checks or supplies.
4. **Check for events** displays “Rolling events and encounters..” before you roll. Use physical dice or **Roll encounter d6**. The dice and GM notes stay private. If nothing happens, choose **Finish rolling**.
5. **Show encounter** displays “Encounter!” or the text you type in **Encounter message**. You decide when to show it, even if you skipped the roll. Edit the text privately and choose **Update message** to replace it. **End encounter** returns to the same watch. Mark **Sleep interrupted** separately if needed.
6. **Review rest** lets you settle meals and recovery. With the campsite live, **Finish rest** shows the morning date if shared, watch interruptions, full rests and meals. Choose **Done** to return to the table. Reopen Camping and choose **Show morning summary** to bring the recap back without applying the rest twice.

**Playing with miniatures?** Use **Show encounter** while the campsite is hidden to show just the message over your map. **Hide campsite** clears the cue and returns to the map without ending camp. **Map badge** shows the phase and time. Use **Travel → Resume camp** to return.

Blackout and handouts take priority over the campsite. The map keeps its locked scale. Keep the campaign backup with the GM because it contains the full private report.

### Shadowdark tasks

To practice, click the campaign name and choose **Play The Dawn Thief**. In a Shadowdark campaign the rest runs for eight in-game hours. Enter the party’s shared torches, rations and ammunition. Camp totals carry over to the next camp. They are separate from the free-text equipment lists on character sheets. Adjust them when people buy, spend or transfer supplies outside camp.

Make a fire with three torches or resolve **Firewood** before fire-dependent tasks. An attended fire gives near light during camp. Turn **PC nearby** off if the camp is unattended. To add actual map light, use **Supplies & map light → Campfire on map** and choose the center, an available token or a placed party marker. The chosen point stays fixed on that scene. In Darkness, near is 30 ft, 9 m or six map units of spacing when using another unit. Normal vision, walls and cover apply. No permanent lamp is created. The fire ends at dawn. The real-time torch timers remain separate.

Each PC can choose one task or skip the check with **Rest**. More than one PC can do the same task. Resolve checks in any order. Pick the relevant ability and set the DC, initially 12. Choose **Roll check** or **Enter physical dice**. The choice carries over between campers. Enter raw faces so the app can add the modifier. A starred task without an attended fire uses the lower of two d20s. Supply any required d4 rolls when a task succeeds. **Undo latest check** lets you correct the most recent result before watches if its torch has not already been consumed.

| Task | Ability | On success |
| --- | --- | --- |
| Bed Down ★ | WIS or CON | The camper can benefit from an interrupted rest without a check. |
| Cook ★ | INT or WIS | Each camper who eats a ration gets 2 temporary HP for one day. Repeated successes do not stack. |
| Craft ★ | DEX | Add 2d4 ammunition or one torch to the shared totals, or record a repair to a named mundane item. |
| Entertain ★ | CHA | Give another camper a luck token. The app marks luck when watches start. |
| Firewood | STR or CON | Start one free campfire. If the party already lit it with torches, restore those three torches. |
| Hunt | STR or DEX | Add 1d4 rations. A PC who pushed during today’s journey cannot hunt. |
| Keep Watch ★ | WIS | Choose a half of the night. The watcher cannot be surprised during that half. A failed check leaves ordinary surprise rules in place. |
| Predict | INT or WIS | After hearing the next day’s weather, the camper may require a reroll. Use the report to mark it spent. |

### Watches and dawn

**Begin watches** locks the tasks. In Shadowdark the first watch covers hours 0–4 and the second covers 4–8. Use your normal resting and encounter procedures. An optional d6 records a roll without deciding the outcome. Add private notes and mark interrupted sleep. Use **Previous watch** to review an earlier entry.

Choose **Review rest**. Resolve any necessary checks at the table. Mark **Ration** for each Shadowdark camper who eats and **Full rest** for each character who earned restored HP, spells and spell slots. Other character effects and equipment text remain under GM control. Check the day change before choosing **Finish rest**. A camp can be completed only once.

Damage uses the meal’s temporary HP first. Healing does not refill them. Any remainder expires at the next calendar day or the next completed night. The report stays available until another camp starts. If Predict succeeded, reroll the weather at the table after seeing it and choose **Use weather reroll** in the report. Export a campaign backup before replacing a report you want to keep.
