# Tiny Heist

A 1–8 player, top-down cooperative heist game. Six specialists, six puzzle-driven jobs, and a compact, single-screen interface.

TypeScript + Phaser 3 in the browser; an authoritative Cloudflare Worker / Durable Object per invite-link room. All art is drawn in code. No accounts, matchmaking, progression, or external game assets.

## Run locally

Requires Node.js 22.18+ and npm.

```sh
npm ci
npm run build
npm run dev:server
```

In another terminal:

```sh
npm run dev
```

Open **http://localhost:5173**. Choose a job, then **Create crew** or **Play solo**. Enter your name, pick a specialist, share the invite URL, and let the host begin when everyone has joined. Duplicate specialists are allowed. Clockwork requires at least two players; all other jobs support solo play. For local multiplayer, open the invite link in another browser tab or window. Both servers are required; Vite proxies `/api` and WebSockets to Wrangler on port 8787.

To play across devices on the same trusted Wi-Fi, open `http://YOUR-LAN-IP:5173` on each device. Share that address, not `localhost`. Both development servers bind to all interfaces; do not expose them directly to the public internet. Clipboard access may be unavailable over LAN HTTP; the invite URL is also shown in a selectable field.

The production build is also served directly by Wrangler at **http://localhost:8787**. Rebuild after client changes if testing that URL.

## The job

- **Move:** WASD / arrow keys. **Sprint:** Shift (guards see runners farther away). **Special ability:** Q, or the ability button. **Rear knockout:** Space, or its on-screen button.
- **Hold E:** steal loot, collect keys / code scraps, loop cameras, or insert a recovered key. **Tap E:** instantly use stairs or open a nearby code keypad. Release before using stairs again; the brief stair debounce is 0.1s. Touch movement and interaction controls are included.
- Recover the required **total loot and secured vault loot**, then get **every surviving thief** to the van on F1. Caught teammates do not block escape.
- **Keys and clue contents are private to the finder.** Call out your scraps to teammates; another thief can type the communicated code without carrying the notes. Codes and color orders are randomized each round, held only by the server, and excluded from other players' snapshots. Key locks require holding E at the door for 1.2s (Rook: 0.7s); code locks require **typing four digits** or using the keypad buttons. Dual locks require key insertion first.
- **Drop keys:** press G to drop your first carried key, or use a specific pocket's Drop button. Another player holds E to pick it up. Keys automatically fall on capture or disconnect; inserted keys are consumed. Tagged thieves keep their notes and can still call out clues. On disconnect, their notes return to their original positions so a remaining thief can retrieve them.
- Keypads, color locks, and circuit grids open as **small non-modal panels beside the physical control**. They never cover the whole game or pause security. Escape or clicking outside closes a panel; moving away also closes it. Closed vault doors block movement and vision.
- Knockouts require an awake guard on your floor, clear line of sight, **23–42 map units of distance**, and an approach within 60° of directly behind them. They work during hunts too, but not against a guard facing you or already within tagging range. A knocked-out guard lies down and cannot move, see, or tag for **five seconds**, then resumes duty. You cannot extend a knockout while the guard is down.
- Terminals loop cameras on **all floors** for 12 seconds and share a 20-second cooldown. They do not stop guards.
- Suspicion fades out of sight. Fill the ring and **all guards turn off their lights and hunt the crew**, navigating walls, vault doors, and stairs. The shortest of the job timer and hunt timer is your remaining escape window.
- **One tag eliminates a thief for the rest of the job. There are no revives.** Capture produces a short red/blue light effect; hunts also alternate red/blue edge lighting. Reduced-motion mode uses static lighting instead. Tagged thieves spectate with the floor tabs; living thieves' view follows their actual floor. Everyone tagged, or time expiring, loses the job.
- The host selects jobs, starts, retries, and advances to the next job after a win. Invite friends **before** starting. Leaving transfers host status automatically. Any job can be selected in the briefing; no unlock grind.

### Your specialists

Any number of duplicate specialists is allowed, up to eight thieves total. No puzzle requires a particular specialist. Names are chosen in the lobby and preserved between jobs.

| Specialist | Q ability | Recharge | Edge |
|---|---|---|---|
| Wisp · infiltrator | 5-second cloak: cameras cannot spot you and hunters pursue other visible thieves or your last known location. Contact still tags. | 22s | Stealth and risky approaches |
| Circuit · hacker | 8-second remote blackout across every floor | 24s | Uses terminals in 0.8s instead of 1.6s |
| Rook · muscle | A 6-second shield blocks one tag and stuns nearby guards for 2s | 25s | Inserts vault keys in 0.7s instead of 1.2s |
| Zip · courier | 3-second speed burst | 18s | Bags loot in 0.65s instead of 1s; faster walking |
| Pulse · disruptor | Stuns visible guards within 140 units for 3s; cannot shorten existing knockouts | 26s | Opens a path for teammates; walls and floors block the pulse |
| Echo · misdirection | Leaves a hologram for 7s that diverts nearby visible guards, including hunters | 25s | Draws guards away without making anyone immune to tags |

### The Midnight Circuit

