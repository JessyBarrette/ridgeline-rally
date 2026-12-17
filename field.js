import { colors, names, grid, defaultDifficulty } from './grid.js'
import { surfaceAt, weatherGrip } from './surfaces.js'
import { conditionAt } from './weather.js'
import { waterDrag } from './puddles.js'
import { jumpGravity, launch } from './meadow.js'

const { abs, sin, cos, atan, max, min } = Math
const step = 1 / 60
const pace = [0.78, 0.96, 0.87, 0.75, 0.92, 0.84, 0.72, 0.81]

const profiles = {
  Rookie: { speed: 0.79, braking: 2.3, buffer: 1.4, defend: false, error: 0.65 },
  Sport: { speed: 1, braking: 1.9, buffer: 0, defend: true, error: 0.38 },
  Pro: { speed: 1.13, braking: 1.6, buffer: -0.6, defend: true, error: 0.16 },
}

// A repeatable late turn-in, with a short lift and recovery. Check once
// per time window so a slow render frame cannot change the probability.
function cornerError(p, bend, grip) {
  const window = Math.floor(p.tick / 360)
  if (p.tick > 420 && window !== p.checked && !p.air && p.speed > 10 && abs(bend) > 0.14) {
    p.checked = window
    const roll = Math.sin((window + 1) * 43.71 + p.id * 79.17) * 10937
    if (roll - Math.floor(roll) < profiles[p.difficulty].error * (1.2 - grip * 0.5)) {
      p.missed = p.tick
      p.wide = -Math.sign(bend)
    }
  }
  const age = p.tick - p.missed
  return age < 105 ? sin(Math.PI * age / 105) ** 2 : 0
}

// Decide as a group so two drivers won't both claim the same opening.
// Use road-relative offsets, including on a banked orbital bend.
export function planPasses(field, world, seconds) {
  const active = field.filter(p => !p.time && !p.out)
  const lane = p => p.x - world.center(p.s)
  const limit = world.space ? 94 : 69
  for (const p of active) {
    if (!p.cpu) continue
    p.cap = limit
    let leader
    for (const q of active) {
      if (q.s <= p.s || q.s - p.s > 35 || abs(lane(q) - p.lane) > 2.85) continue
      if (!leader || q.s < leader.s) leader = q
    }
    const profile = profiles[p.difficulty]
    const gap = leader ? leader.s - p.s : Infinity
    const closing = leader ? p.speed - leader.speed : 0
    const opening = -p.lane
    const clear = active.every(q => {
      if (p === q || abs(lane(q) - opening) > 2.9 && (!q.cpu || q.lane !== opening)) return true
      const delta = q.s - p.s
      return delta < -7 - max(0, q.speed - p.speed) || delta > 10 + max(0, p.speed - q.speed)
    })
    const canMove = clear && !p.air && seconds >= p.nextPass && p.tick - p.missed >= 105
    if (canMove && closing > 0.8 && gap < 14 + closing * 1.6) {
      p.lane = opening
      p.nextPass = seconds + 2.5
      continue
    } else if (canMove && profile.defend && gap > 24 && p.speed > 12 && abs(lane(p) - p.lane) < 0.5) {
      const tangent = world.space ? world.angle : s => atan(world.slope(s))
      const bend = tangent(p.s + 38) - tangent(p.s + 8)
      // Cover the inside once, before the car behind has drawn alongside.
      if (abs(bend) > 0.17 && bend * opening > 0 && active.some(q => {
        const behind = p.s - q.s
        const gain = q.speed - p.speed
        return behind > 10 + 1.8 * gain && behind < 23 && gain > 0.6 && abs(lane(q) - opening) < 2.5
      })) {
        p.lane = opening
        p.nextPass = seconds + 4
      }
    }
    if (gap < 9 + max(0, closing) * 0.85) {
      const buffer = 6 + (1 - pace[p.id]) * 7 + profile.buffer
      p.cap = min(limit, max(0, leader.speed + (gap - buffer) * 1.65))
    }
  }
}


export function makeField(world, players, count, difficulty = defaultDifficulty) {
  return colors.slice(0, count).map((color, id) => {
    const { s, lane } = grid(id)
    const human = players.find(p => p.id === id)
    const x = world.center(s) + (count === 1 ? 0 : lane)
    return { id, color, name: human?.name.replace(/[^a-z0-9 _-]/gi, '').slice(0, 12) ?? names[id], cpu: !human, s, x,
      difficulty, checked: -1, missed: -200, wide: 0, lane, cap: world.space ? 94 : 69, nextPass: 1.2,
      damage: 0,
      y: world.surface(s, x), heading: atan(world.slope(s)), pitch: 0, roll: 0,
      speed: 0, brake: false, tick: 0, shove: 0, slide: 0, impact: 0, revision: 0 }
  })
}

