import * as T from 'three'

const { sin, cos, floor, abs, max } = Math
const size = 96, steps = 80

// Each cell has its own rounded knoll and a smaller cross-ridge. Both taper
// to zero before the cell edge, so the same surface works in every direction.
function mound(x, s, width, depth) {
  const r = max(0, 1 - (x / width) ** 2 - (s / depth) ** 2)
  return r * r
}

function meadowHeight(s, x) {
  const i = floor((x + 60) / 120), j = floor((s + 12) / 176)
  const u = x - i * 120, v = s - j * 176
  const a = sin(i * 72.17 + j * 19.43), b = sin(i * 34.81 - j * 68.71)
  const hill = mound(u - 20 * a, v - 69 - 13 * b, 29 + b * 6, 26 + a * 5)
  const ridge = mound(u + 24 - 6 * b, v - 18 - 4 * a, 20, 13)
  const lip = mound(u - 30 + 4 * b, v - 132 - 6 * a, 14, 23)
  const valley = mound(u - 30, v - 24, 24, 22)
  return (10 + 3 * b) * hill + (5 + a) * ridge + (5 - 2 * b) * lip - 3 * valley +
    2.8 * sin(x / 36 + s / 57) + 1.7 * sin(s / 21 - x / 45) + 0.36 * sin(x / 6 + s / 7)
}

// Sample the same diagonal as the rendered PlaneGeometry.
export function fieldHeight(s, x) {
  const step = size / steps
  const i = floor(x / step), j = floor(s / step)
  const u = x / step - i, t = s / step - j
  const X = i * step, S = j * step
  const a = meadowHeight(S, X), b = meadowHeight(S + step, X + step)
  return u > t
    ? a * (1 - u) + b * t + meadowHeight(S, X + step) * (u - t)
    : a * (1 - t) + b * u + meadowHeight(S + step, X) * (t - u)
}

export function meadow(scene, soil, grass) {
  const tiles = new Map()
  const plane = new T.PlaneGeometry(size, size, steps, steps).rotateX(-Math.PI / 2)
  const patch = new T.Color(), straw = new T.Color(0xeac797), green = new T.Color(0xa7b987)
  soil.vertexColors = true
  function tile(i, j) {
    let seed = (i * 92821 + j * 68917 + 3109) >>> 0
    const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
    const ground = plane.clone()
    const points = ground.attributes.position
    const colors = [], blades = [], uv = [], indices = []
    for (let k = 0; k < points.count; k++) {
      const x = points.getX(k) + i * size, s = -points.getZ(k) + j * size
      const h = meadowHeight(s, x)
      points.setXYZ(k, x, h, -s)
      const patchiness = sin(x / 5 + cos(s / 9)) * cos(s / 3 + x / 8)
      const dry = T.MathUtils.smoothstep(h + 3 * patchiness + 1.7 * sin(x / 12) * cos(s / 9), 0, 9)
      patch.copy(green).lerp(straw, dry)
      colors.push(patch.r, patch.g, patch.b)
      if (random() > (0.47 + 0.55 * patchiness) * (1 - dry)) continue
      const X = x + random() - 0.5, Z = -s + random() - 0.5
      const y = fieldHeight(-Z, X) - 0.06
      const r = 0.16 + random() * 0.26
      for (const angle of [k, k + Math.PI / 2]) {
        const base = blades.length / 3
        for (const v of [0, 1]) for (const u of [-1, 1]) {
          blades.push(X + u * r * cos(angle), y + r * v, Z + u * r * sin(angle))
          uv.push((u + 1) / 2, v)
        }
        indices.push(base, base + 1, base + 2, base + 2, base + 1, base + 3)
      }
    }
    ground.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    for (let k = 0; k < points.count; k++) {
      ground.attributes.uv.setXY(k, points.getX(k) / 5, -points.getZ(k) / 5)
    }
    ground.computeVertexNormals()
    const mesh = new T.Mesh(ground, soil)
    mesh.receiveShadow = true
    const tufts = new T.BufferGeometry()
    tufts.setAttribute('position', new T.Float32BufferAttribute(blades, 3))
    tufts.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    tufts.setIndex(indices)
    tufts.computeVertexNormals()
    const clump = new T.Mesh(tufts, grass)
    clump.receiveShadow = true
    mesh.add(clump)
    scene.add(mesh)
    return mesh
  }
  function remove(key, mesh) {
    scene.remove(mesh)
    mesh.geometry.dispose()
    mesh.children[0].geometry.dispose()
    tiles.delete(key)
  }
  let lastI, lastJ
  return {
    update(s, x) {
      const I = Math.round(x / size), J = Math.round(s / size)
      if (lastI === I && lastJ === J) return
      lastI = I
      lastJ = J
      const visible = new Set()
      for (let i = I - 3; i <= I + 3; i++) {
        for (let j = J - 3; j <= J + 3; j++) {
          const key = `${i}:${j}`
          visible.add(key)
          if (!tiles.has(key)) tiles.set(key, tile(i, j))
        }
      }
      for (const [key, mesh] of tiles) if (!visible.has(key)) remove(key, mesh)
    },
    dispose() {
      for (const [key, mesh] of tiles) remove(key, mesh)
      plane.dispose()
    },
  }
}

// Use the same effective gravity for takeoff, predicted airtime and landing.
export const jumpGravity = 15

// A crest loses contact when following its downward curvature would require
// more than gravity. Sample a wheelbase either side to filter out small ruts.
export function launch(world, s, x, ds, dx, y, ramp) {
  const speed = Math.hypot(ds, dx)
  if (speed < 9) return
  const profile = (t) => world.free || world.space
    ? world.surface(s + ds * t, x + dx * t)
    : world.height(s + ds * t)
  const dt = 2.6 / speed
  const here = profile(0), behind = profile(-dt), ahead = profile(dt)
  if (!ramp && (2 * here - behind - ahead) / (dt * dt) <= jumpGravity) return
  const tangent = (ahead - behind) / (2 * dt)
  const approach = (here - behind) / dt
  // Don't convert a steep uphill approach into a long, high ballistic arc.
  // If the ground is still climbing faster, wait until nearer the crest.
  const vy = Math.min(6.5, ramp ? approach : tangent)
  let duration = 0.05, gap = 0
  for (; duration < 7; duration += 0.025) {
    const clearance = here + duration * (vy - jumpGravity * duration / 2) - profile(duration)
    if (clearance < -0.01) break
    gap = Math.max(gap, clearance)
  }
  if (gap < (ramp ? 0.035 : 0.13)) return
  return { time: 0, y, vy, duration, ds, dx }
}
