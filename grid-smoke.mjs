import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({viewport: {width: 1100, height: 700}, reducedMotion: 'no-preference'})
  const errors = []
  page.on('pageerror', err => { console.error(err); errors.push(err.message) })
  await page.addInitScript(() => Object.defineProperty(navigator, 'getGamepads', {value: () => []}))
  await page.goto(process.env.RACE_URL || 'http://localhost:4173')
  await page.waitForSelector('#intro')
  if (process.env.SHOTS) await page.screenshot({path: process.env.SHOTS + '-intro.png'})
  await page.keyboard.down('w')
  await page.waitForSelector('#lights')
  assert.equal(await page.locator('#order .standing').count(), 8)
  assert.equal(await page.locator('#speed').textContent(), '0')
  assert.equal(await page.locator('#timer').textContent(), '00:00.000')
  if (process.env.SHOTS) await page.screenshot({path: process.env.SHOTS + '-grid.png'})
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => Number(document.querySelector('#speed').textContent) > 15)
  await page.keyboard.up('w')
  await page.keyboard.press('r')
  await page.waitForFunction(() => document.querySelector('#speed').textContent === '0')
  assert.ok(await page.locator('#intro').isHidden())
  await page.keyboard.press('Escape')
  await page.getByText('Solo time trial').click()
  await page.keyboard.down('w')
  await page.waitForFunction(() => Number(document.querySelector('#speed').textContent) > 2)
  assert.ok(await page.locator('#lights').isHidden())
  assert.deepEqual(errors, [])
  console.log('Grid, countdown, restart and solo passed')
} finally {
  await browser.close()
}
