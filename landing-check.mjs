// Run against the Vite development server. Steps physics directly on the
// test page to verify air control, landing wear, crowd safety and rollovers.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 650 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.addInitScript(() => localStorage.setItem('ridgeline.damage', 'true'))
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
      // Clip the first loose object on the stage, then look at it and reset.
      window.clip = i => {
        begin(i)
        let item
        for (let at = 100; !item; at += 100) {
          world.update(at, 0)
          item = [...world.chunks.values()].flatMap(c => c.props).find(p => p.loose && p.s > at)
        }
        const { bin, index } = item.parts[0], place = () => {
          const m = new T.Matrix4()
          bin.mesh.getMatrixAt(index, m)
          return new T.Vector3().setFromMatrixPosition(m)
        }
        const from = place()
        clearKeys()
        s = item.s - 3
        x = item.x + (item.x > world.center(item.s) ? -0.8 : 0.8) - 3 * world.slope(item.s)
        heading = yaw = atan(world.slope(item.s))
        v = 20
        suspension(0, 0)
        step(60)
        const slowed = 20 - v
        world.roadside.update(elapsed + 5)
        const to = place(), gap = to.y - world.surface(-to.z, to.x)
        world.roadside.reset()
        return { stage: i, moved: +from.distanceTo(to).toFixed(2), gap: +gap.toFixed(2), slowed: +slowed.toFixed(1), back: from.distanceTo(place()) }
      }
      // Aim straight at every crowd, flat out and from several distances.
      window.chargeCrowds = i => {
        begin(i)
        let nearest = Infinity, furthest = 0
        for (const zone of world.fans.zones) for (const back of [60, 35, 15, 4]) for (const airborne of [false, true]) {
          reset()
          started = true
          s = max(1, zone.s - back)
          x = world.center(s) + zone.side * 3
          heading = yaw = atan(world.slope(s)) + zone.side * 1.1
          v = 34
          world.update(s, x)
          if (airborne) flight = { time: 0, y: world.height(s) + 4, vy: 5, duration: 2, ds: v * cos(heading), dx: v * sin(heading) }
          const near = world.fans.people.filter(p => abs(p.s - zone.s) < 20)
          for (let n = 0; n < 360 && !finished; n++) {
            keys.KeyW = true
            keys.KeyD = zone.side > 0
            keys.KeyA = zone.side < 0
            step(1)
            furthest = max(furthest, abs(x - world.center(s)))
            for (const p of near) nearest = min(nearest, Math.hypot(p.s - s, world.center(p.s) + p.dx - x))
          }
        }
        const result = { stage: i, people: world.fans.people.length, nearest: +nearest.toFixed(2), furthest: +furthest.toFixed(2) }
        reset()
        return result
      }
      // Park all over both banks and measure how far any wheel leaves its arch.
      window.parkOnBanks = i => {
        begin(i)
        let stretch = 0, buried = 0, spot
        const limit = world.space ? 6 : i === 3 ? 3.9 : i === 6 ? 17 : i === 1 ? 8 : 12
        for (let d = 60; d < lengths[i] - 60; d += 45) for (const side of [-1, 1]) for (const out of [0.5, 0.75, 1]) {
          s = d
          x = world.center(s) + side * limit * out
          heading = yaw = atan(world.slope(s))
          v = 0
          world.update(s, x)
          flight = null
          suspension(0, 0)
          for (let n = 0; n < 40; n++) suspension(1 / 120, 0)
          renderCar(1 / 60, 0)
          for (const wheel of car.wheels) {
            const arch = rideHeight - wheel.z * Math.tan(pitch) + wheel.s * 1.15 * Math.tan(roll) - rideHeight - 1 + 0.54
            const travel = abs(wheel.hub.position.y - arch)
            if (travel > stretch) { stretch = travel; spot = [d, side * limit * out] }
          }
          buried = max(buried, world.surface(s, x) - (car.root.position.y - 1))
        }
        reset()
        return { stage: i, stretch: +stretch.toFixed(2), buried: +buried.toFixed(2), spot: spot.join(' @ ') }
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
        stage, steer, notice: $('notice').textContent, taped: tape.sample(tape.end)?.cars[me.id].tip })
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

  const banks = await page.evaluate(() => [0, 1, 2, 3, 4, 5, 6, 7].map(window.parkOnBanks))
  console.table(banks)
  for (const r of banks) {
    assert.ok(r.stretch < 0.75, 'wheels must stay on their suspension on stage ' + r.stage)
    assert.ok(r.buried < 0.4, 'the body must not sink into the bank on stage ' + r.stage)
  }

  const clips = await page.evaluate(() => [0, 1, 2, 3, 4, 6, 7].map(window.clip))
  console.table(clips)
  for (const r of clips) {
    assert.ok(r.moved > 2 && r.gap > 0.1 && r.gap < 0.5, 'struck objects scatter and rest on the ground on stage ' + r.stage)
    assert.ok(r.slowed < 8 && r.back < 1e-6, 'a light hit, undone by a restart, on stage ' + r.stage)
  }

  const crowds = await page.evaluate(() => [0, 1, 2, 3, 4, 6, 7].map(window.chargeCrowds))
  console.table(crowds)
  for (const r of crowds) {
    assert.ok(r.people > 100, 'crowds on stage ' + r.stage)
    // Half the car's width behind a barrier, half its length in the open.
    assert.ok(r.nearest > (r.stage === 3 ? 1.6 : 2.3), 'no car may reach the crowd on stage ' + r.stage)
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
