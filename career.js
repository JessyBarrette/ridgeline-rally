import { vehicle } from './garage.js'

const round = (stage, weather = 'Clear', period = 'Day') => ({ stage, weather, period })
export const cups = [
  { id: 'gravel', name: 'Gravel Cup', difficulty: 'Rookie', tier: 1,
    rounds: [round(0), round(2), round(4, 'Windy')] },
  { id: 'coast', name: 'Coast to City', difficulty: 'Sport', tier: 1.5,
    rounds: [round(1, 'Clear', 'Sunset'), round(3, 'Rain', 'Night'), round(6), round(0, 'Changeable')] },
  { id: 'winter', name: 'Winter Masters', difficulty: 'Sport', tier: 2,
    rounds: [round(7), round(4, 'Snowstorm'), round(0, 'Snowstorm'), round(7, 'Changeable', 'Sunset')] },
  { id: 'final', name: 'Ridgeline Final', difficulty: 'Pro', tier: 3,
    rounds: [round(2, 'Changeable'), round(6, 'Sandstorm'), round(3, 'Hurricane', 'Night'), round(7, 'Clear', 'Night'), round(5)] },
]
export const points = [10, 8, 6, 5, 4, 3, 2, 1]
const prizes = [1200, 900, 700, 500, 400, 300, 200, 150]
const rivalBonus = 300

export const sponsors = [
  { id: 'summit', name: 'Summit Tyres', goal: 'Finish on the podium', pays: 400, met: f => f.place <= 3 },
  { id: 'kite', name: 'Kite Energy', goal: 'Two seconds of air time', pays: 350, met: f => f.airTime >= 2 },
  { id: 'northline', name: 'Northline Tools', goal: 'Finish without recovering', pays: 300, met: f => !f.recoveries },
]
export const newCareer = () => ({ money: 500, car: 'buggy', owned: ['buggy'], trophies: {}, season: null, sponsor: 'summit', duels: {} })

export const cupOf = season => cups.find(c => c.id === season?.cup)
export function unlocked(career, cup) {
  const i = cups.indexOf(cup)
  return !i || career.trophies[cups[i - 1].id] <= 3
}
export function startSeason(career, cup) {
  if (!unlocked(career, cup)) return false
  career.season = { cup: cup.id, round: 0, points: Array(8).fill(0) }
  return true
}
// Driver ids, best first. The player is driver 0 and wins ties.
export const table = season => season.points.map((p, id) => id).sort((a, b) => season.points[b] - season.points[a] || a - b)

// The car just ahead of you on points, or just behind when you lead.
export function rivalOf(season) {
  if (!season.round) return 1
  const order = table(season), at = order.indexOf(0)
  return order[at ? at - 1 : 1]
}

// order lists driver ids by finishing position. Returns the payout lines.
export function finishRound(career, order, facts) {
  const { season } = career, cup = cupOf(season)
  const place = order.indexOf(0) + 1, rival = rivalOf(season)
  const lines = [{ label: `P${place} prize`, amount: Math.round(prizes[place - 1] * cup.tier) }]
  const beaten = order.indexOf(rival) > place - 1
  const duel = career.duels[rival] ??= [0, 0]
  duel[beaten ? 0 : 1]++
  if (beaten) lines.push({ label: 'Rival beaten', amount: rivalBonus })
  const sponsor = sponsors.find(s => s.id === career.sponsor)
  if (sponsor?.met({ ...facts, place })) lines.push({ label: sponsor.name, amount: sponsor.pays })
  order.forEach((id, i) => { season.points[id] += points[i] })
  season.round++
  const report = { place, rival, beaten, lines, round: season.round, rounds: cup.rounds.length, cup: cup.name }
  if (season.round === cup.rounds.length) {
    report.final = table(season).indexOf(0) + 1
    if (report.final <= 3) {
      lines.push({ label: `${cup.name} P${report.final}`, amount: Math.round([3000, 1800, 1000][report.final - 1] * cup.tier) })
    }
    career.trophies[cup.id] = Math.min(report.final, career.trophies[cup.id] ?? 8)
    career.season = null
  }
  career.money += lines.reduce((sum, l) => sum + l.amount, 0)
  return report
}

export function buy(career, id) {
  const { price } = vehicle(id)
  if (career.owned.includes(id) || career.money < price) return false
  career.money -= price
  career.owned.push(id)
  return true
}

// Keep the best run and the best of each sector separately.
export function recordTime(bests, stage, time, sectors) {
  const old = bests[stage]
  const result = { previous: old?.time, improved: !old || time < old.time,
    sectors: sectors.map((t, i) => !old || t < old.sectors[i]) }
  bests[stage] = { time: Math.min(time, old?.time ?? Infinity),
    sectors: sectors.map((t, i) => Math.min(t, old?.sectors[i] ?? Infinity)) }
  return result
}
