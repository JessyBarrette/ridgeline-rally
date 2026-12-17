import assert from 'node:assert/strict'
import test from 'node:test'
import { shoulder, runoffOffset, deflect } from './runoff.js'

test('road to shoulder transition is progressive and keeps steering at low speed', () => {
  let previous = shoulder({}, 0, 35)
  assert.equal(previous.drag, 0)
  assert.equal(previous.grip, 1)
  for (let i = 1; i <= 130; i++) {
    const next = shoulder({}, i / 10, 35)
    assert.ok(next.grip <= previous.grip && previous.grip - next.grip < 0.02)
    assert.ok(next.drag >= previous.drag && next.drag - previous.drag < 0.6)
    previous = next
  }
  assert.ok(shoulder({}, 12, 1).grip > 0.9)
  assert.ok(shoulder({}, 12, 1).drag < 1)
})

test('crossing the former reset line leaves momentum intact in both directions', () => {
  for (const sign of [-1, 1]) {
    assert.equal(runoffOffset(8.6 * sign, 8.9 * sign, 13), 8.9 * sign)
    let x = 9 * sign
    for (let i = 0; i < 300; i++) {
      const next = runoffOffset(x, x + 0.4 * sign, 13)
      assert.ok(Math.abs(next) >= Math.abs(x) && Math.abs(next) <= 13)
      x = next
    }
    assert.equal(runoffOffset(x, x, 13), x)
    assert.equal(runoffOffset(x, x - sign, 13), x - sign)
  }
})

test('ocean side gets a shorter margin and dunes have room on both sides', () => {
  const beach = { theme: 1 }, desert = { ...beach, desert: true }
  assert.ok(shoulder(beach, 8, 25).outer < shoulder(beach, -8, 25).outer)
  assert.equal(shoulder(desert, 9, 25).outer, shoulder(desert, -9, 25).outer)
  assert.ok(shoulder(desert, 9, 25).outer > shoulder({}, 9, 25).outer)
})

test('glancing rock contact only corrects penetration and retains forward motion', () => {
  const hit = deflect(8.1, 20, 7.99, 19.8, 10, 20, 2, 1/120)
  assert.equal(hit.x, 8)
  assert.equal(hit.s, 20)
  assert.ok(hit.impact > 0)
  assert.equal(deflect(7.9, 20.1, 8, 20, 10, 20, 2, 1/120), undefined)
})
