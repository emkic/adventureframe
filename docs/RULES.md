# Rule systems

Open **Systems** and choose **Install & activate** for a built-in aid. Rule selection belongs to the current campaign. Use **Activate** on an installed aid to switch back. You can uninstall an inactive aid. Character names, HP, stats, spells, inventory, notes and actions stay in the campaign, so review shared values if you change games.

## System Neutral

This is the default. Use **Party** to open a sheet. Set HP, defense, level and an initiative bonus in **Overview**. Give a character attacks or other dice macros in **Actions**. Put equipment and GM-only material on separate lines in **Gear & notes**. Use the campaign dice tray’s **Shortcuts** for rolls that apply to everyone. You can also enter physical dice results in the initiative list.

## D&D 5e

The aid uses 2014-style SRD conventions. Set the character’s level, ability scores and equipment using your character options. In **Abilities**, select a circle to mark proficiency in a skill or saving throw. Click its bonus to roll. The sheet calculates ability modifiers, proficiency and initiative. Choose **Normal**, **Advantage** or **Disadvantage** before a d20 check.

For a torch, select a map token and open **Light & vision → 5e torch**. The default is 20 ft bright and 40 ft total. You can enable a countdown or give the observer darkvision. See [the lighting guide](LIGHTING.md).

In **Magic**, select the casting ability, enter slot totals by level and maintain your prepared spell list. Spend a slot separately from rolling a spell attack, since some spells call for another creature to make a save. The sheet displays spell attack and save DC. **Restore on rest** resets the spell resources. The GM can also mark a full rest during Camping to restore HP, spells and slots. Resolve other benefits at the table.

Track inspiration and death saves in **Overview**. A natural 1 counts as two failures, a natural 20 restores one HP, and healing clears death save marks. Assigned players can make checks, spend inspiration and slots, and roll a death save at zero HP. The GM can correct or restore resources.

## Shadowdark

Activating Shadowdark starts **Crawling**. Open **Initiative options** to put the explorers in clockwise seating order. Pick the first explorer. Each pass counts one cycle. The TV and the online view show seat order during the crawl.

Choose **Start combat** and check the participants. The current crawl is saved. **Roll & start** rolls for the party and makes a single enemy roll using the best enemy bonus. The highest result starts combat round one. Play then proceeds clockwise, with the enemies grouped at the GM’s place. Adjust ties or special cases manually. For physical rolls, use **Start in listed order** and enter scores directly in the initiative pane. Choose **Sort** only for descending score order. Leave the list in seating order to play clockwise.

**End combat** restores the saved crawl, including its order, cycle and active seat. Health, conditions and expended resources carry over. Ending combat in other systems stops turns and retains the roster. **Turns → Initiative options → Hide combat pane** and **Show combat pane** affect only the GM’s workspace. Use **Player display → Visibility** to control what the players see.

- Open **Systems → Shadowdark → Torch timer** or click the flame on the table. The default is 60 real minutes. Pause, resume, reset or change the duration. The timer continues across reloads and uses the device clock.
- For actual light on a battle map, select a token and choose **Light & vision → Shadowdark torch**. Its own optional countdown starts at one hour. At zero the light goes out. The shared table timer is independent. [Configure sight and torches](LIGHTING.md).
- Mark luck in **Overview**. Record XP and ability scores in **Abilities**. **Gear & notes** counts nonempty lines against base gear slots. Track additional allowances manually.
- Use **Magic** to choose INT or WIS and add spell names and tiers. Checks use a DC of 10 + tier. Failure marks the spell lost. Restore it individually or with **Restore on rest**. Resolve mishaps and special effects using your rules.
- An assigned player can spend luck, make checks and cast spells. The GM awards resources, edits character details and can hide the shared party clock or individual token countdowns from the player view independently.

### Camping

Open **Travel → Camping** to start a rest. Shadowdark uses the eight tasks, a campfire and two four-hour watches. Choose the DC per task and enter physical dice or roll on screen. Encounter outcomes and successful rests stay under GM control. [Travel and camp](EXPEDITION.md) explains each effect, the separate supply totals and which changes reach character sheets.

A scene’s **Danger level** shares Safe, Unsafe, Risky or Deadly with the group. Choose **Off** to hide it. Run your own encounter procedure for that level.

## Install your own system

1. Open **Systems → Example JSON** or copy [Wayfarer 2d6](../examples/wayfarer-system.json).
2. Edit the plain-text JSON file. Give it a unique name.
3. Choose **Install from file**. The app checks the definition, activates it and adds the matching controls to character sheets.
4. Open a character’s **Abilities** and enter its values. The new rules travel with campaign backups.

| Field | Accepted values |
| --- | --- |
| `name` | Required, 1–45 characters. Names are unique in a campaign. |
| `description` | Optional, up to 360 characters. |
| `attributes` | Required array with up to 12 unique names of 1–14 ASCII letters, digits, spaces, underscores or hyphens. |
| `modifier` | `direct` adds the entered number. `score` adds the floor of (score − 10) / 2. |
| `dice` | Required expression up to 40 characters, such as `2d6`, `d20` or `3d6`. |
| `initiative` | An attribute name, or an empty string for the sheet’s extra bonus alone. |
| `conditions` | Optional array of up to 40 labels, each up to 72 characters. |
| `guide` | Optional reference text up to 5,000 characters. |

The importer accepts data-only Adventure Frame JSON under 64,000 bytes. It cannot run scripts, install modules from other tabletop applications, automate a new rules engine or import a commercial rulebook. Use custom actions and manual adjudication for other mechanics.

### Dice notation

`d20+3` rolls one twenty-sided die and adds three. `2d20kh1` keeps the higher d20. `2d20kl1` keeps the lower. `4d6kh3` keeps the best three of four d6s. `d8+d4-2` combines terms. `d%` rolls a percentile die. Signed whole numbers and addition or subtraction are supported. The tray accepts up to 90 characters, 100 dice and 2–10,000 sides per die. In chat, use `/r 2d6+1` and check the audience before sending.

## Sources and attribution

Adventure Frame is an independent play aid. Bring your own rulebooks, character options and adventures. It is unaffiliated with Wizards of the Coast and The Arcane Library. Shadowdark RPG is a trademark of The Arcane Library, LLC.

This work includes material taken from the System Reference Document 5.1 (“SRD 5.1”) by Wizards of the Coast LLC and available at [D&D’s Systems Reference Document page](https://dnd.wizards.com/resources/systems-reference-document). The SRD 5.1 is licensed under the [Creative Commons Attribution 4.0 International License](https://creativecommons.org/licenses/by/4.0/). Rules are summarized and implemented as interactive aids.
