import * as T from 'three'
import { relative } from './field.js'

const version = 1, size = 6, rate = 10
const key = stage => 'ridgeline.ghost.' + stage
const scale = [100, 100, 100, 1000, 1000, 1000]

// A run is a flat list of rounded poses, ten a second: about 4 KB per 10 s.
export class Recording {
  constructor(data = []) { this.data = data }
  get length() { return this.data.length / size }
  get next() { return this.length / rate }
  add(pose) { pose.forEach((n, i) => this.data.push(Math.round(n * scale[i]))) }
  at(index, part) { return this.data[index * size + part] / scale[part] }
  sample(time) {
    const last = this.length - 1
    if (last < 1) return null
    const at = Math.min(last, Math.max(0, time * rate)), i = Math.min(last - 1, Math.floor(at)), t = at - i
    const [s, x, y, heading, pitch, roll] = Array.from({ length: size }, (_, part) =>
      this.at(i, part) + (this.at(i + 1, part) - this.at(i, part)) * t)
    return { s, x, y, heading, pitch, roll }
  }
  // When the ghost first reached this distance.
  timeAt(s) {
    let low = 0, high = this.length - 1
    if (high < 1 || s > this.at(high, 0)) return null
    while (low < high) {
      const mid = (low + high) >> 1
      if (this.at(mid, 0) < s) low = mid + 1
      else high = mid
    }
    if (!low) return 0
    const a = this.at(low - 1, 0), b = this.at(low, 0)
    return (low - 1 + (b > a ? (s - a) / (b - a) : 0)) / rate
  }
}

export function loadGhost(stage, storage = localStorage) {
  try {
    const saved = JSON.parse(storage.getItem(key(stage)))
    if (saved?.version === version && saved.data.length >= 2 * size && saved.data.length % size === 0 &&
        saved.data.every(Number.isFinite)) return new Recording(saved.data)
  } catch { /* an unreadable ghost is just skipped */ }
  return null
}
export function saveGhost(stage, run, storage = localStorage) {
  try { storage.setItem(key(stage), JSON.stringify({ version, data: run.data })) } catch { /* storage full or blocked */ }
}

export function ghostCar(scene, car) {
  const material = new T.MeshBasicMaterial({ color: 0x9fe4ff, transparent: true, opacity: 0.2, depthWrite: false })
  const root = car.root.clone()
  const sprites = []
  root.traverse(node => {
    if (node.isSprite) sprites.push(node)
    if (!node.isMesh) return
    node.material = material
    node.castShadow = node.receiveShadow = false
  })
  sprites.forEach(sprite => sprite.removeFromParent())
  root.visible = false
  scene.add(root)
  return (world, s, x, pose) => {
    root.visible = !!pose && Math.abs(pose.s - s) < 150
    if (!root.visible) return
    const [dx, dz, angle] = relative(world, s, x, pose)
    root.position.set(x + dx, pose.y, dz - s)
    root.rotation.set(pose.pitch, -pose.heading - angle, pose.roll, 'YXZ')
    // Fade out on top of the player so it never hides the road.
    material.opacity = 0.2 * Math.min(1, Math.max(0, (Math.hypot(dx, dz) - 1.5) / 5))
  }
}
