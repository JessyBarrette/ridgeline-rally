// Run against the Vite development server. Steps physics directly on the
// test page to verify air control, landing wear, rollovers and recovery.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 650 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.addInitScript(() => Object.defineProperty(navigator, 'getGamepads', { value: () => [] }))
  await page.route('**/main.js*', async route => {
    const response = await route.fetch()
    await route.fulfill({ response, body: await response.text() + `
      const begin = i => {
        sound = false
        solo = true
        if (stage !== i) select(i)
        else reset()
        keys.KeyW = true
        start.update(0.01, true)
        start.skip(false)
        start.update(0.01, true)
        started = true
      }
      const step = n => { while (n--) physics(1 / 120) }
      window.airPitch = key => {
        begin(0)
        s = 800
        x = world.center(s)
        heading = yaw = atan(world.slope(s))
        v = 30
        flight = { time: 0.1, y: world.height(s) + 8, vy: 3, duration: 2, ds: v, dx: 0 }
        clearKeys()
        if (key) keys[key] = true
        step(60)
        return { pitch, airborne: !!flight }
      }
      // Follow the road flat out and note what each landing cost.
      window.driveStage = i => {
        begin(i)
        let landings = 0, worst = 0, total = 0, flips = 0
        for (let n = 0; n < 120 * 300 && !finished; n++) {
          const aim = atan(world.slope(s + 12)) + clamp((world.center(s) - x) * 0.08, -0.4, 0.4) - heading
          keys.KeyA = aim < -0.03
          keys.KeyD = aim > 0.03
          keys.KeyW = v < (world.space ? 58 : 32)
          const before = me.damage, flying = !!flight
          step(1)
          const offset = abs(x - world.center(s))
          if (flying && !flight && offset < 5) {
            landings++
            worst = max(worst, me.damage - before)
            total += me.damage - before
            if (flip) flips++
          }
          if (flip || stall > 2.5 || offset > (world.space ? 6.5 : 7)) {
            recover()
            me.damage = 0
          }
        }
        const result = { stage: i, finished, landings, worst: +worst.toFixed(3), flips, total: +total.toFixed(3) }
        reset()
        return result
      }
      // Drop onto the shoulder a player can actually reach, across the fall line.
      window.dropOnHill = (i, distance, offset, angle) => {
        begin(i)
        s = distance
        x = world.center(s) + offset
        heading = yaw = atan(world.slope(s)) + angle
        v = 14
        flight = { time: 1, y: world.surface(s, x) + 1.5, vy: -9, duration: 1,
          ds: v * cos(heading), dx: v * sin(heading) }
        keys.KeyD = true
        step(60)
        return flip
      }
      window.findRollover = () => {
        for (const i of [0, 1, 2, 4, 5, 6]) for (let d = 100; d < lengths[i] - 100; d += 60) {
          for (const offset of [-8, 8, -11, 11]) {
            if (window.dropOnHill(i, d, offset, 0)) return { i, d, offset }
          }
        }
      }
      window.step = step
      window.state = () => ({ flip, v, x, s, tip: car.root.rotation.z, offset: x - world.center(s),
        stage, steer, notice: $('notice').textContent, taped: tape.sample(tape.end)?.cars[seat].tip })
    ` })
  })
  await page.goto(process.env.RACE_URL || 'http://localhost:5173')
  await page.waitForFunction(() => !!window.state)

  const [up, down] = await page.evaluate(() => [window.airPitch('KeyW'), window.airPitch('KeyS')])
  console.log('air pitch', up, down)
  assert.ok(up.airborne && down.airborne && up.pitch - down.pitch > 0.2, 'air control must swing pitch')

  const runs = await page.evaluate(() => [0, 1, 2, 3, 4, 5, 6, 7].map(window.driveStage))
  console.table(runs)
  for (const r of runs) {
    assert.ok(r.finished, 'finishes stage ' + r.stage)
    assert.equal(r.flips, 0, 'road jumps must not flip the car on stage ' + r.stage)
    assert.ok(r.total < 0.35, 'clean landings must stay cheap on stage ' + r.stage)
  }

  const spot = await page.evaluate(() => window.findRollover())
  console.log('rollover at', spot)
  assert.ok(spot, 'a reachable hillside landing must trigger a rollover')
  await page.waitForFunction(() => Math.abs(window.state().tip) > 1.3 && Math.abs(window.state().v) < 1)
  const flipped = await page.evaluate(() => window.state())
  console.log(flipped)
  assert.equal(flipped.notice, 'FLIPPED · R RECOVERS')
  assert.ok(Math.abs(flipped.taped) > 0.5, 'the replay must record the rollover')
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT })
  await page.keyboard.press('r')
  let saved = await page.evaluate(() => window.state())
  assert.ok(!saved.flip && Math.abs(saved.offset) < 1, 'R must right the car on the road')

  // Without pressing anything the car rights itself, for touch players.
  saved = await page.evaluate(({ i, d, offset }) => {
    window.dropOnHill(i, d, offset, 0)
    const { flip } = window.state()
    window.step(120 * 8)
    return { before: flip, after: window.state().flip }
  }, spot)
  assert.ok(saved.before && !saved.after, 'a flipped car must right itself')
  assert.deepEqual(errors, [])
  console.log('Air control, landings, rollovers and recovery verified')
} finally {
  await browser.close()
}
