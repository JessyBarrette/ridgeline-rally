import * as T from 'three'

// A turntable for the garage menu. It borrows the player's car, so what you
// see is exactly what races, and hands it back on close.
export function showroom(car, world, cam) {
  const scene = new T.Scene()
  scene.background = new T.Color(0x11161d)
  const floor = new T.Mesh(new T.CircleGeometry(60, 48), new T.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.55, metalness: 0.2 }))
  floor.rotation.x = -Math.PI / 2
  const stand = new T.Mesh(new T.CylinderGeometry(3.1, 3.2, 0.12, 64), new T.MeshStandardMaterial({ color: 0x3b434e, roughness: 0.4, metalness: 0.4 }))
  stand.position.y = -0.06
  floor.position.y = -0.12
  const ring = new T.Mesh(new T.TorusGeometry(3.12, 0.025, 8, 96), new T.MeshBasicMaterial({ color: 0xffda1a }))
  ring.rotation.x = Math.PI / 2
  floor.receiveShadow = stand.receiveShadow = true
  const key = new T.DirectionalLight(0xfff1dc, 3.2), rim = new T.DirectionalLight(0x9fc4ff, 2.4)
  key.position.set(5, 9, -6)
  rim.position.set(-7, 5, 7)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, far: 30 })
  key.shadow.normalBias = 0.02
  scene.add(floor, stand, ring, key, rim, new T.HemisphereLight(0xcfdcf0, 0x3a3128, 1.5))
  const strip = new T.MeshBasicMaterial({ color: 0xdfe9ff })
  for (const x of [-9, -3, 3, 9]) {
    const tube = new T.Mesh(new T.BoxGeometry(0.22, 5, 0.1), strip)
    tube.position.set(x, 3, 13)
    scene.add(tube, tube.clone().translateZ(-26))
  }
  let angle = 2.5, spin = true, drag
  const start = e => {
    if (e.target !== e.currentTarget) return
    drag = e.clientX
    spin = false
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const move = e => {
    if (drag === undefined) return
    angle -= (e.clientX - drag) * 0.009
    drag = e.clientX
  }
  const end = () => { drag = undefined }
  let surface
  return {
    get active() { return !!surface },
    open(element) {
      if (surface) return
      surface = element
      spin = true
      scene.environment = world.environment
      scene.environmentIntensity = 0.7
      scene.add(car.root)
      car.root.visible = true
      car.root.position.set(0, 1, 0)
      car.root.rotation.set(0, 0, 0)
      car.body.position.y = -1
      car.body.rotation.set(0, 0, 0)
      car.body.updateMatrix()
      for (const { node } of car.panels) {
        node.rotation.set(0, 0, 0)
        node.visible = true
      }
      for (const wheel of car.wheels) {
        wheel.hub.position.y = 0.543 - 1
        wheel.hub.rotation.set(0, wheel.z < 0 ? 0.3 : 0, 0)
        wheel.articulate()
      }
      element.addEventListener('pointerdown', start)
      element.addEventListener('pointermove', move)
      element.addEventListener('pointerup', end)
      element.addEventListener('pointercancel', end)
    },
    close() {
      if (!surface) return
      surface.removeEventListener('pointerdown', start)
      surface.removeEventListener('pointermove', move)
      surface.removeEventListener('pointerup', end)
      surface.removeEventListener('pointercancel', end)
      surface = drag = undefined
      cam.clearViewOffset()
      world.add(car.root)
    },
    draw(dt, render) {
      if (spin) angle += dt * 0.3
      // Keep the car in the space beside the panel, or above it on a phone.
      const tall = innerWidth < 760
      cam.fov = tall ? 50 : 34
      cam.setViewOffset(innerWidth, innerHeight, tall ? 0 : innerWidth * 0.19, tall ? innerHeight * 0.27 : 0, innerWidth, innerHeight)
      const distance = tall ? 8.6 : 9.2
      cam.position.set(Math.sin(angle) * distance, 2.5, Math.cos(angle) * distance)
      cam.lookAt(0, 0.95, 0)
      cam.updateProjectionMatrix()
      cam.updateMatrixWorld()
      render(scene)
    },
  }
}
