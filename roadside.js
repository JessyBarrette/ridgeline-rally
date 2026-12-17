import * as T from 'three'
import { tumble, settleTime } from './clutter.js'

// Keep each prop's original instance matrices. Impacts move only those
// instances, so whole groves and rows of signs still share draw calls.
export function roadside(chunks, surface) {
  const impacts = new Map()
  const pivot = new T.Matrix4(), transform = new T.Matrix4(), rotation = new T.Matrix4()
  const axis = new T.Vector3(), position = new T.Vector3()
  const up = new T.Vector3(0, 1, 0), normal = new T.Vector3()
  const tilt = new T.Quaternion(), flat = new T.Quaternion()

  function pose(prop, hit, elapsed) {
    const { x, y, s, tree, parts } = prop
    const { dx, ds, speed, side } = hit
    if (prop.loose) {
      const move = tumble(prop, speed, elapsed, side)
      const X = x + move.ahead * dx + move.aside * ds, S = s + move.ahead * ds - move.aside * dx
      const u = Math.min(1, elapsed / 0.3), { half, rest } = prop.loose
      for (const { bin, index } of parts) {
        axis.set(-ds, 0, -dx)
        transform.copy(bin.arr[index]).setPosition(0, 0, 0)
        transform.premultiply(rotation.makeRotationY(move.yaw)).premultiply(rotation.makeRotationAxis(axis, move.roll))
        transform.setPosition(X, surface(S, X) + half + (rest - half) * u + move.height, -S)
        bin.mesh.setMatrixAt(index, transform)
        bin.mesh.instanceMatrix.needsUpdate = true
      }
      prop.settled = elapsed >= settleTime
      return
    }
    const t = Math.min(1, elapsed / (tree ? 0.72 : 0.32))
    const reach = tree ? prop.height * 0.72 : 0.9
    const rise = surface(s + ds * reach, x + dx * reach) - y
    const angle = Math.PI / 2 - Math.atan2(rise, reach)
    axis.set(-ds, 0, -dx)
    const split = tree ? 0.23 : 0
    pivot.makeTranslation(x, y + split + t * (tree ? -0.08 : 0.06), -s)
      .multiply(transform.makeRotationAxis(axis, angle * (tree ? t * (0.4 + 0.6 * t) : t * (2 - t))))
      .multiply(transform.makeTranslation(-x, -y - split, s))

    for (const { bin, index, panel } of parts) {
      const original = bin.arr[index]
      if (panel) {
        // A detached board keeps some forward momentum and lands face up.
        position.setFromMatrixPosition(original)
        const u = Math.min(1, elapsed / (0.54 + panel * 0.07))
        const distance = (1.2 + Math.min(5, speed * 0.15) + panel * 0.65) * u
        const scatter = (panel % 2 ? -1 : 1) * (0.55 + panel * 0.35) * u
        const X = position.x + distance * dx + scatter * ds
        const S = -position.z + distance * ds - scatter * dx
        const Y = T.MathUtils.lerp(position.y, surface(S, X) + 0.055, u) + 3.6 * u * (1 - u)
        transform.copy(original).setPosition(0, 0, 0)
        transform.premultiply(rotation.makeRotationY(-Math.atan2(original.elements[8], original.elements[10]) * u))
        transform.premultiply(rotation.makeRotationX((speed > 12 ? 1.5 : -0.5) * Math.PI * u))
        transform.premultiply(rotation.makeRotationY(scatter * 2))
        normal.set(surface(S, X - 0.4) - surface(S, X + 0.4), 0.8,
          surface(S + 0.4, X) - surface(S - 0.4, X)).normalize()
        tilt.setFromUnitVectors(up, normal).slerp(flat, 1 - u)
        transform.premultiply(rotation.makeRotationFromQuaternion(tilt)).setPosition(X, Y, -S)
      } else {
        transform.multiplyMatrices(pivot, original)
      }
      bin.mesh.setMatrixAt(index, transform)
      bin.mesh.instanceMatrix.needsUpdate = true
    }
    prop.settled = elapsed >= 1
  }

  return {
    strike(s, x, bottom, heading, dx, ds, speed, time) {
      if (speed < 0.4) return 0
      const c = Math.cos(heading), f = Math.sin(heading)
      const length = Math.hypot(dx, ds)
      if (!length) return 0
      let impact = 0
      for (const [start, chunk] of chunks) {
        if (s < start - 4 || s > start + 104) continue
        for (const prop of chunk.props) {
          const a = prop.x - x, b = prop.s - s
          if (Math.abs(b) > 3 || impacts.has(prop.id)) continue
          if (bottom > prop.y + prop.height || bottom + 1.9 < prop.y) continue
          if (Math.abs(a * c - b * f) > 1.34 + prop.radius ||
              Math.abs(a * f + b * c) > 1.8 + prop.radius) continue
          impacts.set(prop.id, { time, speed, dx: dx / length, ds: ds / length, side: a * c - b * f < 0 ? -1 : 1 })
          impact = Math.max(impact, prop.drag ?? (prop.tree ? 0.095 : 0.018))
        }
      }
      return impact
    },
    update(time, replay = false) {
      if (!impacts.size) return
      for (const chunk of chunks.values()) for (const prop of chunk.props) {
        const hit = impacts.get(prop.id)
        if (hit && (replay || !prop.settled)) pose(prop, hit, Math.max(0, time - hit.time))
      }
    },
    reset() {
      for (const chunk of chunks.values()) for (const prop of chunk.props) {
        if (!impacts.has(prop.id)) continue
        for (const { bin, index } of prop.parts) {
          bin.mesh.setMatrixAt(index, bin.arr[index])
          bin.mesh.instanceMatrix.needsUpdate = true
        }
        prop.settled = false
      }
      impacts.clear()
    },
  }
}
