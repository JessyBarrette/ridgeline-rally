import test from 'node:test'
import assert from 'node:assert/strict'
import { Replay, StageStats } from './replay.js'

test('long recording wraps, interpolates transforms, freezes snapshots and resets', () => {
  const tape = new Replay()
  const car = { s: 0, x: 0, y: 0, heading: 0, speed: 20, pitch: 0, roll: 0 }
  for (let i = 0; i < 7200; i++) {
    car.s = i / 6
    if (tape.due(i/120)) tape.add(i/120, [car], [-car.s])
  }
  assert.ok(tape.count <= 362 && tape.count >= 355)
  assert.ok(tape.end - tape.begin <= 12.04)
  const frame = tape.sample(53.05)
  assert.equal(frame.cars[0].s, 1061)
  assert.equal(frame.wheels[0], -1061)
  frame.cars[0].s = 0
  assert.equal(tape.sample(53.05).cars[0].s, 1061)
  assert.equal(tape.sample(-100).time, tape.begin)
  assert.equal(tape.sample(900).time, tape.end)
  tape.clear()
  assert.equal(tape.sample(0), null)
})

test('sector times interpolate and never recross after reversing', () => {
  const stats = new StageStats()
  stats.update(120, 300, 12, 30, false, 0.1)
  stats.update(90, 300, 15, -10, false, 0.1)
  stats.update(210, 300, 27, 14, true, 0.1)
  stats.update(300, 300, 34, 18, false, 0.1)
  assert.deepEqual(stats.sectors(34), [10,16,8])
  assert.equal(stats.airTime, 0.1)
  assert.equal(stats.topSpeed, 108)
})

test('rollovers and body damage survive the replay buffer', () => {
  const tape = new Replay()
  const car = { s: 0, x: 0, y: 0, heading: 0, speed: 0, pitch: 0, roll: 0, damage: 0.2 }
  tape.add(0, [car], [])
  tape.add(1, [{ ...car, tip: 1.4, damage: 0.8 }], [])
  const [middle] = tape.sample(0.5).cars
  assert.ok(Math.abs(middle.tip - 0.7) < 1e-9)
  assert.equal(middle.damage, 0.2)
  assert.equal(tape.sample(1).cars[0].damage, 0.8)
})
