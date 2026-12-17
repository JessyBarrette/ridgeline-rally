# Ridgeline Rally development plan

Updated 2026-12-16. This is the project handoff. Start here after a chat reset, then read README.md for commands. Keep this file current when a milestone ships. Check git status first because the working tree includes gamepad, multiplayer, contact and shoulder work.

## Direction

Build a complete race day first. A short aerial approach reveals the grid, revs build, the lights go out, and the player fights through a field that can pass and make mistakes. A finish should show how the race was won and offer a replay. Keep restarts quick. Preserve Solo, Free Roam, gamepad and touch controls, car contact, and room synchronization.

## Milestones in priority order

1. **Competition and starts** (first playable pass complete). Eight cars, distinct AI pace and passing decisions, a skippable aerial introduction, a start gantry, countdown lights and engine revs are in place. Next add configurable difficulty, defensive lines and occasional recoverable mistakes.
2. **Race coverage and finish**. Record timestamped car transforms, wheel rotation and events in a bounded replay buffer. Add trackside, chase and aerial replay shots, slow motion, a finish celebration, detailed results and photo mode. Never rewind the live room clock. Test camera occlusion, memory use, late finishes and rematches.
3. **Handling and damage**. Tune suspension, jump landings and rollovers. Add progressive body damage, detachable panels, broken lights, punctures and controller feedback. Keep handling readable and provide recovery for stuck cars. Synchronize gameplay damage in rooms.
4. **Living stages**. Add safe spectator areas, photographers, marshals, a filming helicopter, dynamic weather, puddles, spray, mud and snow accumulation. Expand breakable scenery. Preserve drivable shoulders and measure frame time on mobile.
5. **Garage**. Add original rally hatchbacks, trucks and classic off-roaders with distinct handling and audio. Build a 3D garage for liveries, numbers, wheels, suspension, gearing and tyre choices. Share vehicle configuration in rooms.
6. **Career**. Add profiles, sector and personal best times, ghosts, championships, rivalries, prize money, sponsors and unlocks. Version saved progress. Plan hosted persistence and validation before public leaderboards and daily events.
7. **Sound**. Layer gravel impacts, gear whine, turbo and exhaust sounds, passing-car Doppler, environmental reflections, voiced pace notes and adaptive music. Add volume controls and subtitles. Use original or licensed assets and update CREDITS.md.

## Current handoff

- Starting point was four cars, eight timed stages, Solo, Free Roam, live WebSocket rooms, host-resolved contact and progressive off-track recovery. The LAN preview serves dist on port 4173. Static deployment alone has no live relay.
- **Shipped locally** in the first race-day pass. Race starts use start.js and gantry.js. There are four human seats and eight total cars. The room host broadcasts lane and speed decisions every 200 ms. RaceStart uses local time offline and the room countdown in multiplayer. Restart bypasses the aerial shot. Solo and Free Roam stay immediate.
- **Verification** on 2026-12-16. Production build passed with Vite’s large chunk warning. All 17 Node tests passed. Chrome checks passed for the intro, offline grid, countdown, restart and Solo (grid-smoke.mjs), two live browsers with a relay observer, collision acknowledgement and disconnect (race-smoke.mjs), and simulated full-grid starts plus left and right shoulder recovery on all eight stages (runoff-smoke.mjs).
- **Next session**. Finish milestone 1 before race coverage. Start with a difficulty selector in the pause menu and lobby, persist it locally, and transmit the host setting. Add tests that measure overtakes and finish spread on representative stages. AI currently chooses between two lanes. Clients simulate AI locally between host decisions, so check for divergence on high-latency connections. Profile full-grid frame time on actual mobile devices. The aerial shot is camera movement only. There is no physical helicopter, replay or spectator crowd yet.
- Main entry points are main.js for race state, physics, menus and camera, grid.js and field.js for drivers, rivals.js for car rendering, rooms.js for the relay, and sound.js for synthesized audio.
- Run npm test and npm run build. Use node race-smoke.mjs against the built preview and node runoff-smoke.mjs against Vite development. Set RACE_URL if using other ports. Changing relay code requires restarting the preview process.
