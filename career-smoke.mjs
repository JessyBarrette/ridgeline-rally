// Run against the Vite development server. Walk through the garage, a career
// round, the ghost car and audio settings the way a player would.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 760 } })
  const errors = []
  page.on('pageerror', e => { errors.push(e.message); console.error(e) })
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'getGamepads', { value: () => [] })
    window.spoken = []
    window.speechSynthesis.speak = line => window.spoken.push(line.text)
  })
  await page.route('**/main.js*', async route => {
    const response = await route.fetch()
    await route.fulfill({ response, body: await response.text() + `
      window.nearFinish = () => {
        start.update(0.01, true)
        start.skip()
        start.update(0.01, true)
        s = lengths[stage] - 45
        x = world.center(s)
        heading = yaw = atan(world.slope(s))
        elapsed = 60
        v = 23
        // Put the player clearly ahead of the field.
        for (const p of others) Object.assign(p, { s: 100, tick: 60 * 60 })
        stats.update(s, lengths[stage], elapsed, v, false, 0)
        world.update(s, x)
        suspension(0, 0)
        keys.KeyW = true
      }
      window.state = () => ({ stage, weather: weather.name, timeOfDay, event: !!event, cars: field.length, spec,
        started, finished, ghost: ghost?.length ?? 0, color: me.color, difficulty: me.difficulty,
        shell: car.body.children.filter(c => c.name.startsWith('shell:') && c.visible).map(c => c.name).join(),
        parent: car.root.parent === scene })
      window.pay = n => { save.career.money += n; writeSave(save) }
    ` })
  })
  const shot = async name => process.env.SHOTS && (await page.waitForTimeout(900), page.screenshot({ path: `${process.env.SHOTS}-${name}.png` }))
  const state = () => page.evaluate(() => window.state())
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('ridgeline.save')))
  const button = text => page.locator('dialog button', { hasText: text }).first()
  await page.goto(process.env.RACE_URL || 'http://localhost:5173')
  await page.waitForFunction(() => !!window.state)

  // The game opens on the main menu, and Escape does not skip it.
  await page.locator('dialog.title').waitFor()
  await page.keyboard.press('Escape')
  await page.keyboard.press('p')
  assert.ok(await button('Quick race').isVisible())
  await shot('main')

  // Outside a career every car is free.
  await button('Garage').click()
  for (const shell of ['classic', 'hatch', 'truck']) {
    await button('Next car').click()
    assert.equal((await state()).shell, 'shell:' + shell)
    assert.equal(await page.locator('dialog button', { hasText: 'Buy' }).count(), 0)
  }
  await button('Use this car').click()
  await button('Quick race').click()
  await button('Alpine Pass').click()
  assert.deepEqual([(await state()).shell, (await state()).cars], ['shell:truck', 8])
  assert.equal((await saved()).career.owned.length, 1)
  await page.keyboard.press('Escape')
  await shot('pause')
  await button('Main menu').click()

  // In the career, looking at a car you cannot afford never lets you race it.
  await button('Career').click()
  await button('Career garage').click()
  await shot('buggy')
  await button('Next car').click()
  assert.equal((await state()).shell, 'shell:classic')
  assert.ok(await button('Buy').isDisabled())
  await shot('classic')
  await button('Back').click()
  assert.equal((await saved()).career.car, 'buggy')
  assert.ok((await state()).parent, 'the car must return to the stage')
  await shot('after')
  await page.evaluate(() => window.pay(20000))
  await button('Career garage').click()
  await button('Next car').click()
  await button('Next car').click()
  await button('Buy').click()
  await button('Paint').click()
  await button('Trim').click()
  await button('Tyres').click()
  await page.locator('dialog input[type=range]').focus()
  await page.keyboard.press('ArrowRight')
  await shot('hatch')
  await button('Next car').click()
  await button('Trim').click()
  await shot('truck')
  await button('Previous car').click()
  await button('Use this car').click()
  const owned = await saved()
  assert.deepEqual([owned.garage.car, owned.career.car, owned.garage.tyres, owned.garage.number], ['truck', 'hatch', 1, 8])
  assert.equal(owned.career.money, 20500 - 4000)
  assert.equal((await state()).spec.tyre.name, 'Gravel')
  await page.reload()
  await page.waitForFunction(() => !!window.state)
  assert.equal((await state()).shell, 'shell:truck', 'the garage choice must survive a reload')

  // Career: one full round, then leave and get the old settings back.
  await button('Career').click()
  assert.ok(await button('Coast to City').isDisabled())
  await shot('career')
  await page.locator('dialog input[type=text]').fill('<b>Ash')
  await page.keyboard.press('Enter')
  await button('Gravel Cup').click()
  assert.ok((await page.locator('.points').innerText()).includes('<b>Ash'), 'a driver name is shown as plain text')
  await button('Start round 1').click()
  let now = await state()
  assert.equal(now.shell, 'shell:hatch', 'career rounds use the bought car')
  assert.deepEqual([now.event, now.cars, now.difficulty, now.stage], [true, 8, 'Rookie', 0])
  await page.evaluate(() => window.nearFinish())
  await page.waitForSelector('.payout')
  await shot('payout')
  assert.ok((await page.locator('#results').innerText()).includes('<b>Ash'), 'standings show the name as plain text')
  const paid = await saved()
  assert.equal(paid.career.season.round, 1)
  assert.equal(paid.career.season.points[0], 10)
  assert.ok(paid.career.money > owned.career.money)
  assert.ok(paid.bests[0].time > 60)
  await button('Continue season').click()
  await shot('season')
  await button('Start round 2').click()
  now = await state()
  assert.deepEqual([now.stage, now.finished], [2, false])
  await page.keyboard.press('t')
  assert.ok(!(await page.locator('dialog').evaluate(d => d.open)), 'weather is fixed during a career round')
  await page.evaluate(() => document.getElementById('stage').click())
  await button('Alpine Pass').click()
  assert.deepEqual([(await state()).event, (await saved()).career.season.round], [false, 1])
  assert.equal((await state()).shell, 'shell:truck')

  // Solo: the saved run returns as a ghost with a live gap.
  await page.keyboard.press('Escape')
  await button('Solo time trial').click()
  assert.ok((await state()).ghost >= 2, 'the best run must come back as a ghost')
  await page.keyboard.down('w')
  await page.waitForSelector('#delta:not([hidden])')
  await page.waitForFunction(() => window.spoken.length > 0, null, { timeout: 30000 })
  await shot('ghost')
  await page.keyboard.up('w')
  console.log('co-driver said', await page.evaluate(() => window.spoken))

  await page.keyboard.press('Escape')
  await button('Audio').click()
  await page.locator('dialog input[type=range]').nth(2).focus()
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft')
  await button('subtitles').click()
  await shot('audio')
  const { audio } = await saved()
  assert.ok(Math.abs(audio.music - 0.25) < 1e-6 && audio.captions === false)
  assert.ok(await page.locator('#call').evaluate(e => e.classList.contains('silent')))
  assert.deepEqual(errors, [])
  console.log('Garage, career, ghost and audio passed')
} finally {
  await browser.close()
}
