import * as T from 'three'
import { batch } from './buggy.js'

// The filming helicopter holds station ahead of the car, clear of the terrain.
export function helicopter(scene) {
  const craft = new T.Group()
  const shell = new T.MeshStandardMaterial({ color: 0xe8e6df, roughness: 0.4 })
  const trim = new T.MeshStandardMaterial({ color: 0xd8321f, roughness: 0.45 })
  const dark = new T.MeshStandardMaterial({ color: 0x14181d, roughness: 0.25, metalness: 0.4 })
  function part(geo, mat, x, y, z, parent = craft) {
    const mesh = new T.Mesh(geo, mat)
    mesh.position.set(x, y, z)
    parent.add(mesh)
    return mesh
  }
  const box = (mat, x, y, z, w, h, d, parent) => part(new T.BoxGeometry(w, h, d), mat, x, y, z, parent)
  part(new T.SphereGeometry(1, 16, 12), shell, 0, 0, 0).scale.set(0.95, 1.02, 1.75)
  part(new T.SphereGeometry(1, 16, 12), dark, 0, 0.12, -0.5).scale.set(0.87, 0.8, 1.42)
  part(new T.CylinderGeometry(0.15, 0.36, 4.1, 10), shell, 0, 0.3, 3.4).rotation.x = Math.PI / 2
  box(trim, 0, 0.95, 5.3, 0.1, 1.5, 0.7).rotation.x = 0.3
  box(trim, 0, 0.35, 4.9, 1.7, 0.07, 0.42)
  box(trim, 0, -0.12, 0.2, 1.96, 0.16, 1.9)
  box(dark, 0, 1.15, 0.2, 0.5, 0.42, 1)
  for (const side of [-1, 1]) {
    part(new T.CylinderGeometry(0.05, 0.05, 3.2, 6), dark, side * 0.85, -1.4, 0).rotation.x = Math.PI / 2
    for (const z of [-0.7, 0.8]) box(dark, side * 0.72, -1.05, z, 0.06, 0.75, 0.06).rotation.z = side * 0.35
  }
  part(new T.SphereGeometry(0.27, 10, 8), dark, 0, -1, -1.1)
  batch(craft)
  const main = new T.Group(), tail = new T.Group()
  main.position.set(0, 1.5, 0.2)
  tail.position.set(0.16, 0.95, 5.5)
  craft.add(main, tail)
  box(dark, 0, 0, 0, 9.4, 0.04, 0.27, main)
  box(dark, 0, 0, 0, 0.27, 0.04, 9.4, main)
  box(dark, 0, 0, 0, 0.03, 1.5, 0.13, tail)
  batch(main)
  batch(tail)
  scene.add(craft)
  const goal = new T.Vector3(), from = new T.Vector3()
  let current
  return (world, s, dt) => {
    craft.visible = !world.space && !world.free
    if (!craft.visible) return
    const now = performance.now() * 0.001
    // Fly lower and to one side so the timer stays clear; above the city bridges.
    const city = world.theme === 3
    const ahead = s + 72, offset = (city ? 6 : 19) + (city ? 2 : 5) * Math.sin(now * 0.17)
    const x = world.center(ahead) + offset
    goal.set(x, Math.max(world.height(ahead), world.height(s), world.surface(ahead, x)) + (city ? 21 : 11) + Math.sin(now * 0.6), -ahead)
    // Jump straight to the new place after a restart, stage change or seek.
    if (current !== world || craft.position.distanceTo(goal) > 120) craft.position.copy(goal)
    current = world
    from.copy(craft.position)
    craft.position.lerp(goal, 1 - Math.exp(-dt * 1.6))
    const bank = dt ? T.MathUtils.clamp((craft.position.x - from.x) / dt * 0.02, -0.3, 0.3) : 0
    craft.rotation.set(-0.09, 0.5 * Math.sin(now * 0.11), craft.rotation.z + (-bank - craft.rotation.z) * Math.min(1, dt * 2), 'YXZ')
    main.rotation.y = now * 31 % (2 * Math.PI)
    tail.rotation.x = now * 47 % (2 * Math.PI)
  }
}
