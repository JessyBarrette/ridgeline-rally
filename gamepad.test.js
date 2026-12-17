// Run with: node gamepad.test.js
import assert from 'node:assert/strict'
import { readPad, supported } from './gamepad.js'

const pad = (axes, held = {}) => ({
  axes,
  buttons: Array.from({ length: 17 }, (_, i) => ({ value: held[i] ?? 0 })),
})

const idle = readPad(null)
assert.deepEqual([idle.steer, idle.gas, idle.brake, idle.hand], [0, 0, 0, false])
assert.ok(!Object.values(idle.pressed).includes(true))
assert.equal(Math.abs(readPad(pad([0.1, -0.1], { 7: 0.1 })).steer), 0)
assert.equal(readPad(pad([0, 0], { 7: 0.1 })).gas, 0)
assert.equal(readPad(pad([-1, 0])).steer, -1)
assert.equal(readPad(pad([1, 0], { 15: 1 })).steer, 1)
assert.ok(Math.abs(readPad(pad([0, 0], { 7: 0.575 })).gas - 0.5) < 1e-9)
assert.equal(readPad(pad([0, 0], { 6: 1 })).brake, 1)
assert.ok(readPad(pad([0, -1])).pressed.ArrowUp)

const raw = (hat, held = {}) => ({
  ...pad([0, 0, 0, 0, 0, 0, 0, 0, 0, hat], held),
  id: '8BitDo SN30 Pro+ (Vendor: 2dc8 Product: 6102)',
  mapping: '',
})
const arrows = (hat) => {
  const { ArrowUp, ArrowRight, ArrowDown, ArrowLeft } = readPad(raw(hat)).pressed
  return [ArrowUp, ArrowRight, ArrowDown, ArrowLeft].map(Number).join('')
}
assert.ok(supported(raw(0)) && !supported(null) && !supported({ id: 'other', mapping: '' }))
const steps = ['1000', '1100', '0100', '0110', '0010', '0011', '0001', '1001']
steps.forEach((expected, i) => assert.equal(arrows((2 * i) / 7 - 1), expected))
for (const rest of [0, 9 / 7, 23 / 7, undefined]) assert.equal(arrows(rest), '0000')
assert.equal(readPad(raw(0, { 9: 1 })).gas, 1)
assert.equal(readPad(raw(0, { 8: 1 })).brake, 1)
assert.ok(readPad(raw(0, { 11: 1 })).pressed.KeyP)
assert.ok(readPad(raw(0, { 4: 1 })).pressed.KeyC)
