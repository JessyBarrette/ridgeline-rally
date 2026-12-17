import test from 'node:test'
import assert from 'node:assert/strict'
import { makeField, planPasses, driveCPU, strategyRow, syncDriver } from './field.js'
import { difficulties } from './grid.js'
import { contact } from './contact.js'

const road = { center: () => 0, surface: () => 0, slope: () => 0, snowAt: () => 0, jumps: [] }
const bends = { ...road, center: s => 14 * Math.sin(s / 28), slope: s => 0.5 * Math.cos(s / 28) }

test('a defender covers an open inside line once and gives space to a car alongside', () => {
  const bend = { ...road, slope: s => (s - 30) / 60 }
  function decide(gap, level) {
    const [lead, rival] = makeField(bend, [{ id: 1, name: 'Rival' }], 2, level)
    Object.assign(lead, { s: 30, speed: 24 })
    Object.assign(rival, { s: 30 - gap, speed: 27 })
    planPasses([lead, rival], bend, 3)
    return lead
  }
  assert.ok(decide(18, 'Sport').lane > 0)
  assert.equal(decide(18, 'Pro').nextPass, 7)
  assert.ok(decide(4, 'Pro').lane < 0)
  assert.ok(decide(18, 'Rookie').lane < 0)
})

function race(world, level) {
  const field = makeField(world, [], 8, level)
  let passes = 0, errors = 0, recovered = 0
  const order = new Map()
  for (let tick = 1; tick <= 120 * 60; tick++) {
    const t = tick / 60
    if (tick % 12 === 1) planPasses(field, world, t)
    for (const p of field) {
      driveCPU(p, world, { grip: 1 }, 1200, t)
      if (p.missed === tick) errors++
      if (p.missed > 0 && p.missed + 150 === tick &&
          Math.abs(p.x - world.center(p.s) - p.lane) < 0.65) recovered++
      assert.ok(Number.isFinite(p.x + p.speed))
    }
    for (const a of field) for (const b of field) {
      if (a.id >= b.id || a.time || b.time) continue
      contact(world, a, b)
      if (Math.abs(a.s - b.s) < 4) continue
      const key = a.id * 8 + b.id, leader = a.s > b.s ? a.id : b.id
      if (order.has(key) && order.get(key) !== leader) passes++
      order.set(key, leader)
    }
    if (field.every(p => p.time)) break
  }
  assert.ok(field.every(p => p.time))
  const times = field.map(p => p.time).sort((a,b) => a-b)
  return { median: (times[3] + times[4]) / 2, spread: times[7] - times[0], passes, errors, recovered }
}

for (const [name, track] of [['straight', road], ['bends', bends]]) {
  test('difficulty changes finish times and maintains overtakes on ' + name, t => {
    const results = difficulties.map(level => race(track, level))
    t.diagnostic(JSON.stringify(results))
    assert.ok(results[0].median > results[1].median && results[1].median > results[2].median)
    assert.ok(results.every(r => r.passes > 0 && r.spread > 1))
    if (track === bends) {
      assert.ok(results[0].errors > results[2].errors)
      assert.ok(results[0].recovered > 0)
    }
  })
}

test('delayed AI decisions converge without accumulating distance error', () => {
  const [host] = makeField(bends, [], 1)
  const guest = { ...host }
  for (let tick = 1; tick <= 1800; tick++) {
    if (tick % 12 === 1) {
      host.cap = tick % 120 < 60 ? 24 : 40
      const row = strategyRow(host)
      driveCPU(guest, bends, { grip: 1 }, 2000, (tick + 7) / 60)
      syncDriver(guest, row, bends)
    }
    for (const p of [host, guest]) driveCPU(p, bends, { grip: 1 }, 2000, tick / 60)
    assert.ok(Math.abs(host.s - guest.s) < 0.02)
  }
})
