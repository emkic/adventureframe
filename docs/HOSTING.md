# Hosting a table

Adventure Frame runs in a modern browser. The downloadable standalone HTML contains the art, fonts, maps, score and interface for in-person play. The host package adds a small Node.js service that serves the same tabletop and relays live rooms. Guests only need their browser. Neither edition requires a cloud account.

## Start the host

Extract the **entire** prebuilt ZIP on one computer. Install [Node.js](https://nodejs.org/) 20 or newer on that computer. The host has no runtime npm packages. On Windows double-click **Start.cmd**. On macOS or Linux run `sh start.sh` from the extracted folder. You can also use the same command everywhere.

```sh
node server/index.mjs
```

Open the printed address, usually [http://localhost:3000/](http://localhost:3000/). The default host listens on all IPv4 interfaces for local group play. Keep the terminal open. Stop it with Ctrl+C after ending the room.

| Need | Command or action |
| --- | --- |
| Only the GM computer, without LAN access | `node server/index.mjs --host 127.0.0.1` |
| An unused port | `node server/index.mjs --port 3100` |
| A managed environment | Set `HOST` and `PORT`. Command-line arguments take precedence. |
| Health check | Open `/api/status`. It should report Adventure Frame. |
| Moving from the single HTML | Export the campaign in that file, then import the backup into the hosted page. |

If you have the **source** ZIP, run `npm ci` once and `npm start` from the project folder. This builds the browser assets before starting the host. Only development needs those packages.

## Players on the same Wi-Fi

1. Use a trusted private network. Open **Online room → Host online room** as GM.
2. Under **Invite address**, choose the LAN entry matching your computer’s Wi-Fi or Ethernet address. A localhost invitation works only on that computer. The QR code and link update together.
3. Players open the invitation, enter distinct display names and select **Join table**. In **Players**, assign each character. Unassigned guests can watch, chat, roll and ping.
4. Turn on **Lock new joins** after everyone is seated. The GM can remove a seat and reopen invitations. Use **End room** when finished.

On the battle map, **Space** on the GM keyboard pauses or resumes token movement across the table. The host and GM both reject stale moves, including a drag sent before a pause. When updating Adventure Frame, upgrade the host and reload the browser tabs together before starting a new room.

The GM can **Shift-click** to center the player maps or **Shift-drag** to pan them. Online guests receive the final point on release. The GM’s own map stays still. Guests keep their zoom and can pan or fit their own maps. Player Shift-click still sends a ping. Use **More → Ping the map** to ping as GM.

Wi-Fi isolation on a guest network can prevent devices from seeing one another. A host firewall may ask whether to accept incoming connections. Choose a trusted private network. If no LAN address appears, make sure the server is listening on a LAN interface. A nearby device can also open the printed LAN address and enter the room code under **Online room**.

## Remote players on the Internet

Use one always-on instance at a shared HTTPS address, with the app at the site root. A static file host can serve the interface, but live rooms also require the included Node API.

One option on a host you control is a TLS reverse proxy. Bind the Node service to the loopback interface.

```sh
node server/index.mjs --host 127.0.0.1 --port 3000
```

Point the domain you control at your host, configure the proxy and use the public HTTPS address in the GM browser. A minimal example for [Caddy](https://caddyserver.com/docs/quick-starts/reverse-proxy) follows. Replace the placeholder name, and keep the Node port private.

```caddy
table.example.com {
    encode zstd gzip
    reverse_proxy 127.0.0.1:3000
}
```

- Forward the original Host header. Route the page and `/api/` to the same service. For cross-origin protection, requests with a mismatched Origin and Host are rejected.
- Allow JSON POST bodies up to 39 MiB and request timeouts of at least 45 seconds. The live feed uses long polling. Each quiet request can wait about 12.5 seconds.
- Bypass any proxy cache for `/api/`. Keep one process for a game. All room state is in memory. A restart, scale-to-zero or round-robin across processes can interrupt rooms.
- Restrict access to your group using trusted network access or an authenticated proxy if you expose a persistent service. Anyone who can reach the server can create a room. Invitations are bearer links. Keep the link and room code private.
- First try a second browser or device with a separate player profile. Check a public roll, a token move and a blackout before the session.

## Data and recovery

Campaigns, audio and private GM notes live in the GM’s browser storage. An exported campaign backup includes private notes, local history, originals and rules, so only send players the invitation.

The relay temporarily receives player-facing views, visible media, assigned sheets, player actions, room messages and a private set of blocking segments for movement. Individual sight uses a separate masked map per assigned seat. A guest receives only the media in their own view. The GM’s full campaign and private GM notes stay out of that feed. A whisper is visible to its two participants and is processed on the server. This is a trusted-host design. Use HTTPS for remote connections. Pings and room codes are not identity verification.

- Up to **24 guests** can join one GM. The service caps concurrent rooms at 60, with shared memory and per-room payload limits. Capacity depends on the host and media.
- Detailed maps with many separate views take more time and bandwidth than a shared map. The relay limits the current room to 36 MiB of serialized state and media. If the room exceeds this, reduce imported media sizes or switch off **Individual sight online**. See [lighting and fog](LIGHTING.md).
- A seat looks away after about 65 seconds without contact. The service expires abandoned rooms and seats after about 10 minutes of inactivity, checked every 15 seconds. It retains the latest 200 room events in memory. A reload in the same tab can recover the seat from session storage.
- The GM tab applies changes to the campaign. Keep it open and awake. End the room before restarting the server. If it restarts, the GM can reopen the saved campaign and create a fresh invitation.
- Guest listening is optional. The relay only sends uploaded audio bytes to listeners. Bundled music is part of each client’s offline cache. A remote browser can block autoplay. Press **Listen** after a track has started if sound is silent. Music follows the GM’s position with small network-dependent timing differences.
- Use a current desktop browser for the GM view. The optional automatic second-screen placement button needs browser support, permission and a secure context. Manual window placement works independently.
- A service worker caches the client and bundled media on HTTPS or localhost. Wait until **Settings → Storage** reports offline files available before disconnecting. Offline mode supports the in-person tools. Live rooms need a connection to the server.
- To move to a new browser, device, port, domain or file location, first export from the old location. Import the backup as a copy in the new location. If the browser reports that saving is unavailable, export before refreshing.
