import * as T from 'three'
import { relative } from './field.js'

import { colors } from './grid.js'
import { batch, panelsOf, loosen, dress } from './buggy.js'
import { numberPlate } from './shells.js'
import { vehicles } from './garage.js'

// Four batches replace the suspension, tread and cockpit detail at a distance.
function distantBuggy() {
  const group = new T.Group()
  const dark = new T.MeshStandardMaterial({ color: 0x15191e })
  const steel = new T.MeshStandardMaterial({ color: 0x717d85 })
  const paint = new T.MeshStandardMaterial()
  const lamp = new T.MeshBasicMaterial()
  const box = new T.BoxGeometry()
  function part(mat, x, y, z, w, h, d, geometry = box) {
    const mesh = new T.Mesh(geometry, mat)
    mesh.position.set(x, y, z)
    mesh.scale.set(w, h, d)
    group.add(mesh)
    return mesh
  }
  part(dark, 0, 0.69, 0, 1.56, 0.57, 3.6)
  part(paint, 0, 1, -0.12, 1.64, 0.38, 3.38)
  part(dark, 0, 1.41, 0.04, 1.38, 0.66, 1.57)
  part(paint, 0, 1.77, 0, 1.55, 0.09, 1.61)
  part(dark, 0, 1.5, 1.6, 2.02, 0.11, 0.43)
  part(paint, 0, 1.54, 1.83, 2.02, 0.055, 0.05)
  part(steel, 0, 0.43, 1.7, 1.36, 0.09, 0.19)
  const wheel = new T.CylinderGeometry(0.54, 0.54, 0.52, 16)
  for (const side of [-1, 1]) {
    part(lamp, side * 0.57, 1.1, 1.81, 0.46, 0.11, 0.06)
    part(steel, side * 0.66, 1.36, 1.49, 0.064, 0.51, 0.09)
    for (const z of [-1.23, 1.23]) {
      part(dark, side * 1.15, 0.54, z, 1, 1, 1, wheel).rotation.z = Math.PI / 2
      part(steel, side * 1.16, 0.54, z, 0.55, 1.02, 0.55, wheel).rotation.z = Math.PI / 2
    }
  }
  batch(group)
  return { group, paint, lamp }
}

// Reuse the player's batched geometry. Separate finishes keep local grime,
// brake lights and the dynamic reflection probe off the other cars.
export function rivals(scene, car, hud) {
  car.wheels.forEach(w => w.articulate())
  const low = distantBuggy()
  const models = Array.from({ length: colors.length - 1 }, (_, index) => {
    const far = low.group.clone()
    const paint = low.paint.clone(), lamp = low.lamp.clone()
    for (const node of far.children) {
      if (node.material === low.paint) node.material = paint
      if (node.material === low.lamp) node.material = lamp
    }
    far.visible = false
    scene.add(far)
    const root = car.root.clone()
    const panels = panelsOf(root)
    const materials = new Map()
    root.traverse(node => {
      if (!node.material) return
      const mat = node.material
      if (!materials.has(mat)) materials.set(mat, mat.clone())
      node.material = materials.get(mat)
    })
    // The field mixes all four bodies, each with its own race number.
    dress(root, vehicles[index % vehicles.length].id)
    materials.get(car.numberMat).map = numberPlate([12, 27, 3, 88, 41, 19, 64][index]).map
    const tires = car.wheels.map(w => root.children[car.root.children.indexOf(w.hub)].children[0])
    root.visible = false
    scene.add(root)
    const tag = document.createElement('span')
    tag.className = 'driver'
    hud.append(tag)
    return { root, tires, materials, tag, far, paint, lamp, panels }
  })
  const projected = new T.Vector3()
  return function draw(others, world, cam, s, x, dt, puff, quality, replay = false) {
    let closest = 42, engine
    const tags = []
    models.forEach(({ root, tires, materials, tag, far, paint, lamp, panels }, index) => {
      far.visible = false
      const p = others[index]
      root.visible = false
      tag.hidden = true
      if (!p || p.time || p.s - s > 155 || p.s - s < -45) return
      const [dx, dz, angle] = relative(world, s, x, p)
      const distance = Math.hypot(dx, dz)
      if (distance < closest) {
        closest = distance
        engine = { dx, distance, speed: p.speed }
      }
      const detail = distance < (quality === 'Ultra' ? 62 : quality === 'Performance' ? 16 : 36)
      const model = detail ? root : far
      model.visible = true
      model.position.set(x + dx, p.y, dz - s)
      model.rotation.set(p.pitch, -p.heading - angle, p.roll + 0.05 * p.damage * (p.id % 2 || -1), 'YXZ')
      if (!detail) {
        paint.color.set(p.color)
        lamp.color.setRGB(p.brake ? 6 : 1.3, 0.04, 0.006)
      } else {
        // A tailgater can sit between the chase lens and the player.
        // Keep its silhouette visible while preserving the driver's sightline.
        const behind = projected.set(x + dx, p.y, dz - s)
          .applyMatrix4(cam.matrixWorldInverse).z
        const obstructs = behind > -4.8 && behind < 0 && Math.abs(projected.x) < 2.1 && dz > 0
        for (const [source, material] of materials) {
          if (source.transparent) continue
          if (material.transparent === obstructs) continue
          material.transparent = obstructs
          material.depthWrite = !obstructs
          material.opacity = obstructs ? 0.16 : 1
          material.needsUpdate = true
        }
        materials.get(car.paint).color.set(p.color)
        materials.get(car.lamp).color.setRGB(p.brake ? 6 : 1.3, 0.04, 0.006)
        materials.get(car.halo).opacity = p.brake ? 1.4 : 0.36
        loosen(panels, p.damage)
        for (const tire of tires) tire.rotation.x = replay ? p.spin : tire.rotation.x - p.speed * dt * 1.92
      }
      if (replay) return
      if (distance < 70 && !world.space && p.speed * dt * 0.7 > Math.random() &&
          p.y < world.surface(p.s, p.x) + 0.4) puff(p.x, p.s, p.heading, p.brake, 0)
      if (distance > 85 || dz > -1) return
      projected.copy(model.position)
      projected.y += 2.35
      projected.project(cam)
      if (projected.z >= 1 || projected.z < -1 || Math.abs(projected.x) > 0.9 || Math.abs(projected.y) > 0.68) return
      if (tags.some(([x, y]) => Math.abs(projected.x - x) * innerWidth < 162 &&
          Math.abs(projected.y - y) * innerHeight < 48)) return
      tags.push([projected.x, projected.y])
      tag.hidden = false
      tag.style.left = (50 + projected.x * 50) + '%'
      tag.style.top = (50 - projected.y * 50) + '%'
      tag.style.borderColor = p.color
      if (tag.textContent !== p.name) tag.textContent = p.name
    })
    return engine
  }
}
