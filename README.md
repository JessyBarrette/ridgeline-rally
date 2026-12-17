# Ridgeline Rally

[Development roadmap and handoff](ROADMAP.md)

Install dependencies once with `npm ci`. Run `npm run dev` for local development.

## Racing

Seven AI drivers fill the eight-car grid. Choose the stage, weather and time of day from the menus. **Changeable** weather brings passing storms. Car contact transfers momentum and can push drivers off their line.

Races open with a short aerial view. Accelerate or brake to begin the three-light countdown. Hold the accelerator to rev and launch on green. Press Enter, the primary gamepad button or the on-screen skip button to skip the intro or start immediately during the countdown. Restarts omit the flyover. Reduced motion skips the camera flight.

Solo and Free Roam start immediately on input. Choose **Solo time trial** in the pause menu to turn off AI. **Race with AI** turns it back on. **Vehicle damage** is off by default; turn it on in the pause menu for worn bodywork, broken lights and punctures.

## Garage and career

The game opens on a main menu with quick race, solo, career, garage and free roam. The garage has four cars with their own handling and sound, plus paint, trim, race numbers, wheels, tyres, springs and gears. Every car is free in quick race, solo and free roam. A career starts with the Ridgeline and buys the others with prize money in its own garage. Match the tyres to the stage: winter tyres suit Frost Summit, and tarmac tyres suit Metro Sprint.

A career is four cups of three to five rounds. Finish a cup on the podium to unlock the next. Beating your rival and meeting your sponsor's goal pay extra. In **Solo time trial**, your best run on each stage drives alongside as a ghost.

Progress is saved in the browser on that device. Clearing site data erases it.

## Hosting and tests

The game is fully static, so GitHub Pages can host it. `npm run deploy` builds with the `/ridgeline-rally/` base path and publishes `dist` to the `gh-pages` branch. Change the base in `package.json` if the repository name differs.

To try a build on a phone, run `npm run preview` and open the **Network** URL printed by Vite on the same network.

Run `npm test` for controller, AI and weather tests. With Chrome installed and `npm run preview` running, use `node grid-smoke.mjs` to test the intro and controls. Set `RACE_URL` if the server is using a different address or port.

## Going wide

Open stages have loose shoulders. Keep steering to return to the road. Countersteering with the handbrake released helps the rear tyres regain grip. Farther out, the car slows and gets a gentle steering assist. The beach has less room on the water side, and the dunes allow wider slides. Metro Sprint and Orbital Rush retain solid barriers that allow glancing contact.

With the development server running, `node runoff-smoke.mjs` checks full grids and both edges of all eight stages in Chrome, and `node landing-check.mjs` checks jumps, landing damage, suspension on banks, crowd safety and rollovers. `node career-smoke.mjs` checks the garage, a career round, the ghost car and audio settings. Set `RACE_URL` to the development server address if it differs from the default.
