import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RaceStart } from './start.js'
import { makeField, planPasses, driveCPU } from './field.js'
import { colors } from './grid.js'
import { contact } from './contact.js'

test('offline countdown waits for input and can be skipped independently of the intro', () => {
  const start = new RaceStart()
  start.reset(true, true)
  start.update(5, false)
  assert.equal(start.intro, 0)
  assert.equal(start.ready, false)
  start.update(0.01, true)
  assert.equal(start.signal, 1)
  start.update(1, true)
  assert.equal(start.signal, 2)
  start.skip(false)
  start.update(0.01, true)
  assert.equal(start.signal, 4)
  assert.ok(start.ready)
  start.reset(false, true)
  assert.equal(start.intro, 0)
  assert.ok(start.ready)
})

test('skipping a live flyover never advances green', () => {
  const start = new RaceStart()
  start.reset(true, true)
  start.update(0.01, true, -Infinity)
  start.skip(true)
  for (const [seconds, signal] of [[-6,0], [-3,1], [-1.1,2], [-0.3,3], [0,4], [1,0]]) {
    start.update(0.1, true, seconds)
    start.skip(true)
    assert.equal(start.intro, 0)
    assert.equal(start.signal, signal)
    assert.equal(start.ready, seconds >= 0)
  }
})

const road = { center: () => 0, surface: () => 0, slope: () => 0, snowAt: () => 0, jumps: [] }
test('eight cars line up without contact and finish with finite poses', () => {
  const field = makeField(road, [], colors.length)
  assert.equal(field.length, 8)
  for (const p of field) for (const q of field) if (p !== q) assert.equal(contact(road, p, q), undefined)
  for (let i = 1; i <= 300; i++) {
    planPasses(field, road, i / 5)
    for (const p of field) driveCPU(p, road, { grip: 1 }, 800, i / 5)
  }
  assert.ok(field.every(p => p.time && Number.isFinite(p.x + p.heading)))
})

test('AI brakes behind traffic and takes an open lane on the next decision', () => {
  const [p, blocker, ahead] = makeField(road, [], 3)
  p.speed = 22
  ahead.speed = 13
  planPasses([p, blocker, ahead], road, 2)
  assert.ok(p.cap < p.speed && p.lane < 0)
  blocker.s = 80
  planPasses([p, blocker, ahead], road, 2.2)
  assert.ok(p.lane > 0)
  driveCPU(p, road, { grip: 1 }, 800, 1/60)
  assert.ok(p.x > -2.1 && p.x < -2)
})
