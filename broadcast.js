import * as T from 'three'
import { relative } from './field.js'
import { loosen } from './buggy.js'

const clamp = T.MathUtils.clamp
const cameras = ['Director', 'Chase', 'Aerial', 'Trackside', 'Photo']

// Only visual objects and track streaming follow the playhead. The active
// race field and multiplayer clock remain in the simulation.
export function broadcast(car, cam, tape, clock, results) {
  const $ = id => document.getElementById(id)
  const panel = $('replay')
  const slider = $('seek')
  let cursor, playing, rate, camera, angle, elevation, distance, drag, capture
  function controls() {
    $('play').textContent = playing ? 'Pause' : cursor >= tape.end ? 'Restart' : 'Play'
    $('angle').textContent = cameras[camera]
    $('rate').textContent = rate + '×'
    $('tips').hidden = camera !== 4
    $('elapsed').textContent = clock(cursor)
    slider.value = cursor
  }
  function close() {
    capture = false
    panel.hidden = true
    $('hud').hidden = false
    drag = null
  }
  function open() {
    $('hud').hidden = true
    panel.hidden = false
    panel.classList.remove('clean')
    cursor = tape.begin
    playing = true
    rate = 1
    camera = 0
    angle = 0.6
    elevation = 0.3
    distance = 8
    slider.min = tape.begin
    slider.max = tape.end
    controls()
  }
  $('resultsButton').onclick = () => {
    close()
    results()
  }
  $('play').onclick = () => {
    if (cursor >= tape.end) cursor = tape.begin
    playing = !playing
    controls()
  }
  $('angle').onclick = () => {
    camera = (camera + 1) % cameras.length
    if (camera === 4) playing = false
    controls()
  }
  $('capture').onclick = () => {
    playing = false
    capture = true
  }
  function savePhoto(canvas) {
    if (!capture) return
    capture = false
    const name = 'ridgeline-' + Math.round(cursor * 1000) + '.png'
    canvas.toBlob(blob => {
      if (!blob) return
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = name
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 10000)
    })
  }
  $('rate').onclick = () => {
    rate = rate === 0.25 ? 1 : rate / 2
    controls()
  }
  slider.oninput = () => {
    playing = false
    cursor = Number(slider.value)
    controls()
  }
  panel.onpointerdown = e => {
    if (camera !== 4 || e.target !== panel) return
    panel.setPointerCapture(e.pointerId)
    drag = [e.clientX, e.clientY, angle, elevation]
  }
  panel.onpointermove = e => {
    if (!drag) return
    angle = drag[2] - (e.clientX - drag[0]) / 120
    elevation = clamp(drag[3] + (e.clientY - drag[1]) / 200, -0.07, 1.43)
  }
  panel.onlostpointercapture = () => drag = null
  panel.onwheel = e => {
    if (camera === 4) distance = clamp(distance + e.deltaY * 0.018, 4, 22)
  }
  function key(code) {
    const actions = { Escape: 'resultsButton', KeyP: 'resultsButton', Space: 'play',
      Enter: 'play', KeyC: 'angle', KeyS: 'rate' }
    if (actions[code]) $(actions[code]).click()
    if (code === 'KeyH') panel.classList.toggle('clean')
    if (code === 'ArrowLeft' || code === 'ArrowRight') {
      cursor = clamp(cursor + (code === 'ArrowLeft' ? -0.5 : 0.5), tape.begin, tape.end)
      playing = false
      controls()
    }
  }
  function draw(dt, world, seat, drawRivals, quality) {
    if (playing) cursor = Math.min(tape.end, cursor + dt * rate)
    if (cursor >= tape.end) playing = false
    controls()
    const { cars, wheels } = tape.sample(cursor)
    const p = cars[seat]
    world.update(p.s, p.x)
    world.roadside?.update(cursor, true)
    const cs = Math.cos(p.heading), sn = Math.sin(p.heading)
    car.root.position.set(p.x, p.y + 1, -p.s)
    car.root.rotation.y = -p.heading
    car.root.rotation.z = p.tip
    car.body.position.y = -1
    car.body.rotation.set(p.pitch, 0, p.roll)
    car.body.updateMatrix()
    loosen(car.panels, p.damage)
    car.halo.opacity = p.brake ? 1.4 : 0.36
    car.lamp.color.setRGB(p.brake ? 6 : 1.3, 0.04, 0.006)
    car.wheels.forEach(({hub, tire, articulate}, i) => {
      hub.position.y = wheels[i * 4]
      hub.rotation.y = wheels[i * 4 + 1]
      hub.rotation.z = wheels[i * 4 + 2]
      tire.rotation.x = wheels[i * 4 + 3]
      articulate()
    })
    world.contactShadow.set(p.x, -p.s, cs, sn)
    world.shadowStrength.value = 1 / (1 + 2.5 * Math.max(0, p.y - world.surface(p.s, p.x)))
    world.brakeGlow.value = p.brake ? 1 : 0.15

    const left = tape.end - cursor
    const shot = camera || (left < 1.6 ? 3 : left < 6 ? 1 : 2)
    cam.fov = (shot === 2 ? 49 : 56) + Math.max(0, 1.2 - cam.aspect) * 25
    if (shot === 3) {
      // A fixed finish-line camera on the outside of the course.
      const end = tape.at(tape.count - 1).cars[seat].s
      const station = Math.min(end + 3, p.s + 32)
      const x = world.center(station) + (world.space ? 7 : 4.9)
      const [dx, dz] = relative(world, p.s, p.x, { s: station, x })
      cam.position.set(p.x + dx, world.surface(station, x) + 3.1, -p.s + dz)
      cam.fov = clamp(82 - Math.hypot(dx, dz) * 2.1, 26, 72)
    } else if (shot === 4) {
      const radius = Math.cos(elevation) * distance
      cam.position.set(p.x + radius * Math.sin(angle), p.y + 1 + distance * Math.sin(elevation),
        -p.s + radius * Math.cos(angle))
    } else {
      const high = shot === 2
      const back = high ? 13 : 8, side = high ? 3.6 * Math.sin(cursor * 0.58) : 0
      cam.position.set(p.x - sn * back + cs * side, p.y + (high ? 14 : 3.5),
        -p.s + cs * back + sn * side)
    }
    if (!world.space) {
      // Lift the camera if the sightline intersects the backslope.
      for (let i = 1; i <= 8; i++) {
        const f = i / 8
        const floor = world.surface(T.MathUtils.lerp(p.s, -cam.position.z, f),
          T.MathUtils.lerp(p.x, cam.position.x, f))
        cam.position.y = Math.max(cam.position.y, p.y + 1 + (floor + 0.55 - p.y - 1) / f)
      }
    }
    cam.lookAt(p.x, p.y + 1, -p.s)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    drawRivals(cars.filter(q => q !== p), world, cam, p.s, p.x, 0, () => {}, quality, true)
    return p
  }
  return { open, close, draw, key, savePhoto, get active() { return !panel.hidden } }
}
