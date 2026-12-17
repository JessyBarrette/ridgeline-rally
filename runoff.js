const { abs, min, max, sign, hypot } = Math

function blend(d, start, end) {
  const t = min(1, max(0, (d - start) / (end - start)))
  return t * t * (3 - 2 * t)
}

// The road ends at five metres. Let the outside wheels leave first, then
// progressively scrub speed. Low-speed traction stays high enough to get out.
export function shoulder(world, offset, speed) {
  const d = abs(offset)
  const coast = !world.desert && world.theme === 1 && offset > 0
  const outer = coast ? 9 : world.desert ? 19 : 13
  const loose = blend(d, 4, 7.5)
  const deep = blend(d, coast ? 6 : world.desert ? 11 : 8, outer)
  const fast = blend(abs(speed), 2, 20)
  return {
    grip: 1 - loose * (0.08 + fast * 0.14),
    drag: loose * (0.55 + fast * 3.6) + deep * fast * (5 + abs(speed) * 0.36),
    deep, outer,
  }
}

// Limit only outward motion. A driver steering back in has the full normal
// component available, even at the outer edge. No correction at rest.
export function runoffOffset(before, after, outer) {
  if (abs(after) <= abs(before) || abs(after) < outer - 3) return after
  const resistance = blend(abs(after), outer - 3, outer)
  return after - (after - before) * resistance
}

// Resolve an immovable obstacle along its local surface, leaving the
// tangential displacement intact. Limit depenetration after a jump.
export function deflect(x, s, oldX, oldS, X, S, radius, dt) {
  const dx = x - X, ds = s - S
  if (abs(dx) >= radius || abs(ds) >= radius) return
  const distance = hypot(dx, ds)
  if (distance >= radius) return
  const nx = distance ? dx / distance : 0
  const ns = distance ? ds / distance : -1
  const approach = max(0, (oldX - x) * nx + (oldS - s) * ns)
  const push = min(radius - distance, approach + 3 * dt)
  return { x: x + nx * push, s: s + ns * push, impact: approach / dt }
}
