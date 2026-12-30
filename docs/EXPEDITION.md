# Adventure Frame 1.5 preview · Travel and camp

Open **Adventure-Frame.html** from the extracted offline kit. To follow along with the actual GM and player screens, open **Expedition-Guide.html** beside the app. The kit works offline. Use **Export current** in your usual version before trying the preview with an existing campaign. Keep the original backup.

## At a glance

| At the GM table | What reaches the players |
| --- | --- |
| Right-click a segment with **Pan** or **Walls** and save its new type | The change to movement, light and sight. Secret doors still look like walls. |
| Click the number beside a name in the tracker | The saved score or seat if the character and initiative are visible. |
| **Player display → Overview → Announce** | The published text, font, size and position over the current view. |
| **Travel → Danger level** | A label on this scene and its map. Choose **Off** to remove it. |
| **Travel → Calendar** | The current date if sharing is enabled. Other months stay private. |
| **Travel → Hex travel** | Visible terrain, grid and current party position. The route and its length stay with the GM. |
| **Travel → Camping** | Optional watch progress, any light placed on the map and the effects of changes to visible characters. Notes and checks stay private. |

The shared screen can be a TV or online players’ browsers. Open **Player display → Open display** to use the TV. Move that window to an extended screen and double-click for full screen. Use the GM preview before revealing anything. **B** blacks out the view. The same key brings it back.

## Try Rainmoot Crossing

Choose the campaign name → **Import backup** and select **Rainmoot-Crossing.adventure.json**. In the hosted kit it is in **examples**. It opens as a separate Shadowdark campaign with physical miniatures enabled. Open the player display to compare both screens. Read **Scene notes** on your screen for the story. Keep the notes and the backup with the GM. The journal’s two clues are safe to share.

1. **The Flood Road.** A cart is stranded beside the river. Open **Travel → Hex travel**. The group has come 50 yards. Drag **Reveal** over the blue tiles on the east bank, then choose **Party** and tap the far end of the bridge. Check the TV for the marker and your own screen for the route. Choose **Done**. Open **Player display → Announce** and show the prepared warning. End it, close the overview and choose **Scenes → The Willow Ring**.
2. **The Willow Ring.** Choose **Travel → Resume camp**. A blue rune glows in the centre of the ring. Ansel has Firewood, Kit has Cook and the other two heroes each watch half the night. Resolve Ansel first. For a rehearsal, enter 18 as the physical d20 result on each task. Watch the light change as the fire catches. Turn on **Share progress**, run both watches, then choose **Review rest**. Check **Ration** for the heroes who eat and **Full rest** for those who recover. **Finish rest** changes 28 Rainmoot to 1 Apple Bloom. Choose **Done** twice, then **Scenes → The Bell Abbey**.
3. **The Bell Abbey.** The heroes start outside. Find the entrance in the middle of the south wall. Right-click it, turn off **Secret door** and **Locked door**, turn on **Open door**, then save. Watch the nave appear on the TV. Use **Undo map change** to try converting the same segment to a window. A window lets the party see into the abbey while the entrance stays blocked.

The practice map changes scale between scenes. Lift physical miniatures before changing scenes, and calibrate and lock the TV before placing them again. Import the practice file again to start over.

## Run the table

**Change a wall.** Open **Walls** to see every segment. Right-click the middle of the piece you want, or hold it on a touchscreen in Walls. Choose **Wall**, **Window** or **Door** and save. A window passes sight and light but stops movement. A secret door conceals the opening. A locked door needs unlocking before it opens. Changing the whole segment preserves both endpoints. Use the regular Door tool if you want to cut a shorter opening into a long wall. **Undo map change** restores the previous type.

**Update initiative.** Click the number next to a name and type a whole number. Press **Enter** or click away to save. **Escape** cancels. Choose **Sort** when you want descending scores. The active character keeps the turn. During a Shadowdark crawl the number represents a seat. Changing it moves that character in the clockwise sequence. For clockwise combat, keep the seats in order and choose the starting character in initiative options.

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

1. Select a scene with your overland map. Open **Travel → Hex travel** or **Map → Hex travel**. If you use the classic toolbar, look under **More**.
2. Choose **Point up** or **Flat top**. **Hex spacing across** sets how many center-to-center spacings fit the map width. Use **Align an existing hex map** for fractional offsets. Hide the lines on art that already has a grid.
3. Set the distance and unit. The default is 6 mi per step. **Hide all hexes** starts with unexplored ground. **Start hex travel** opens the map.
4. Select **Party**. Click the start and successive stops. A direct trip uses the shortest hex distance between the chosen stops. Add intermediate stops to count a detour. The GM sees the dotted trail and total distance. **Ruler** measures without moving the party. **Setup → Clear party route** starts over.
5. Drag a cover tool across one or more hexes. **Undo map change** reverses a stroke. **Done** ends editing while keeping the hex map active.

| Brush | Result |
| --- | --- |
| **Hide** | Black cover conceals the terrain, marker, tokens and lights in the hex. |
| **Opaque** | A solid blue-gray tile hides the same information and shows the tile boundary. |
| **Dim** | A translucent tint leaves content visible. Set opacity in Setup from 5% to 95%. Use Hide or Opaque for secrets. |
| **Reveal** | Removes the hex cover. Other fog, walls and lighting still apply. |

The travel pin is independent of character tokens and the miniature tracking marker. It records the route without moving characters, granting sight or advancing the calendar. Online players cannot move their tokens onto hidden or opaque hexes. Revealed information cannot be recalled from someone who has seen it.

**Keep the TV scale.** Movement snapping and Ruler use hexes while hex travel is active. Token sizes, light ranges, walls, square fog and TV calibration retain their original map units. To match the calibrated spacing, use the same number of hex spacings as map columns. Lift minis before changing grid alignment. **Use squares** leaves existing hex cover in place. To clear it, return to Hex travel, open **Setup**, select **Clear all hex cover** and apply. If you realign a covered grid, the new grid starts hidden and the old route clears.

## Make camp

Choose **Travel → Camping**. Heroes are selected initially. Include or remove allies and heroes before starting. For systems other than Shadowdark, choose 1–8 watches of 1–8 hours each. Enter written tasks and select who is on duty for each watch. You can assign multiple people or leave a watch empty.

**Start camp** saves an active camp with the campaign. Close the panel to play a surprise encounter and return through **Travel → Resume camp**. **Show camp progress to players** is optional. Only the phase or watch and time appear in the banner. The GM’s notes, checks and assignments remain private. A campaign backup contains the whole camp, so keep the backup with the GM.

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
