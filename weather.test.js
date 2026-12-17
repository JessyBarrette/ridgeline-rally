import test from 'node:test'
import assert from 'node:assert/strict'
import { conditions, conditionAt } from './weather.js'
import { surfaceAt, weatherGrip } from './surfaces.js'
import { puddles } from './puddles.js'

const changeable = conditions.find(c => c.changing)
const world = theme => ({ theme, snowAt: () => 0 })

test('fixed conditions pass through and space stays clear', () => {
  for (const c of conditions) if (!c.changing) assert.equal(conditionAt(c, 50, {}), c)
  assert.equal(conditionAt(changeable, 40, { space: true }).name, 'Clear')
  assert.equal(conditionAt(changeable, 40, { winter: true }).name, 'Snowstorm')
  assert.equal(conditionAt(changeable, 40, { desert: true }).name, 'Sandstorm')
})

test('a shower arrives, soaks the road and dries after the rain stops', () => {
  const at = t => conditionAt(changeable, t, {})
  assert.equal(at(0).rain + at(0).wet + at(0).count, 0)
  assert.equal(at(40).rain, 1)
  assert.equal(at(40).wet, 1)
  assert.ok(at(59).rain === 0 && at(59).wet > 0.5, 'the road stays wet after the rain')
  assert.equal(at(83).wet, 0)
})

test('changing weather never steps grip, drag or bite', () => {
  for (const theme of [0, 1, 2, 3]) {
    let last
    for (let t = 0; t < 200; t += 1 / 60) {
      const sky = conditionAt(changeable, t, world(theme))
      const ground = surfaceAt(world(theme), 100, sky)
      const now = [ground.grip * weatherGrip(ground, sky), ground.drag, ground.bite]
      if (last) now.forEach((n, i) => assert.ok(Math.abs(n - last[i]) < 0.01, `theme ${theme} at ${t}: ${last[i]} to ${n}`))
      last = now
    }
    // A fully developed shower matches the fixed Rain setting.
    const rain = conditions.find(c => c.name === 'Rain'), full = conditionAt(changeable, 40, world(theme))
    const a = surfaceAt(world(theme), 100, rain), b = surfaceAt(world(theme), 100, full)
    assert.ok(Math.abs(a.grip * weatherGrip(a, rain) - b.grip * weatherGrip(b, full)) < 1e-9)
  }
})

test('puddles fill with rain, avoid jumps and leave a dry line', () => {
  const field = puddles(0, 3200, [561, 897], () => 0)
  assert.ok(field.pools.length > 40)
  for (const p of field.pools) {
    assert.ok(![561, 897].some(lip => p.s > lip - 40 && p.s < lip + 65))
    assert.equal(field.depth(p.s, p.x, 0), 0)
    assert.equal(field.depth(p.s, p.x, 1), 1)
    assert.ok(field.depth(p.s, p.x, 0.6) < 1)
    assert.equal(field.depth(p.s, -Math.sign(p.x) * 2, 1), 0)
  }
})