// Step on the same race clock on every client, independent of render cadence.
export function driveCPU(p, world, weather, end, seconds) {
  const tangent = world.space ? world.angle : s => atan(world.slope(s))
  const profile = profiles[p.difficulty]
  let deviation = 0
  const line = s => world.center(s) + p.lane + deviation + 0.38 * sin(s / 26 + p.id) * min(1, s / 40)
  while (!p.time && p.tick < Math.floor(seconds / step)) {
    const t = ++p.tick * step
    const old = p.s
    const sky = conditionAt(weather, t, world)
    const surface = surfaceAt(world, old, sky)
    const grip = surface.grip * weatherGrip(surface, sky)
    const bend = tangent(old + 24) - tangent(old + 3)
    const error = cornerError(p, bend, grip)
    deviation = p.wide * error * (p.wide * p.lane > 0 ? 1.35 : 0.48)
    const push = profile.speed * (pace[p.id] + 0.06 * sin(t * 0.63 + p.id * 2))
    const limit = (world.space ? 91 : world.trial ? 31 : 62) * push * Math.sqrt(grip) *
      (1 - 0.16 * p.damage) * (p.damage > 0.7 ? 0.72 : 1)
    const target = min(p.cap, limit * (1 - error * 0.38) / (1 + abs(bend) * profile.braking))
    p.brake = p.speed > target + 1
    p.speed += max(-24 * grip * step, min(target - p.speed,
      step * max(1, (world.space ? 27 : 16) * grip * push - surface.drag - 0.00285 * p.speed ** 2)))
    if (!p.air && world.puddles) p.speed -= step * waterDrag(world.puddles.depth(old, p.x, sky.wet), p.speed)
    const ds = p.speed * cos(p.heading)
    // Keep displacement and momentum from a hit, then steer back to the line.
    const offset = p.x - line(old)
    p.s = max(0, min(end, old + (ds - p.shove * sin(p.heading)) * step))
    const cross = max(-4.6, min(4.6, -2.3 * offset)) * min(1, max(0, p.speed / 12))
    p.x = line(p.s) + offset + (cross + p.shove * cos(p.heading)) * step
    p.shove *= Math.exp(-4 * step)
    p.heading = atan((line(p.s + 2) - line(p.s - 2)) / 4 + cross / max(10, ds))
    const ground = world.surface(p.s, p.x)
    if (world.jumps.some(lip => old < lip && p.s >= lip)) {
      p.air = launch(world, p.s, p.x, ds, p.speed * sin(p.heading), ground, true)
    }
    if (p.air) {
      p.air.y += (p.air.vy - jumpGravity * step / 2) * step
      p.air.vy -= jumpGravity * step
      if (p.air.y <= ground) p.air = null
    }
    p.y = p.air?.y ?? ground
    const grade = (lineS, dx) => world.surface(lineS, line(lineS) + dx)
    p.pitch = p.air ? atan(p.air.vy / max(1, p.speed))
      : atan((grade(p.s + 1.3, 0) - grade(p.s - 1.3, 0)) * cos(p.heading) / 2.6)
    p.roll = atan((grade(p.s, 1) - grade(p.s, -1)) / 2) + 0.09 * bend
    if (p.s === end) p.time = t
  }
}

export function receivePose(p, pose, time, stamp = 0) {
  const [s, x, y, heading, pitch, roll, speed, brake, shove = 0, slide = 0] = pose
  p.goal = { s, x, y, heading, pitch, roll, speed, shove, slide }
  p.stamp = stamp
  p.brake = !!brake
  p.time = time
}

export function follow(p, dt, seconds = 0) {
  if (!p.goal) return
  const g = p.goal
  const age = min(0.18, max(0, seconds - p.stamp))
  const side = g.shove + g.slide
  const ds = g.speed * cos(g.heading) - side * sin(g.heading)
  const dx = g.speed * sin(g.heading) + side * cos(g.heading)
  const weight = p.time || abs(g.s - p.s) > 15 ? 1 : 1 - Math.exp(-dt * 20)
  for (const key in g) {
    const rate = key === 's' ? ds : key === 'x' ? dx : 0
    if (!p.time && age < 0.18) p[key] += rate * dt
    const target = g[key] + (p.time ? 0 : age * rate)
    p[key] += (target - p[key]) * weight
  }
}

export function relative(world, s, x, p) {
  if (!world.space) return [p.x - x, s - p.s, 0]
  const [dx, dz] = world.mapPoint(s, p.s - s, x)
  const a = world.angle(p.s) - world.angle(s)
  return [dx + p.x * cos(a), dz + p.x * sin(a), a]
}

// Refresh each AI's reference position with its decisions. Replaying the
// intervening 60 Hz steps prevents packet delay accumulating over a stage.
export function strategyRow(p) {
  const mm = n => Math.round(n * 1000)
  return [p.id, p.lane, mm(p.cap), mm(p.nextPass), p.tick, mm(p.s), mm(p.x),
    mm(p.speed), mm(p.heading), mm(p.shove), p.checked, p.missed, p.wide, mm(p.time || 0), mm(p.damage)]
}

export function syncDriver(p, row, world) {
  const [, lane, cap, next, tick, distance, across, speed, angle, shove, checked, missed, wide, time, damage] = row
  Object.assign(p, { lane, cap: cap / 1000, nextPass: next / 1000, checked, missed, wide, damage: damage / 1000 })
  if (p.air && !time) return
  Object.assign(p, { tick, s: distance / 1000, x: across / 1000, speed: speed / 1000,
    heading: angle / 1000, shove: shove / 1000, time: time ? time / 1000 : undefined })
  p.y = world.surface(p.s, p.x)
}
