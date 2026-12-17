// Use the development server so test-only setup can move the player close
// to the finish. The normal physics loop crosses the line and records poses.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({viewport: {width: 1100, height: 720}})
  const errors = []
  page.on('pageerror', e => { errors.push(e.message); console.error(e) })
  await page.addInitScript(() => Object.defineProperty(navigator, 'getGamepads', {value: () => []}))
  await page.route('**/main.js*', async route => {
    const response = await route.fetch()
    await route.fulfill({response, body: await response.text() + `
      window.nearFinish = (index) => {
        select(index)
        start.update(0.01, true)
        start.skip(false)
        start.update(0.01, true)
        s = lengths[stage] - 65
        x = world.center(s)
        heading = yaw = Math.atan(world.slope(s))
        elapsed = 91
        v = 23
        stats.update(s, lengths[stage], elapsed, v, false, 0)
        world.update(s, x)
        suspension(0, 0)
        keys.KeyW = true
        window.state = () => [s, x, v, elapsed, field.length]
      }
    `})
  })
  await page.goto(process.env.RACE_URL || 'http://localhost:5173')
  await page.waitForFunction(() => !!window.nearFinish)
  await page.getByText('Quick race').click()
  await page.locator('dialog button', { hasText: 'Alpine Pass' }).click()
  await page.keyboard.press('Escape')
  await page.getByText('AI difficulty · Sport').click()
  assert.equal(await page.evaluate(() => localStorage.getItem('ridgeline.difficulty')), 'Pro')
  await page.getByText('Vehicle damage · Off').click()
  await page.getByText('Vehicle damage · On').waitFor()
  await page.reload()
  await page.waitForFunction(() => !!window.nearFinish)
  await page.getByText('Quick race').click()
  await page.locator('dialog button', { hasText: 'Alpine Pass' }).click()
  await page.keyboard.press('Escape')
  await page.getByText('AI difficulty · Pro').waitFor()
  await page.getByText('Vehicle damage · On').click()
  await page.getByText('Vehicle damage · Off').waitFor()
  for (const index of [0,5]) {
    await page.evaluate(i => window.nearFinish(i), index)
    await page.waitForSelector('#finishTime')
    const finish = await page.evaluate(() => window.state())
    assert.equal(await page.locator('.sector').count(), 3)
    assert.ok(!(await page.locator('.summaryPanel').innerText()).includes('NaN'))
    if (process.env.SHOTS && !index) await page.screenshot({path: process.env.SHOTS + '-result.png'})
    await page.getByText('Watch replay').click()
    await page.waitForSelector('#replay')
    await page.keyboard.press('Space')
    await page.locator('#seek').evaluate(input => {
      input.value = Number(input.max) - 0.8
      input.dispatchEvent(new Event('input'))
    })
    await page.keyboard.press('s')
    assert.equal(await page.locator('#rate').textContent(), '0.5×')
    for (const name of ['Chase', 'Aerial', 'Trackside', 'Photo']) {
      await page.keyboard.press('c')
      assert.equal(await page.locator('#angle').textContent(), name)
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve())))
      assert.equal(await page.locator('#tips').isVisible(), name === 'Photo')
      if (process.env.SHOTS && !index && name === 'Trackside')
        await page.screenshot({path: process.env.SHOTS + '-finish.png'})
    }
    const downloaded = page.waitForEvent('download')
    await page.click('#capture')
    const photo = await downloaded
    assert.equal(await photo.failure(), null)
    assert.match(photo.suggestedFilename(), /ridgeline-.*\.png/)
    await page.keyboard.press('Escape')
    await page.waitForSelector('#finishTime')
    assert.deepEqual(await page.evaluate(() => window.state()), finish)
    await page.getByText('Restart stage').click()
    await page.waitForFunction(() => window.state()[0] === 0)
  }
  assert.deepEqual(errors, [])
  console.log('Difficulty persistence, results, replays and restart passed')
} finally {
  await browser.close()
}
