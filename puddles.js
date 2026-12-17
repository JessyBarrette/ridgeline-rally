const { hypot, sin, floor, abs } = Math
const ease = (x, a, b) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
export const visible = 6

// Standing water lies at fixed spots. The road shader, the player and the AI
// all read this list, so what looks deep is deep.
export function puddles(stage, length, jumps, center, { narrow = false, frozen = () => false } = {}) {
  const hash = n => {
    const v = sin(n * 91.17 + stage * 13.7) * 43758.5453
    return v - floor(v)
  }
  const pools = []
  for (let i = 0; 80 + i * 38 < length - 40; i++) {
    const s = 80 + i * 38 + hash(i) * 14
    // Leave room to line up and land every jump.
    if (jumps.some(lip => s > lip - 40 && s < lip + 65)) continue
    // Snow would hide the water.
    if (frozen(s)) continue
    const side = hash(i + 0.2) < 0.5 ? -1 : 1
    pools.push({ s, x: center(s) + side * (narrow ? 1.2 : 1.5 + hash(i + 0.4) * 1.5),
      across: 1.1 + hash(i + 0.6) * 0.7, along: 2.6 + hash(i + 0.8) * 2.2 })
  }
  const fill = wet => ease(wet, 0.3, 1)
  return {
    pools, fill,
    depth(s, x, wet) {
      const level = fill(wet || 0)
      if (!level) return 0
      let deepest = 0
      for (const p of pools) {
        if (abs(p.s - s) > 5) continue
        const d = hypot((x - p.x) / p.across, (s - p.s) / p.along) / level
        deepest = Math.max(deepest, level * (1 - ease(d, 0.6, 1)))
      }
      return deepest
    },
    // The next few pools as vec4(x, z, across, along) for the road shader.
    fillUniform(vectors, s) {
      const first = pools.findIndex(p => p.s > s - 25)
      vectors.forEach((v, i) => {
        const p = first < 0 ? null : pools[first + i]
        if (p) v.set(p.x, -p.s, p.across, p.along)
        else v.set(0, 1e6, 1, 1)
      })
    },
  }
}

// Drag in m/s² from driving through water of this depth.
export const waterDrag = (depth, speed) => depth * Math.min(9, speed * 0.28)
