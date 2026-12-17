import test from 'node:test'
import assert from 'node:assert/strict'
import { contact } from './contact.js'
import { makeField, driveCPU } from './field.js'

const world = { center: () => 0, slope: () => 0, surface: () => 0, jumps: [], snowAt: () => 0 }
function pair() {
  const [a, b] = makeField(world, [], 2)
  a.s = b.s = 10
  a.speed = 30
  b.speed = 10
  return [a,b]
}

test('rear impact separates bumpers and transfers momentum only once', () => {
  const [a,b] = pair()
  b.x = a.x
  b.s += 3.8
  assert.equal(contact(world, a, b), 20)
  assert.ok(b.s - a.s >= 4.04)
  assert.ok(a.speed < b.speed && b.speed > 10)
  assert.equal(a.speed + b.speed, 40)
  assert.equal(contact(world, a, b), undefined)
  b.s = a.s + 4
  const speed = a.speed
  assert.equal(contact(world, a, b), 0)
  assert.equal(a.speed, speed)
})

test('sideswipe transfers lateral velocity without killing forward speed', () => {
  const [a,b] = pair()
  b.x = a.x + 2.65
  a.shove = 7
  assert.equal(contact(world, a, b), 7)
  assert.equal(a.speed, 30)
  assert.equal(b.speed, 10)
  assert.ok(b.shove > a.shove && b.x - a.x >= 2.78)
  const across = b.x
  driveCPU(b, world, { grip: 1 }, 1000, 1 / 60)
  assert.ok(b.x > across && b.x < 1.5)
})

test('heading rotates contact axes, including on the orbit track', () => {
  const [a,b] = pair()
  a.heading = b.heading = Math.PI / 4
  b.x = a.x + 2.7
  b.s = a.s + 2.7
  assert.ok(contact(world, a, b) > 19)
  const [c,d] = pair()
  d.x = c.x
  d.s += 3.98
  const orbit = { space: true, angle: s => s * 0.005, mapPoint: (s, ds, x) => [-x, -ds] }
  assert.ok(contact(orbit, c, d) > 18)
})

test('clear passes, jumps, retired and finished cars do not collide', () => {
  const [a,b] = pair()
  assert.equal(contact(world, a, b), undefined)
  b.x = a.x
  b.y = 2.2
  assert.equal(contact(world, a, b), undefined)
  b.y = 0
  b.out = true
  assert.equal(contact(world, a, b), undefined)
  b.out = false
  b.time = 10
  assert.equal(contact(world, a, b), undefined)
})
