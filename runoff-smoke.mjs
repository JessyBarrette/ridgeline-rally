// Run against the Vite development server. Instrument only the test page
// to sample individual physics steps without depending on render speed.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 650 } })
  await page.addInitScript(() => Object.defineProperty(navigator, 'getGamepads', { value: () => [] }))
  page.on('pageerror', console.error)
  await page.route('**/main.js*', async route => {
    const response = await route.fetch()
    const body = await response.text()
    await route.fulfill({response, body: body + `
      window.driveEdge = (i, side) => {
        sound = false
        solo = false
        select(i)
        if (field.length !== 8) throw Error('incomplete grid')
        keys.KeyW = true
        start.update(0.01, true)
        start.skip(false)
        start.update(0.01, true)
        for (let n = 0; n < 480; n++) {
          physics(1 / 120)
          if (n % 4 === 0) advanceField()
        }
        if (field.some(p => !(p.s > 0 && Number.isFinite(p.s + p.x + p.speed + p.y)))) {
          throw Error('invalid start on stage ' + i)
        }
        solo = true
        reset()
        keys.KeyW = true
        const limit = world.space ? 6.7 : i === 3 ? 3.97 : 8.7
        x = world.center(s) + side * (limit - 0.1)
        heading = atan(world.slope(s)) + side * 0.34
        v = 23
        suspension(0, 0)
        let peak = 0, maxStep = 0, first, recovery = false
        for (let n = 0; n < 600; n++) {
          const old = x - world.center(s)
          keys[side > 0 ? 'KeyA' : 'KeyD'] = n > 12
          physics(1/120)
          const pos = side * (x - world.center(s))
          if (!Number.isFinite(pos + v + rideHeight + pitch + roll)) throw Error('non-finite pose')
          if (n === 4) first = pos
          peak = Math.max(peak, pos)
          maxStep = Math.max(maxStep, Math.abs(pos - side * old))
          if (pos < Math.min(4.8, limit - 1)) { recovery = true; break }
        }
        return {i, side, first, peak, maxStep, recovery, limit}
      }
    `})
  })
  await page.goto(process.env.RACE_URL || 'http://localhost:5173')
  await page.waitForFunction(() => !!window.driveEdge)
  const results = await page.evaluate(() => [0,1,2,3,4,5,6,7].flatMap(i =>
    [-1,1].map(side => window.driveEdge(i,side))))
  console.table(results)
  for (const r of results) {
    assert.ok(r.first > r.limit - 0.5 && r.maxStep < 0.4, 'no reset on stage ' + r.i)
    if (r.i === 3 || r.i === 5) assert.ok(r.peak <= r.limit + 1e-6)
    assert.ok(r.recovery, 'can steer back on stage ' + r.i)
  }
} finally {
  await browser.close()
}
