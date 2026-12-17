import { Color } from 'three'

// Pickup per metre, maximum coverage, airborne dust, loose fragments and track tint.
function finish(color, pickup, limit, plume, fragments, track) {
  return { color: new Color(color), pickup, limit, plume, fragments, track: new Color(track) }
}
const pavement = finish(0xbfc6cb, 0, 0, 0, 0, 0x15181c)
const grass = finish(0x84934a, 0, 0, 0, 0.08, 0x36452a)
const stone = finish(0xa18f77, 0.00065, 0.19, 0.65, 0.7, 0x554a40)
const clay = finish(0x71452c, 0.0048, 0.86, 0.31, 1, 0x36251c)
const beach = finish(0xd8b377, 0.0014, 0.35, 0.95, 0.6, 0x997343)
const dampSand = finish(0xa58356, 0.0024, 0.51, 0.18, 0.62, 0x705338)
const snow = finish(0xdfe9f2, 0.0036, 0.63, 1, 1, 0x738da4)
const frozen = finish(0xcee5ff, 0, 0, 0.04, 0, 0x769cb6)

// Grip limits acceleration and steering. Rear bite controls slide recovery;
// drag is rolling resistance in m/s², independent of the brakes.
const asphalt = { grip: 1, bite: 1.12, drag: 0.75, brake: 1 }
const gravel = { grip: 0.91, bite: 1, drag: 1.05, brake: 0.96 }
const mud = { grip: 0.77, bite: 0.84, drag: 2.25, brake: 0.88 }
const sand = { grip: 0.73, bite: 0.91, drag: 2.7, brake: 0.97 }
const packedSand = { grip: 0.85, bite: 1, drag: 1.8, brake: 1 }
const powder = { grip: 0.67, bite: 0.76, drag: 2.1, brake: 0.83 }
const ice = { grip: 0.46, bite: 0.54, drag: 0.36, brake: 0.65 }

function groundAt(world, s, wet) {
  if (world.winter && Math.sin(s * 0.046 - 2) > 0.82) return ice
  if (world.snowAt(s) > 0.5) return powder
  if (world.theme === 3) return asphalt
  if (world.theme === 1) return wet ? packedSand : sand
  if (world.theme === 2 || wet) return mud
  return gravel
}
export function surfaceAt(world, s, weather) {
  const wet = Number(weather.wet || 0)
  if (wet === 0 || wet === 1) return groundAt(world, s, wet)
  const dry = groundAt(world, s, 0), soaked = groundAt(world, s, 1)
  if (dry === soaked) return dry
  const mix = key => dry[key] + (soaked[key] - dry[key]) * wet
  return { grip: mix('grip'), bite: mix('bite'), drag: mix('drag'), brake: mix('brake'), sandy: dry === sand }
}

export function finishAt(world, s, x, weather) {
  if (world.space) return pavement
  const ground = groundAt(world, s, weather.wet > 0.5)
  if (ground === ice) return frozen
  if (ground === powder) return snow
  if (ground === asphalt) return pavement
  if (ground === packedSand) return dampSand
  if (ground === sand) return beach
  if (ground === mud) return clay
  if (world.free || Math.abs(x - world.center(s)) > 5) return grass
  return stone
}

// Replace residue gradually rather than recoloring old splashes on contact.
export function coat(layer, finish, distance, dt, raining, tire) {
  const scale = tire ? 6 : 1
  const wash = raining * dt * 0.17 + distance * (finish.pickup ? 0.00045 : 0.006)
  const remaining = layer.amount.value * Math.exp(-wash * scale)
  const add = finish.pickup * distance * scale
  const fresh = Math.min(add, finish.limit)
  const total = remaining + fresh
  if (fresh) layer.color.value.lerp(finish.color, fresh / total)
  layer.amount.value = Math.min(total, Math.max(remaining, finish.limit))
}

const kinds = new Map([[asphalt, 'tarmac'], [gravel, 'gravel'], [mud, 'mud'], [sand, 'sand'],
  [packedSand, 'sand'], [powder, 'snow'], [ice, 'ice']])
// What the fitted tyre and chassis make of the ground, blended as it soaks.
export function tyreGrip(world, s, weather, spec) {
  const on = wet => {
    const kind = kinds.get(groundAt(world, s, wet))
    return spec.tyre[kind] * (kind === 'tarmac' || kind === 'ice' ? 1 : spec.loose)
  }
  const wet = Number(weather.wet || 0), dry = on(0)
  return wet ? dry + (on(1) - dry) * wet : dry
}

export function weatherGrip(surface, weather) {
  if (surface.sandy || weather.wet && surface === packedSand) return 1
  if (weather.name === 'Snowstorm' && (surface === powder || surface === ice)) return Math.max(0.9, weather.grip)
  return weather.grip
}
