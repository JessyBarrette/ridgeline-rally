import * as T from 'three'
import { finishAt } from './surfaces.js'

// One instanced draw for both rear tires, including landing bursts.
export function createRoost(scene) {
  const capacity = 420
  const mesh = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshLambertMaterial(),
    capacity,
  )
  mesh.frustumCulled = false
  mesh.count = 0
  scene.add(mesh)
  const bits = Array.from({ length: capacity }, () => ({
    position: new T.Vector3(),
    velocity: new T.Vector3(),
    color: new T.Color(),
    life: 0,
  }))
  const dummy = new T.Object3D()
  let next = 0,
    budget = 0

  const water = new T.Color(0xc3d0d4), tinted = new T.Color()
  function spray(x, y, z, heading, speed, side, color, burst) {
    const bit = bits[next++ % capacity]
    const outward = side * (0.47 + Math.random() * (burst ? 5 : 3.3))
    const forward = speed * (Math.random() * 0.68 - 0.14) - Math.sign(speed) * (1 + Math.random() * 4)
    const lift = Math.min(1, Math.abs(speed) / 25)
    const c = Math.cos(heading),
      s = Math.sin(heading)
    bit.position.set(x + side * c * (Math.random() - 0.5) * 0.4, y + 0.13, z + 0.31 * Math.sign(speed))
    bit.velocity.set(
      forward * s + outward * c,
      1 + lift * (1.5 + Math.random() * 5),
      -forward * c + outward * s,
    )
    bit.size = 0.009 + Math.random() ** 3 * (burst ? 0.065 : 0.043)
    bit.life = 0.48 + Math.random() * 0.35
    bit.color.copy(color).multiplyScalar(0.18 + Math.random() * 1.45)
  }

  return {
    reset() {
      for (const bit of bits) bit.life = 0
      mesh.count = budget = 0
    },
    emit(dt, world, weather, x, s, heading, v, slip, burst) {
      if (world.space) return
      budget += dt * Math.min(510, Math.abs(v) * 9 + slip * 21)
      if (burst) budget += 75
      while (budget >= 1) {
        budget--
        const side = Math.random() < 0.5 ? -1 : 1
        const X = x + side * 1.15 * Math.cos(heading) - 1.27 * Math.sin(heading)
        const S = s - 1.27 * Math.cos(heading) - side * 1.15 * Math.sin(heading)
        const ground = finishAt(world, S, X, weather)
        if (Math.random() < ground.fragments)
          spray(X, world.surface(S, X), -S, heading, v, side, ground.color, burst)
      }
    },
    // Sheets of water thrown out to the side of one wheel.
    splash(world, x, s, heading, v, side, depth, color, pieces) {
      tinted.copy(water).lerp(color, 0.15)
      for (let i = 0; i < pieces * depth; i++) {
        spray(x, world.surface(s, x), -s, heading, v * 0.8, side, tinted, true)
        const drop = bits[(next - 1) % capacity]
        drop.velocity.y = 2 + Math.random() * 4.5 * depth
        drop.size = 0.015 + Math.random() ** 2 * 0.05
      }
    },
    update(dt, world) {
      let count = 0
      for (const bit of bits) {
        if (bit.life <= 0) continue
        bit.life -= dt
        bit.velocity.y -= 14 * dt
        bit.position.addScaledVector(bit.velocity, dt)
        const { x, y, z } = bit.position
        if (bit.velocity.y < 0 && y < world.surface(-z, x)) {
          bit.life = 0
          continue
        }
        const size = bit.size * Math.min(1, Math.max(0, bit.life * 7))
        dummy.position.copy(bit.position)
        dummy.scale.set(size, size * 0.74, size * 1.55)
        dummy.rotation.set(bit.life * 16, x, bit.life * 8)
        dummy.updateMatrix()
        mesh.setMatrixAt(count, dummy.matrix)
        mesh.setColorAt(count++, bit.color)
      }
      mesh.count = count
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    },
  }
}
