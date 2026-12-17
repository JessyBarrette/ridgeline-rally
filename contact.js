import { relative } from './field.js'

const { abs, sin, cos, max, min } = Math
const halfWidth = 1.39, halfLength = 2.02

// Axes in the first car's local road frame (+x right, +s forward).
function axes(angle) {
  const c = cos(angle), f = sin(angle)
  return [[c, -f], [f, c]]
}
function extent(basis, x, s) {
  return halfWidth * abs(x * basis[0][0] + s * basis[0][1]) +
    halfLength * abs(x * basis[1][0] + s * basis[1][1])
}

// Body damage accumulates from hard hits only; light taps and paint trades
// leave the car intact. Impacts below 4 m/s closing wear nothing.
export function wear(p, impact) {
  if (impact > 4) p.damage = min(1, p.damage + (impact - 4) / 60)
}

// Test both oriented footprints. Use the shallowest penetration as the
// contact normal, so a door rub doesn't act like a rear-end collision.
export function contact(world, a, b) {
  if (a.out || b.out || a.time || b.time || abs(a.s - b.s) > 6) return
  const [dx, dz, bend] = relative(world, a.s, a.x, b)
  if (abs(dx) > 5 || abs(dz) > 5) return
  const rise = (a.y - b.y) + 0.5 * (
    (dx * sin(a.heading) - dz * cos(a.heading)) * Math.tan(a.pitch) +
    (dx * sin(b.heading + bend) - dz * cos(b.heading + bend)) * Math.tan(b.pitch))
  if (abs(rise) > 1.75) return
  const A = axes(a.heading), B = axes(b.heading + bend)
  let depth = Infinity, nx, ns
  for (const [x, s] of [...A, ...B]) {
    const gap = dx * x - dz * s
    const overlap = extent(A, x, s) + extent(B, x, s) - abs(gap)
    if (overlap <= 0) return
    if (overlap < depth) {
      depth = overlap
      nx = gap < 0 ? -x : x
      ns = gap < 0 ? -s : s
    }
  }
  function normal(basis) {
    return basis.map(([x, s]) => x * nx + s * ns)
  }
  const [rightA, forwardA] = normal(A), [rightB, forwardB] = normal(B)
  const closing = max(0, a.speed * forwardA + (a.shove + a.slide) * rightA
    - b.speed * forwardB - (b.shove + b.slide) * rightB)
  // Equal masses, low restitution. Keep the tangential component intact.
  const impulse = closing * 0.58
  function push(p, sign, right, forward, angle) {
    const distance = sign * (depth + 0.002) / 2
    p.x += distance * (nx * cos(angle) - ns * sin(angle))
    p.s = max(0, p.s + distance * (nx * sin(angle) + ns * cos(angle)))
    p.speed = max(-10, min(world.space ? 94 : 69, p.speed + sign * impulse * forward))
    p.shove = max(-18, min(18, p.shove + sign * impulse * right))
    p.impact = max(p.impact, closing)
    wear(p, closing)
    p.touched = true
  }
  push(a, -1, rightA, forwardA, 0)
  push(b, 1, rightB, forwardB, bend)
  return closing
}
