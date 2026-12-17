import * as T from 'three'
import { batch } from './buggy.js'

// Reuse one arch across all tracks. The orbital circuit starts straight.
export function startArch(scene) {
  const arch = new T.Group()
  scene.add(arch)
  const metal = new T.MeshStandardMaterial({ color: 0x17202c, roughness: 0.54 })
  const yellow = new T.MeshStandardMaterial({ color: 0xffce08 })
  const cube = new T.BoxGeometry()
  function box(material, x, y, z, w, h, d) {
    const mesh = new T.Mesh(cube, material)
    mesh.scale.set(w, h, d)
    mesh.position.set(x, y, z)
    arch.add(mesh)
    return mesh
  }
  for (const side of [-1, 1]) {
    const x = side * 5.85
    box(metal, x, 1.6, 0, 0.41, 8.5, 0.52)
    for (let i = 0; i < 5; i++) box(yellow, x, 0.52 * i, 0, 0.44, 0.24, 0.56)
    box(metal, x - side * 0.8, 4.31, 0, 0.18, 2.3, 0.26).rotation.z = side * 0.8
  }
  box(metal, 0, 5.45, 0, 12.46, 1.35, 0.56)
  box(yellow, 0, 6.16, 0, 12.5, 0.09, 0.61)
  box(metal, 0, 4.39, 0, 3.15, 0.86, 0.45)
  const canvas = document.createElement('canvas')
  canvas.width = 1536
  canvas.height = 160
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#101923'
  ctx.fillRect(0, 0, 1536, 160)
  ctx.fillStyle = '#ffda1a'
  ctx.translate(768, 80)
  ctx.transform(1, 0, -0.18, 1, 0, 0)
  ctx.font = '900 105px Arial'
  ctx.textAlign = 'center'
  ctx.fillText('RIDGELINE', -200, 39)
  ctx.fillStyle = 'white'
  ctx.fillText('RALLY', 290, 39)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      if ((i + j) % 2) ctx.fillRect(side * 633 + i * 34 - 68, j * 34 - 68, 34, 34)
    }
  }
  const banner = new T.CanvasTexture(canvas)
  banner.colorSpace = T.SRGBColorSpace
  banner.anisotropy = 8
  box(new T.MeshBasicMaterial({ map: banner }), 0, 5.45, 0.29, 12.4, 1.28, 0.02)
  const lamps = [-1, 0, 1].map(i => {
    const mat = new T.MeshBasicMaterial()
    const light = new T.Mesh(new T.CylinderGeometry(0.295, 0.295, 0.14, 24), mat)
    light.rotation.x = Math.PI / 2
    light.position.set(i * 0.95, 4.39, 0.25)
    arch.add(light)
    return mat
  })
  batch(arch)
  return (world, distance, signal, enabled, ready) => {
    arch.visible = enabled && distance < 60
    if (!arch.visible) return
    arch.position.set(world.center(32), world.height(32), -32)
    arch.rotation.y = -Math.atan(world.slope(32))
    arch.scale.x = world.space ? 1.52 : 1
    lamps.forEach(({color}, i) => {
      if (ready) color.setRGB(0.03, 4, 0.25)
      else if (signal > i) color.setRGB(5, 0.03, 0.006)
      else color.setHex(0x3e1918)
    })
  }
}

const position = new T.Vector3(), aim = new T.Vector3(), rotation = new T.Quaternion()
export function flyover(cam, world, amount) {
  // Start over the road and descend toward the actual selected chase view.
  const t = T.MathUtils.smoothstep(amount, 0, 1)
  const distance = -6 - amount * 2
  position.copy(cam.position)
  rotation.copy(cam.quaternion)
  cam.position.set(world.center(distance) + Math.sin(amount * Math.PI) * 2.8,
    world.height(distance) + 5 + amount * 15, -distance)
  const ahead = 10 - amount * 0.45
  cam.lookAt(aim.set(world.center(ahead), world.height(ahead) + 0.9, -ahead))
  cam.quaternion.slerp(rotation, 1 - t)
  cam.position.lerp(position, 1 - t)
}
