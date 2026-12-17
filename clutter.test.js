import test from 'node:test'
import assert from 'node:assert/strict'
import { tumble, settleTime, clutter } from './clutter.js'

const loose = { fling: 1 }
test('struck objects start in place, never sink, and stop lying down', () => {
  for (const speed of [1, 12, 60]) for (const seed of [0, 0.5, 1]) {
    const item = { loose, seed }, start = tumble(item, speed, 0)
    assert.equal(start.ahead + Math.abs(start.aside) + start.height + start.roll, 0)
    let last = 0
    for (let t = 0; t <= settleTime; t += 1 / 60) {
      const now = tumble(item, speed, t)
      assert.ok(now.height >= 0 && now.ahead >= last)
      last = now.ahead
    }
    const end = tumble(item, speed, settleTime)
    assert.deepEqual(tumble(item, speed, 60), end)
    assert.equal(end.height, 0)
    assert.ok(Math.abs(Math.cos(end.roll)) < 1e-9, 'ends on its side')
    assert.ok(end.ahead < 20)
  }
})

test('loose objects stay off the racing line and away from jumps', () => {
  for (const stage of [0, 1, 2, 3, 4, 6, 7]) {
    const jumps = [400, 1200], found = []
    const field = clutter({ stage, length: 3000, jumps, city: stage === 3, trial: stage === 4, center: () => 0, slope: () => 0 })
    for (let start = 0; start < 3000; start += 100) {
      field.section(start, () => 0, (s, x) => {
        const item = { s, x }
        found.push(item)
        return item
      }, () => {})
    }
    assert.ok(found.length > 150, 'stage ' + stage)
    for (const { s, x } of found) {
      assert.ok(Math.abs(x) > 4.4 && Math.abs(x) < 7.1 && s >= 60)
      assert.ok(!jumps.some(lip => s > lip - 24 && s < lip + 14))
    }
  }
})
