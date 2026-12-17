import { stock, choices, vehicles } from './garage.js'
import { cups, sponsors, newCareer } from './career.js'
import { lengths } from './grid.js'

export const version = 1
const key = 'ridgeline.save'
export const defaults = () => ({
  version, name: 'You', garage: { ...stock }, career: newCareer(), bests: {},
  audio: { master: 1, effects: 1, music: 0.4, voice: 0.8, captions: true },
})

const whole = (n, low, high) => Number.isInteger(n) && n >= low && n <= high
const positive = n => Number.isFinite(n) && n > 0

// Rebuild the save field by field. Anything missing or damaged falls back to
// its default without losing the rest.
export function restore(raw) {
  const save = defaults()
  if (!raw || typeof raw !== 'object') return save
  if (typeof raw.name === 'string' && raw.name.trim()) save.name = raw.name.trim().slice(0, 12)
  const career = raw.career ?? {}, mine = save.career
  if (whole(career.money, 0, 1e9)) mine.money = career.money
  for (const { id } of vehicles) if (id !== 'buggy' && career.owned?.includes?.(id)) mine.owned.push(id)
  for (const { id, rounds } of cups) {
    if (whole(career.trophies?.[id], 1, 8)) mine.trophies[id] = career.trophies[id]
    const season = career.season
    if (season?.cup === id && whole(season.round, 0, rounds.length - 1) &&
        season.points?.length === 8 && season.points.every(p => whole(p, 0, 999))) {
      mine.season = { cup: id, round: season.round, points: [...season.points] }
    }
  }
  if (sponsors.some(s => s.id === career.sponsor)) mine.sponsor = career.sponsor
  for (let id = 1; id < 8; id++) {
    const duel = career.duels?.[id]
    if (duel?.length === 2 && duel.every(n => whole(n, 0, 1e6))) mine.duels[id] = [...duel]
  }
  const garage = raw.garage ?? {}
  // Any car is free outside a career, which only races cars it has bought.
  if (vehicles.some(v => v.id === garage.car)) save.garage.car = garage.car
  const raced = career.car ?? garage.car
  if (mine.owned.includes(raced)) mine.car = raced
  if (whole(garage.number, 1, 99)) save.garage.number = garage.number
  for (const part in choices) if (whole(garage[part], 0, choices[part].length - 1)) save.garage[part] = garage[part]
  for (const stage in lengths) {
    const best = raw.bests?.[stage]
    if (positive(best?.time) && best.sectors?.length === 3 && best.sectors.every(positive)) {
      save.bests[stage] = { time: best.time, sectors: [...best.sectors] }
    }
  }
  for (const part of ['master', 'effects', 'music', 'voice']) {
    const level = raw.audio?.[part]
    if (Number.isFinite(level) && level >= 0 && level <= 1) save.audio[part] = level
  }
  if (typeof raw.audio?.captions === 'boolean') save.audio.captions = raw.audio.captions
  return save
}

export function loadSave(storage = localStorage) {
  const text = storage.getItem(key)
  let raw
  try { raw = JSON.parse(text) } catch { /* handled below */ }
  // Never overwrite a save this build cannot read; set it aside first.
  if (text && (!raw || raw.version > version)) storage.setItem(key + '.backup', text)
  return restore(raw)
}
export function writeSave(save, storage = localStorage) {
  // Private browsing can refuse storage; the session still plays on.
  try { storage.setItem(key, JSON.stringify(save)) } catch { return false }
  return true
}
