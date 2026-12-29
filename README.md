# Adventure Frame downloads

**1.4.0 · The Digital Table** lets you run a session with physical miniatures on a horizontal TV. Use the offline edition for an in-person table. Choose the host if players also need to join from their own browsers.

| Download | How to start |
| --- | --- |
| **[Play offline · ZIP](https://github.com/emkic/adventureframe/raw/refs/heads/downloads/v1.4.0/Adventure-Frame-Offline.zip)** | Extract the ZIP and open **Adventure-Frame.html**. Allow pop-ups for the second screen. Open **Workshop-Guide.html** to try the new tools, **Handouts-Guide.html** for sharing clues or **Adventure-Frame-Guide.html** for the full walkthrough. |
| **[Host a multiplayer room · ZIP](https://github.com/emkic/adventureframe/raw/refs/heads/downloads/v1.4.0/Adventure-Frame.zip)** | Install Node.js 20 or newer, extract the ZIP and run `node server/index.mjs`. Players follow an invitation link. Read the [hosting guide](https://github.com/emkic/adventureframe/blob/v1.4.0/docs/HOSTING.md) before playing over the internet. |
| **[Build from source · ZIP](https://github.com/emkic/adventureframe/raw/refs/heads/downloads/v1.4.0/Adventure-Frame-Source.zip)** | Extract the project, run `npm ci`, then `npm start` for the host or `npm run portable` for the standalone app. |

[Release notes](https://github.com/emkic/adventureframe/releases/tag/v1.4.0) · [SHA-256 checksums](v1.4.0/SHA256SUMS.txt) · [All files and screenshots](v1.4.0) · [Quick guide](v1.4.0/Adventure-Frame-Guide.md) · [TV setup](v1.4.0/Adventure-Frame-TV.md)

**Upgrading?** Choose the campaign name and **Export current** before switching versions. Keep the backup with the GM. If your campaign is missing at the new location, use **Import backup**.

## Try a session

With your desktop extended to the TV, choose **Player display → Overview → Open display**. Move the second window to the TV and double-click it for full screen. In **TV setup**, enable physical miniatures, calibrate the grid with a ruler and select **Lock table** before placing the figures.

| GM map | Player display |
| --- | --- |
| ![The GM tracks the party at the bridge](v1.4.0/Miniatures.jpg) | ![The TV leaves space for physical miniatures and puts cards at the edges](v1.4.0/Tabletop-TV.jpg) |

Both example campaigns are in the offline ZIP. To import either example, click the campaign name and select **Import backup**. These files contain private GM notes.

- **[The Lantern Key](https://github.com/emkic/adventureframe/raw/refs/heads/downloads/v1.4.0/The-Lantern-Key.adventure.json)** is a short practice encounter. Compare two characters’ sight, show both clues together and open the secret door.
- **[The Dawn Thief](https://github.com/emkic/adventureframe/raw/refs/heads/downloads/v1.4.0/The-Dawn-Thief.adventure.json)** is an English Shadowdark adventure with three maps and shareable clues.

[Project and controls](https://github.com/emkic/adventureframe/tree/main#readme) · [Previous downloads for 1.3.0](v1.3.0) · [Previous downloads for 1.2.0](v1.2.0)

To clone the source without the downloads branch, run `git clone --single-branch --branch main https://github.com/emkic/adventureframe.git`.
