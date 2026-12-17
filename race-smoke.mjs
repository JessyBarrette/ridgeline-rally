// Start npm run race in another terminal first.
import { chromium } from 'playwright'
import { WebSocket } from 'ws'
import assert from 'node:assert/strict'

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const errors = []
async function player() {
  const page = await browser.newPage({ viewport: { width: 1024, height: 720 } })
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(() => Object.defineProperty(navigator, 'getGamepads', {value: () => []}))
  await page.goto(process.env.RACE_URL || 'http://localhost:4173')
  await page.waitForSelector('#order .standing')
  await page.click('#online')
  return page
}

// Fill seat 1 so that the two browser cars start nose-to-tail in seats 0 and 2.
let extra, hit, acknowledged
try {
  const host = await player()
  const guest = await player()
  await host.getByText('Create room').click()
  const code = await host.locator('article > h1').textContent()
  extra = new WebSocket(new URL('/race', host.url()).href.replace(/^http/, 'ws'))
  extra.on('open', () => extra.send(JSON.stringify({ type: 'join', code, name: 'Pacer' })))
  extra.on('message', raw => {
    const message = JSON.parse(raw)
    if (message.type === 'contact' && message.hit[0] === 2 && message.hit[5] > 1) hit ??= message.hit
    if (message.type === 'drive' && message.id === 2 && message.revision && message.pose[0] > 8.1) acknowledged = true
    if (message.type === 'load') extra.send(JSON.stringify({ type: 'ready' }))
  })
  await host.locator('article .standing').nth(1).waitFor()
  await guest.fill('#code', code)
  await guest.getByText('Join room').click()
  await host.locator('article .standing').nth(2).waitFor()
  await host.getByText('AI difficulty · Sport').click()
  await guest.getByText(/AI difficulty · Pro/).waitFor()
  assert.equal(await guest.evaluate(() => localStorage.getItem('ridgeline.difficulty')), null)
  await host.getByText('Start race').click()
  await guest.waitForSelector('#lights')
  for (const page of [host, guest]) {
    assert.equal(await page.locator('#speed').textContent(), '0')
    assert.equal(await page.locator('#order .standing').count(), 8)
  }
  await host.keyboard.down('w')
  // Guest has no throttle. Both its speedometer and progress must show
  // motion after the host reaches the rear bumper.
  await guest.waitForFunction(() => Number(document.querySelector('#speed').textContent) > 4,
    null, { timeout: 15000 })
  await host.keyboard.up('w')
  await guest.waitForFunction(() => parseFloat(document.querySelector('#progress').style.width) > 0.26)
  for (let i = 0; !acknowledged && i < 50; i++) await guest.waitForTimeout(100)
  assert.ok(hit, 'relay must broadcast the impact to the other drivers')
  console.log('Impact at', hit[6] / 60, 'seconds, closing speed', hit[5], 'm/s')
  await guest.keyboard.down('w')
  for (const page of [host, guest]) {
    assert.equal(await page.locator('#order sub').count(), 5)
    assert.ok((await page.locator('#order').innerText()).includes('Driver 3'))
    console.log(await page.locator('#timer').innerText(), await page.locator('#speed').innerText(), 'km/h')
  }
  assert.ok(acknowledged, 'the guest must report its post-impact position')
  await guest.close()
  await host.locator('#order').getByText('DNF').waitFor()
  await host.keyboard.press('Escape')
  await host.getByText('Leave race').click()
  await host.getByText('Multiplayer', { exact: true }).first().waitFor()
  assert.deepEqual(errors, [])
  console.log('Live race passed')
} finally {
  extra?.terminate()
  await browser.close()
}