| Job | Floors / guards | Vault | Escape requirement | Quiet / hunt window |
|---|---|---|---|---|
| Nightjar Museum | 1 / 5 | Key in the distant annex | 3 pieces, including 1 secured | 5:30 / 85s |
| Meridian Private Bank | 2 / 9 | Private code scraps upstairs; vault on F1 | 4 pieces, including 1 secured | 6:30 / 80s |
| Aster House | 3 / 13 | Key and private code scraps across three floors; vault on F1 | 5 pieces, including 2 secured | 8:00 / 80s |
| Prism Lab | 2 / 9 | Split private color-sequence clues; enter all four colors at the F1 vault | 4 pieces, including 1 secured | 7:00 / 80s |
| Switchyard | 1 / 5 | Rotate a 3×3 wire grid to connect IN to OUT, plus insert the key at the vault | 4 pieces, including 1 secured | 6:30 / 80s |
| Clockwork | 2 / 9 | Two matching keys turned together at opposite F2 stations for 2s, then a private code on F1 | 4 pieces, including 1 secured | 8:00 / 90s |

Maps are 1280×800 with an annex, service corridors, additional patrols, and separated objectives for a larger crew. Multi-floor jobs require trips back to the ground-floor vault. Stair icons are blue; tap E on one to move floors immediately. Guards use the same physical stair connections during a hunt. Clockwork's simultaneous turns reset if either thief releases E or moves away. If fewer than two thieves remain before that mechanism is released, the crew must retry.

### Display quality

The page fits the viewport without document scrolling: map, compact HUD, private pockets, and crew. Smaller screens condense the HUD; constrained panels may scroll internally. The map uses vector geometry rather than pixel-art upscaling. The canvas backing size adapts to its displayed size and device pixel ratio (1440–3840 pixels wide), with a world-space camera keeping the same playable area. Map text uses high-resolution text textures; character portraits and UI icons are SVG. Resizing or moving between monitors refreshes the backing resolution. **Expand** enters full screen when the browser permits it.

## Checks

```sh
npm test
npm run build
# With npm run dev:server running:
npm run test:multiplayer
```

The simulation tests cover all six abilities, duplicate selection, names, eight-player capacity, private snapshots, portable keys and recovery, code/color/circuit/turnkey mechanisms, collision and floor visibility, immediate stairs, five-second rear knockouts, hunts across walls and stairs, elimination, timers, and retry. Each of the six jobs is completed through simulated movement and interactions with hazards removed to isolate objective / layout correctness.

The multiplayer smoke test drives real WebSocket clients through the local Durable Object **with active security**: private key/clue packets, dropping/recovery/insertion, names, duplicate specialists, secured loot, cooperative escape, advancement, stairs, code recovery and manual-code commands, and a rear knockout with recovery. It also checks host authority, eight-player capacity, stale input, hunts, elimination, and retry. It needs a dedicated local test server with current code; it creates isolated test rooms. Override its base URL with `HEIST_URL`. Neither test requires external deployment.

## Deploy to Cloudflare

**Deployment is not automatic.** Review your Cloudflare account's Workers / Durable Objects availability and pricing first. A running room uses a 20 Hz simulation and regular WebSocket broadcasts, so active games consume compute and message usage. The SQLite Durable Object binding and migration are included in `wrangler.jsonc`; no database or secret provisioning is needed.

After explicitly deciding to deploy:

```sh
# Authenticate using your own Cloudflare account.
./node_modules/.bin/wrangler login
# Builds and deploys Worker, static assets, and Durable Object migration.
npm run deploy
```

Wrangler prints the deployment URL. Open it, create a crew, and share its HTTPS invite URL. The client automatically uses same-origin secure WebSockets (`wss:`); no API URL configuration is necessary. For an existing Worker-name conflict, change `name` in `wrangler.jsonc` before deploying. You can later attach a custom domain through Cloudflare.

## Prototype boundaries

Rooms and matches are **ephemeral, in-memory sessions**, not saved games. The Durable Object runs only while clients are connected and resets when the last player leaves. A Worker restart, deployment, or runtime eviction can end a room. Refreshing disconnects your character; mid-match rejoining is deliberately not supported. The UI reports connection failures and offers a fresh room rather than silently pretending to reconnect.

The server validates and bounds player inputs, caps rooms at eight, expires stale inputs, checks WebSocket origins, rate-limits each connection, and owns movement, collision, pickups, private inventories, puzzle solutions, detection, and outcomes. Snapshots are filtered per recipient rather than broadcasting hidden clues and merely hiding them in the UI. Room links are access capabilities, not authentication. There is no global abuse protection, production load testing, persistent recovery, client prediction, or latency compensation yet. Keep this a friends-only prototype until those needs are addressed.

These are six handcrafted jobs, not a procedural campaign; there are no saved unlocks or permanent progression. Clockwork needs two surviving thieves until its simultaneous mechanism is released; the other jobs are solo-capable. Sound is opt-in. The UI uses optional Google Fonts with system fallbacks; gameplay has no third-party network dependency.

## Layout

`src/shared/levels.ts` defines jobs, collision geometry, floors, stairs, vaults, intel, and patrols. `src/shared/game.ts` is the pure authoritative simulation, including ability rules and floor-aware guard navigation. `worker/index.ts` routes WebSockets to `HeistRoom`, validates player / host commands, runs the simulation at 20 Hz, and broadcasts snapshots. `src/scene.ts` draws the floor plan and interpolated actors with Phaser; `src/portraits.ts` supplies vector specialist portraits. `src/main.ts` owns job selection, loadouts, invites, HUD, adaptive rendering, controls, and results.
