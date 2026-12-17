import test from 'node:test'
import assert from 'node:assert/strict'
import { contact, wear } from './contact.js'
import { makeField, driveCPU, strategyRow, syncDriver } from './field.js'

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

test('body damage accumulates from hard hits only and caps out', () => {
  const [a] = pair()
  wear(a, 4)
  assert.equal(a.damage, 0)
  wear(a, 3)
  assert.equal(a.damage, 0)
  wear(a, 20)
  assert.ok(a.damage > 0.25 && a.damage < 0.3)
  a.damage = 0.99
  wear(a, 40)
  assert.equal(a.damage, 1)
})

test('a hard collision damages both cars, a light rub does not', () => {
  const [a,b] = pair()
  b.x = a.x
  b.s += 3.8
  contact(world, a, b)
  assert.ok(a.damage > 0.2 && b.damage > 0.2)
  const [c,d] = pair()
  d.x = c.x
  d.s += 3.8
  c.speed = d.speed = 14
  contact(world, c, d)
  assert.equal(c.damage + d.damage, 0)
})

test('a damaged AI loses pace and damage travels in strategy rows', () => {
  const clean = makeField(world, [], 1)
  const hurt = makeField(world, [], 1)
  hurt[0].damage = 0.5
  for (let tick = 1; tick <= 600; tick++)
    for (const p of [clean[0], hurt[0]]) driveCPU(p, world, { grip: 1 }, 2000, tick / 60)
  assert.ok(hurt[0].s < clean[0].s - 15)
  const row = strategyRow(hurt[0])
  assert.equal(row.length, 15)
  assert.equal(row[14], 500)
  hurt[0].damage = 0
  syncDriver(hurt[0], row, world)
  assert.equal(hurt[0].damage, 0.5)
})

test('a punctured tyre slows an AI clearly but never cripples it', () => {
  const moderate = makeField(world, [], 1)
  const punctured = makeField(world, [], 1)
  moderate[0].damage = 0.5
  punctured[0].damage = 0.85
  for (let tick = 1; tick <= 600; tick++)
    for (const p of [moderate[0], punctured[0]]) driveCPU(p, world, { grip: 1 }, 2000, tick / 60)
  assert.ok(punctured[0].s < moderate[0].s * 0.9)
  assert.ok(punctured[0].s > moderate[0].s * 0.5)
})
