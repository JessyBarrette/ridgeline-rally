import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

function solid(parts) {
  const list = parts.map(([geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0]) => {
    const g = geo.index ? geo.toNonIndexed() : geo
    g.deleteAttribute('uv')
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z)
    const c = new T.Color(color), n = g.attributes.position.count
    g.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 3).map((_, i) => c.toArray()[i % 3]), 3))
    return g
  })
  return mergeGeometries(list)
}
const box = (w, h, d) => new T.BoxGeometry(w, h, d)
const tube = (top, base, h) => new T.CylinderGeometry(top, base, h, 12)

// Built around each object's centre so it can tumble. half is the standing
// centre height, rest the lying one, drag the share of speed a hit costs.
const kinds = {
  cone: { half: 0.36, rest: 0.2, radius: 0.2, drag: 0.004, fling: 1.15, shape: () => solid([
    [box(0.46, 0.05, 0.46), 0x22252a, 0, -0.335], [tube(0.035, 0.18, 0.66), 0xff5a14], [tube(0.087, 0.123, 0.15), 0xf4f1e8, 0, 0.04]]) },
  barrel: { half: 0.45, rest: 0.3, radius: 0.31, drag: 0.03, fling: 0.8, shape: () => solid([
    [tube(0.29, 0.29, 0.88), 0xd23a22], [tube(0.296, 0.296, 0.24), 0xf1ede2], [tube(0.31, 0.31, 0.04), 0x8f2818, 0, 0.42], [tube(0.31, 0.31, 0.04), 0x8f2818, 0, -0.42]]) },
  bale: { half: 0.32, rest: 0.3, radius: 0.52, drag: 0.055, fling: 0.45, shape: () => solid([
    [box(1.1, 0.6, 0.6), 0xc9a24a], [box(0.05, 0.62, 0.62), 0x6b4a22, -0.27], [box(0.05, 0.62, 0.62), 0x6b4a22, 0.27], [box(1.12, 0.1, 0.5), 0xe0bd66, 0, 0.27]]) },
  crate: { half: 0.36, rest: 0.34, radius: 0.4, drag: 0.03, fling: 0.75, shape: () => solid([
    [box(0.66, 0.66, 0.66), 0x8a6136], ...[-1, 1].flatMap(a => [-1, 1].flatMap(b => [
      [box(0.72, 0.09, 0.09), 0xb98a52, 0, a * 0.32, b * 0.32], [box(0.09, 0.72, 0.09), 0xb98a52, a * 0.32, 0, b * 0.32],
      [box(0.09, 0.09, 0.72), 0xb98a52, a * 0.32, b * 0.32, 0]]))]) },
}
const mixes = { 0: ['bale', 'fence'], 1: ['barrel', 'fence', 'crate'], 2: ['crate', 'barrel'], 3: ['cone', 'barrel', 'cone'],
  4: ['cone', 'bale'], 6: ['barrel', 'crate'], 7: ['bale', 'cone', 'fence'] }

// Loose objects along the verge, outside the racing lines. Positions come from
// their own hash so the rest of the scenery stays exactly where it was.
export function clutter({ stage, length, jumps, city, trial, center, slope }) {
  const mix = mixes[stage]
  const material = {}, shape = {}
  for (const kind of new Set(mix)) if (kinds[kind]) {
    material[kind] = new T.MeshLambertMaterial({ vertexColors: true })
    shape[kind] = kinds[kind].shape()
  }
  const planks = new T.MeshLambertMaterial({ color: 0x9c7a50 }), unit = box(1, 1, 1)
  const hash = n => {
    const v = Math.sin(n * 127.1 + stage * 311.7) * 43758.5453
    return v - Math.floor(v)
  }
  const inner = city ? 4.45 : trial ? 4.5 : 5.9
  function* spots(start) {
    for (let j = 0; j < 4; j++) {
      const n = start / 25 + j, s = start + j * 25 + 4 + hash(n) * 8
      if (s < 60 || s > length - 25 || jumps.some(lip => s > lip - 24 && s < lip + 14)) continue
      const side = hash(n + 0.3) < 0.5 ? -1 : 1, kind = mix[Math.floor(hash(n + 0.6) * mix.length)]
      const count = kind === 'fence' ? 5 : kind === 'cone' ? 6 : 3 + Math.floor(hash(n + 0.8) * 3)
      for (let i = 0; i < count; i++) yield { kind, side, n, i,
        s: s + i * (kind === 'fence' ? 2.5 : kind === 'cone' ? 1.7 : 1.15) }
    }
  }
  return {
    section(start, surface, prop, put) {
      for (const { kind, side, s, n, i } of spots(start)) {
        if (s >= start + 100) continue
        const turn = -Math.atan(slope(s))
        if (kind === 'fence') {
          const x = center(s) + side * (inner + 0.5), y = surface(s, x)
          const item = prop(s, x, y, 1.1, 0.85)
          item.drag = 0.03
          for (const d of [-1.1, 1.1]) put(unit, planks, x + Math.sin(turn) * d, y + 0.45, -s + Math.cos(turn) * d, 0.1, 1.25, 0.1, 0, turn, 0, item)
          for (let k = 0; k < 2; k++) put(unit, planks, x, y + 0.5 + k * 0.38, -s, 0.05, 0.16, 2.45, 0, turn, 0, item, k + 1)
          continue
        }
        const k = kinds[kind]
        const x = center(s) + side * (inner + (city ? 0.35 : 1.1) * hash(n + i * 0.17)), y = surface(s, x)
        const item = prop(s, x, y, k.half * 2, k.radius)
        Object.assign(item, { drag: k.drag, loose: k, seed: hash(n + i * 0.37) })
        put(shape[kind], material[kind], x, y + k.half - 0.03, -s, 1, 1, 1, 0, kind === 'cone' ? turn : turn + Math.PI / 2 + (item.seed - 0.5) * 0.9, 0, item)
      }
    },
    dispose() {
      for (const kind in shape) {
        shape[kind].dispose()
        material[kind].dispose()
      }
      planks.dispose()
      unit.dispose()
    },
  }
}

// Where a struck object is after t seconds: a hop, two bounces and a roll to
// rest. A pure function of time, so replays can run it in either direction.
export const settleTime = 2.4
// side is +1 when the object was right of the car's centre line.
export function tumble({ loose, seed }, speed, t, side = 1) {
  const u = Math.min(1, t / settleTime), ease = 1 - (1 - u) ** 3
  const pace = Math.min(26, speed) * loose.fling
  const hop = Math.min(2.6, 0.25 + pace * 0.11)
  // Bounce heights fall away over three shrinking arcs.
  let height = 0
  for (const [from, to, size] of [[0, 0.4, 1], [0.4, 0.66, 0.32], [0.66, 0.82, 0.08]]) {
    if (u >= from && u < to) height = hop * size * 4 * ((u - from) / (to - from)) * (1 - (u - from) / (to - from))
  }
  return { ahead: pace * 0.62 * ease, aside: side * (1.2 + pace * (0.35 + 0.35 * seed)) * ease, height,
    // Finish on a whole quarter turn, lying on its side.
    roll: (Math.PI / 2) * (1 + 2 * Math.round(Math.min(3, pace * 0.14))) * ease, yaw: (seed - 0.5) * 5 * ease }
}
