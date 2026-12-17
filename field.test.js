import test from 'node:test'
import assert from 'node:assert/strict'
import { makeField, driveCPU, relative, follow, receivePose } from './field.js'
import { compare } from './grid.js'

const road = { center: () => 0, slope: () => 0, surface: () => 0, snowAt: () => 0, jumps: [] }
const weather = { grip: 1 }
test('race clock reproduces AI across render rates and limits finish progress', () => {
  const create = () => makeField(road, [], 4)[2]
  const driver = create(), reference = create()
  for (let i = 1; i <= 300; i++) driveCPU(driver, road, weather, 800, i / 30)
  driveCPU(reference, road, weather, 800, 10)
  assert.deepEqual(driver, reference)
  const wet = create()
  driveCPU(wet, road, { wet: true, grip: 0.8 }, 800, 10)
  assert.ok(wet.s < driver.s)
  driveCPU(driver, road, weather, 800, 120)
  assert.equal(driver.s, 800)
  assert.ok(driver.time > 10 && driver.time < 120)
})

test('finish time precedes progress and disconnects rank last', () => {
  const field = [{ s: 4 }, { s: 10, time: 6 }, { s: 10, time: 3 }, { s: 9, out: true }, { s: 7 }]
  assert.deepEqual(field.sort(compare).map(p => p.time ?? p.s), [3, 6, 7, 4, 9])
})

test('remote updates interpolate and finish snaps to the line', () => {
  const p = makeField(road, [{ id: 0, name: 'Sam' }], 4)[0]
  const pose = [10, 3, 0, 0, 0, 0, 20, 1]
  receivePose(p, pose, null)
  follow(p, 0.016)
  assert.ok(p.s > 0 && p.s < 10 && p.brake)
  receivePose(p, pose, 1)
  follow(p, 0.016)
  assert.equal(p.s, 10)
  const orbit = { space: true, mapPoint: () => [5, -8], angle: s => s * Math.PI / 20 }
  const [dx, dz] = relative(orbit, 0, 0, p)
  assert.equal(dx, 5)
  assert.equal(dz, -5)
})
