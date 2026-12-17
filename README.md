# Ridgeline Rally

[Development roadmap and handoff](ROADMAP.md)

Install dependencies once with `npm ci`. Run `npm run dev` for local development.

## Race together

1. Run `npm run race` on one computer. Keep that terminal open.
2. On each device on the same network, open the **Network** URL printed by Vite. Use the same address on all devices.
3. The host chooses a stage and weather, opens **Multiplayer** (L), enters a driver name and selects **Create room**.
4. Other players choose **Multiplayer**, enter their names and the four-character code, and select **Join room**.
5. The host selects **Start race**. The countdown starts when all devices finish loading. Hold the accelerator through the countdown.

Up to four people can race on an eight-car grid. AI drivers fill open places. The host controls the stage, time of day and weather. Car contact transfers momentum and can push drivers off their line. The room host resolves impacts and sends AI passing decisions to all drivers. Live races keep running while a menu is open. Leaving during a race records a DNF. Create a new room for another race.

Offline races open with a short aerial view. Accelerate or brake to begin the three-light countdown. Hold the accelerator to rev and launch on green. Press Enter, the primary gamepad button or the on-screen skip button to skip the intro or start immediately during an offline countdown. Restarts omit the flyover. In live rooms the intro can be skipped locally and green stays synchronized. Reduced motion skips the camera flight.

Solo and Free Roam start immediately on input. Choose **Solo time trial** in the pause menu to turn off AI. **Race with AI** turns it back on. Free Roam stays single-player.

## Hosting and tests

The Vite development and preview servers include a WebSocket endpoint at `/race`. The preview command is for trusted local networks. Room codes are temporary, and clients simulate their own cars. The server checks packet shape and basic distance limits and records finish times. This is intended for casual races.

Static builds support offline play. For a separately hosted relay, attach `attachRaces` from `rooms.js` to a Node HTTP server behind a WebSocket-capable HTTPS proxy. Set `RACE_ORIGIN` on that server to the exact site origin, and set `VITE_RACE_URL` to the full `wss://` endpoint ending in `/race` when building the client. Static hosting alone cannot run the relay.

Run `npm test` for controller, AI and WebSocket tests. With Chrome installed and `npm run race` running, use `node grid-smoke.mjs` to test the intro and controls and `node race-smoke.mjs` to test live play with two browser sessions. Set `RACE_URL` if the server is using a different address or port.

## Going wide

Open stages have loose shoulders. Keep steering to return to the road. Countersteering with the handbrake released helps the rear tyres regain grip. Farther out, the car slows and gets a gentle steering assist. The beach has less room on the water side, and the dunes allow wider slides. Metro Sprint and Orbital Rush retain solid barriers that allow glancing contact.

With the development server running, `node runoff-smoke.mjs` checks full grids and both edges of all eight stages in Chrome, and `node landing-check.mjs` checks jumps, landing damage and rollovers. Set `RACE_URL` to the development server address if it differs from the default.
