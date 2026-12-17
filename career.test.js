import test from 'node:test'
import assert from 'node:assert/strict'
import { cups, newCareer, startSeason, finishRound, unlocked, rivalOf, buy, recordTime, cupOf } from './career.js'
import { defaults, restore, loadSave, writeSave } from './save.js'
import { vehicles, choices, stock, tune, ratings } from './garage.js'
import { conditions } from './weather.js'
import { lengths, periods, difficulties } from './grid.js'

const won = [0, 1, 2, 3, 4, 5, 6, 7], last = [1, 2, 3, 4, 5, 6, 7, 0]
const facts = { airTime: 0, recoveries: 1 }

test('every cup round names a real stage, weather and time of day', () => {
  for (const cup of cups) {
    assert.ok(difficulties.includes(cup.difficulty))
    for (const r of cup.rounds) {
      assert.ok(lengths[r.stage] && periods.includes(r.period))
      assert.ok(conditions.some(c => c.name === r.weather), r.weather)
    }
  }
})

test('a podium unlocks the next cup, a poor season does not', () => {
  const career = newCareer()
  assert.equal(startSeason(career, cups[1]), false)
  for (const order of [last, won]) {
    assert.ok(startSeason(career, cups[0]))
    let report
    for (const _ of cups[0].rounds) report = finishRound(career, order, facts)
    assert.equal(career.season, null)
    assert.equal(report.final, order === won ? 1 : 8)
    assert.equal(unlocked(career, cups[1]), order === won)
  }
  // A later bad season keeps the best trophy.
  startSeason(career, cups[0])
  for (const _ of cups[0].rounds) finishRound(career, last, facts)
  assert.equal(career.trophies.gravel, 1)
})

test('prize money, rival and sponsor bonuses add up', () => {
  const career = newCareer()
  startSeason(career, cups[0])
  const report = finishRound(career, won, facts)
  assert.deepEqual(report.lines.map(l => l.amount), [1200, 300, 400])
  assert.equal(career.money, 500 + 1900)
  assert.equal(rivalOf(career.season), 1)
  finishRound(career, last, facts)
  assert.notEqual(rivalOf(career.season), 0)
  assert.deepEqual(career.duels[1], [1, 1])
  assert.equal(cupOf(career.season), cups[0])
})

test('cars need enough money and are bought once', () => {
  const career = newCareer()
  assert.equal(buy(career, 'truck'), false)
  career.money = 9000
  assert.ok(buy(career, 'truck'))
  assert.equal(buy(career, 'truck'), false)
  assert.equal(career.money, 2000)
})

test('personal bests keep the best run and best sectors separately', () => {
  const bests = {}
  assert.ok(recordTime(bests, 0, 90, [30, 30, 30]).improved)
  const second = recordTime(bests, 0, 91, [28, 31, 32])
  assert.deepEqual([second.improved, second.previous, second.sectors], [false, 90, [true, false, false]])
  assert.deepEqual(bests[0], { time: 90, sectors: [28, 30, 30] })
})

test('saves round-trip and damaged fields fall back one at a time', () => {
  const store = new Map(), storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }
  assert.deepEqual(loadSave(storage), defaults())
  const save = defaults()
  save.career.money = 5000
  buy(save.career, 'hatch')
  startSeason(save.career, cups[0])
  finishRound(save.career, won, facts)
  save.career.car = 'hatch'
  Object.assign(save.garage, { car: 'truck', paint: 3, number: 42 })
  recordTime(save.bests, 2, 80, [20, 30, 30])
  assert.ok(writeSave(save, storage))
  assert.deepEqual(loadSave(storage), save)
  const broken = structuredClone(save)
  broken.career.money = -5
  broken.garage.paint = 99
  broken.garage.car = 'spaceship'
  broken.career.car = 'truck'
  const fixed = restore(broken)
  assert.equal(fixed.career.money, 500)
  assert.equal(fixed.garage.paint, 0)
  assert.equal(fixed.garage.car, 'buggy')
  assert.equal(fixed.career.car, 'buggy', 'a career cannot race a car it has not bought')
  delete save.career.car
  save.garage.car = 'hatch'
  assert.equal(restore(save).career.car, 'hatch', 'older saves keep their bought car')
  assert.equal(fixed.garage.number, 42)
  for (const text of ['{oops', '{"version":99}']) {
    store.set('ridgeline.save', text)
    assert.deepEqual(loadSave(storage), defaults())
    assert.equal(store.get('ridgeline.save.backup'), text)
  }
})

test('the stock buggy is neutral and no setup is extreme', () => {
  const base = tune(stock)
  for (const k of ['power', 'top', 'turn', 'grip', 'loose', 'spring']) assert.equal(base[k], 1)
  assert.equal(base.landing, 8)
  for (const { id } of vehicles) for (let t = 0; t < choices.tyres.length; t++)
    for (let g = 0; g < 3; g++) for (let s = 0; s < 3; s++) {
      const spec = tune({ ...stock, car: id, tyres: t, gearing: g, suspension: s })
      assert.ok(spec.power > 0.85 && spec.power < 1.2 && spec.top > 0.85 && spec.top < 1.12 && spec.landing >= 4)
      assert.ok(Object.values(ratings(spec)).every(n => n >= 5 && n <= 100))
    }
})
