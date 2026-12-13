import '@fontsource/barlow/latin-600.css'
import '@fontsource/barlow/latin-700.css'
import '@fontsource/barlow-condensed/latin-800-italic.css'
import './style.css'
import * as T from 'three'
import { buggy } from './buggy.js'
import { createRoost } from './roost.js'
import { createSound } from './sound.js'
import { landscape, stages, lengths } from './world.js'
import { conditions, precipitation } from './weather.js'
import { coDriver } from './codriver.js'
import { surfaceAt, weatherGrip, finishAt, coat } from './surfaces.js'
import { cinema, lightProbe } from './cinema.js'
import { dustTexture } from './atmosphere.js'
import { jumpGravity, launch } from './meadow.js'

const $ = (id) => document.getElementById(id)
const navigatorCalls = coDriver($('call'))
const icons = {
  orbit: 'M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM5 12C-9 25 32 6 19 9',
  weather: 'M7 17a5 5 0 0 1-.6-10A6 6 0 0 1 18 9a4 4 0 0 1 0 8H7Zm1 3-1 2m6-2-1 2m6-2-1 2',
  city: 'M2 21h20M4 21V9h6v12m0-15V3h8v18m0-11h3v11M7 12v1m0 3v1m7-10v1m0 3v1m0 3v1',
  mountain: 'M2 19 10 5l4 7 3-5 6 12H2Zm5-8 3 2 2-2',
  down: 'M5 9l7 7 7-7',
  timer: 'M9 2h6m-3 0v3m6 2 2-2m-8 8 3-4M20.5 13.5a8.5 8.5 0 1 1-17 0 8.5 8.5 0 1 1 17 0',
  flag: 'M4 22V3h16v12H4M4 3h5v4H4zm10 0h6v4h-6zM9 7h5v4H9zm-5 4h5v4H4zm10 0h6v4h-6z',
  sound: 'M3 9v6h4l6 5V4L7 9H3Zm13-1q4 4 0 8m3-11q7 7 0 14',
  mute: 'M3 9v6h4l6 5V4L7 9H3Zm13 0 6 6m0-6-6 6',
  camera: 'M3 7h4l2-3h6l2 3h4v13H3ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  pause: 'M6 4h4v16H6zm8 0h4v16h-4z',
}
const icon = (n) =>
  `<svg viewBox="0 0 24 24" fill="${n === 'pause' ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="${n === 'pause' ? 0 : 2}" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[n]}"/></svg>`
document.querySelectorAll('i').forEach((i) => (i.innerHTML = icon(i.dataset.icon)))
const { sin, cos, min, max, abs, atan, PI } = Math
const clamp = (x, a, b) => max(a, min(b, x))
const clock = (t) =>
  `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t) % 60).padStart(2, '0')}.${String(Math.floor(t * 1000) % 1000).padStart(3, '0')}`
const ticks = []
for (let j = 0; j <= 54; j++) {
  const angle = -124 + (j * 248) / 54
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  line.setAttribute('transform', `rotate(${angle} 120 120)`)
  line.setAttribute('d', `M120 10v${j % 6 ? 11 : 19}`)
  line.setAttribute('stroke-width', j % 6 ? 4 : 5)
  $('tach').append(line)
  ticks.push(line)
}
const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(54, 1, 0.08, 360)
const renderer = new T.WebGLRenderer({ powerPreference: 'high-performance' })
const photograph = cinema(renderer, cam)
lightProbe(scene)
document.body.append(renderer.domElement)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFShadowMap
const qualityModes = ['Auto', 'Ultra', 'Performance']
let quality = localStorage.getItem('ridgeline.graphics')
if (!qualityModes.includes(quality)) quality = 'Auto'
let scale = 1
function resize() {
  const ultra = quality === 'Ultra', fast = quality === 'Performance'
  const ratio = ultra ? 2 : fast ? 1 : min(max(devicePixelRatio, 1.15), 1.5)
  // Cap the pixel count of the multisampled floating-point buffers, including
  // when the window moves between standard and high-DPI displays.
  const budget = ultra ? 6500000 : fast ? 1600000 : 3600000
  renderer.setPixelRatio(scale * min(ratio, Math.sqrt(budget / (innerWidth * innerHeight))))
  renderer.setSize(innerWidth, innerHeight)
  cam.aspect = innerWidth / innerHeight
  cam.updateProjectionMatrix()
}
window.onresize = resize
const sun = new T.DirectionalLight(0xffedc8, 2.65)
sun.castShadow = true
Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 27, bottom: -27, near: 1, far: 115 })
sun.shadow.normalBias = 0.018
sun.shadow.bias = -0.00008
const ambient = new T.HemisphereLight(0xe0efff, 0xe1c4a5, 1.52)
const fill = new T.DirectionalLight(0xd3e6ff, 1.55)
fill.position.set(-4, 6, 9)
scene.add(ambient, sun, sun.target, fill)
const headlights = [-1, 1].map(side => {
  const light = new T.SpotLight(0xfff3d9, 0, 86, 0.35, 0.76, 1.65)
  scene.add(light, light.target)
  return { side, light }
})
const particles = precipitation(scene)
let weather = conditions[0], timeOfDay = 'Day', gust = 1
function applyWeather() {
  const night = timeOfDay === 'Night', sunset = timeOfDay === 'Sunset'
  const azimuth = world.free ? -0.79 : stage === 1 ? 0.46 : [0.65, -0.35, 0.74, 0.09][world.theme]
  const altitude = world.free ? 0.43 : [0.38, 0.17, 0.34, 0.235][world.theme]
  const bearing = sunset ? atan(world.slope(0)) + 0.24 : azimuth
  sunDirection.set(sin(bearing), sunset ? 0.105 : altitude, -cos(bearing)).normalize()
  world.setWeather(weather, night, sunset, sunDirection)
  car.mud.rain.value = weather.wet ? 1 : 0
  for (const { light } of headlights) light.intensity = night ? 630 : sunset ? 90 : weather.fog ? 48 : 0
  const cloudy = !!weather.fog
  scene.environmentIntensity = night ? 0.018 : world.space ? 0.16 : sunset ? 0.26 : cloudy ? 0.42 : 0.65
  sun.intensity = night ? 0.035 : cloudy ? 0.68 : sunset ? 4.8 : [5.65, 5.35, 4.65, 5.1][world.theme]
  sun.color.set(night ? 0x829aca : sunset ? 0xff913f : cloudy ? 0xaacaff : [0xffedc8, 0xffca88, 0xffedae, 0xffdeb0][world.theme])
  ambient.intensity = night ? 0.045 : sunset ? 0.76 : cloudy ? 1.38 : 1.02
  ambient.color.set(night ? 0x86a3cf : sunset ? 0xb6b6ec : 0xe0efff)
  fill.intensity = night ? 0.035 : sunset ? 0.32 : cloudy ? 0.56 : 0.48
  fill.color.set(sunset ? 0xffbf92 : 0xd3e6ff)
  $('weather').title = `Weather (T): ${weather.name} · ${timeOfDay}`
  $('weather').classList.toggle('active', timeOfDay !== 'Day' || weather !== conditions[0])
}
const reflectionMap = new T.WebGLCubeRenderTarget(192)
function configureGraphics() {
  const ultra = quality === 'Ultra', fast = quality === 'Performance'
  const shadowSize = ultra ? 4096 : fast ? 1024 : 2048
  sun.shadow.mapSize.set(shadowSize, shadowSize)
  sun.shadow.radius = ultra ? 3.5 : fast ? 1.3 : 2.2
  const cubeSize = ultra ? 384 : fast ? 96 : 192
  reflectionMap.setSize(cubeSize, cubeSize)
  scale = 1
  resize()
}
configureGraphics()
const probe = new T.CubeCamera(0.4, 105, reflectionMap)
probe.coordinateSystem = renderer.coordinateSystem
probe.updateCoordinateSystem()
let reflectionFace = 0
const car = buggy(reflectionMap.texture)
const roost = createRoost(scene)
scene.add(car.root)
const sunDirection = new T.Vector3(),
  sunScreen = new T.Vector3()
// Spread the six views over successive frames and reuse the main shadow map.
function reflectLandscape() {
  probe.position.copy(car.root.position)
  probe.position.y += 0.48
  probe.updateMatrixWorld()
  car.root.visible = false
  renderer.shadowMap.autoUpdate = false
  renderer.setRenderTarget(reflectionMap, reflectionFace)
  renderer.render(scene, probe.children[reflectionFace])
  renderer.setRenderTarget(null)
  renderer.shadowMap.autoUpdate = true
  car.root.visible = true
  reflectionFace = (reflectionFace + 1) % 6
}
// Two fading strips share a ring buffer, so long slides never add draw calls.
const count = 400,
  trackGeometry = new T.BufferGeometry()
const points = new T.BufferAttribute(new Float32Array(count * 12 * 3), 3)
const born = new T.BufferAttribute(new Float32Array(count * 12).fill(-10), 1)
const trackTint = new T.BufferAttribute(new Float32Array(count * 36), 3)
trackGeometry.setAttribute('tint', trackTint)
trackGeometry.setAttribute('position', points)
trackGeometry.setAttribute('born', born)
const skid = new T.Mesh(
  trackGeometry,
  new T.ShaderMaterial({
    uniforms: { now: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `attribute float born;attribute vec3 tint;uniform float now;varying vec4 mark;
    void main(){mark=vec4(tint,.44*clamp(1.-(now-born)/5.,0.,1.));gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec4 mark;void main(){gl_FragColor=mark;}`,
  }),
)
skid.frustumCulled = false
scene.add(skid)
let segment = 0,
  lastTracks
function tracks() {
  skid.material.uniforms.now.value = elapsed
  if (world.space || flight || abs(v) < 3 || (!braking && abs(lateral) < 1.5)) {
    lastTracks = null
    return
  }
  const edges = [-1.34, -0.96, 0.96, 1.34].map((d) => {
    const X = x + d * cos(heading) - 1.27 * sin(heading),
      S = s - 1.27 * cos(heading) - d * sin(heading)
    return [X, world.surface(S, X) + 0.027, -S, finishAt(world, S, X, weather).track]
  })
  if (lastTracks && !flash) {
    const vertices = [...lastTracks, ...edges]
    const order = [0, 1, 4, 4, 1, 5, 2, 3, 6, 6, 3, 7]
    order.forEach((index, j) => {
      const [X, Y, Z, tint] = vertices[index]
      points.setXYZ(segment * 12 + j, X, Y, Z)
      trackTint.setXYZ(segment * 12 + j, tint.r, tint.g, tint.b)
      born.setX(segment * 12 + j, elapsed)
    })
    points.needsUpdate = born.needsUpdate = trackTint.needsUpdate = true
    segment = (segment + 1) % count
  }
  lastTracks = edges
}
const plume = dustTexture()
const dust = Array.from({ length: 80 }, () => {
  const p = new T.Sprite(
    new T.SpriteMaterial({ map: plume, transparent: true, depthWrite: false }),
  )
  scene.add(p)
  p.visible = false
  return p
})
const snowColor = new T.Color(0xdfe9f2)
let next = 0
function puff() {
  if (world.space || flight) return
  const side = (Math.random() < 0.5 ? -1 : 1) * (1 + Math.random() * 0.35)
  const X = x + side * cos(heading) - 1.5 * sin(heading)
  const S = s - 1.5 * cos(heading) - side * sin(heading)
  const ground = finishAt(world, S, X, weather)
  const smoke = !ground.fragments && (braking || abs(lateral) > 3)
  const strength = weather.wet ? 0.42 : smoke ? 0.35 : ground.plume
  if (!strength) return
  const p = dust[next++ % dust.length]
  p.strength = strength
  p.visible = true
  p.life = 1
  p.material.rotation = Math.random() * 2 * PI
  p.spread = side * (0.38 + Math.random() * 0.68)
  p.position.set(X, world.surface(S, X) + 0.16, -S)
  p.material.color.copy(ground.color).lerp(snowColor, weather.wet ? 0.83 : 0.24)
  if (timeOfDay === 'Night') p.material.color.multiplyScalar(0.055)
}
const keys = {},
  dialog = document.querySelector('dialog'),
  article = dialog.firstChild
let stage = 0,
  world,
  s,
  x,
  v,
  heading,
  yaw,
  view = 0,
  elapsed,
  steer,
  lateral,
  shake,
  gear,
  rpm,
  finished,
  flash,
  started,
  braking
let rideHeight, verticalSpeed, pitch, roll, turnRate, pitchRate, rollRate
let flight
let cameraLoad, brakeHold, drift
let audio,
  sound = true
function initAudio() {
  if (!sound) return
  audio ??= createSound()
  audio.resume()
}
function silence() {
  audio?.mute()
}
function reset() {
  silence()
  s = 0
  x = world.center(0)
  heading = yaw = atan(world.slope(0))
  v = elapsed = steer = lateral = shake = flash = 0
  for (const layer of [car.mud, ...car.wheels.map(w => w.layer)]) {
    layer.amount.value = 0
    layer.color.value.set(0)
  }
  rpm = 0.09
  gear = 'N'
  verticalSpeed = pitch = roll = turnRate = pitchRate = rollRate = rideHeight = 0
  flight = null
  cameraLoad = drift = 0
  brakeHold = false
  roost.reset()
  world.roadside?.reset()
  world.update(0)
  if (!world.free) navigatorCalls.start(world, lengths[stage])
  suspension(0, 0)
  lastTracks = null
  born.array.fill(-10)
  born.needsUpdate = true
  finished = started = braking = false
  car.body.rotation.set(0, 0, 0)
  dust.forEach((p) => (p.visible = false))
  $('notice').textContent = ''
  resume()
}
function select(i) {
  stage = i
  world?.dispose()
  world = landscape(scene, i)
  $('hud').classList.toggle('free', !!world.free)
  $('name').textContent = world.free ? 'Free Roam' : stages[i]
  document.querySelector('.badge i').innerHTML = icon(world.space ? 'orbit' : i === 3 ? 'city' : 'mountain')
  $('info').innerHTML = world.free ? '<b>OPEN MEADOW</b> &nbsp; / &nbsp; FREE ROAM'
    : `<b>STAGE 0${i + 1}</b> &nbsp; / &nbsp; ${(lengths[i] / 1000).toFixed(2)} KM`
  applyWeather()
  reset()
}
function resume() {
  dialog.close()
  document.activeElement?.blur()
  clearKeys()
}
function menu(type, back = resume, focusIndex = 0) {
  silence()
  clearKeys()
  const choose = type === 'Stages'
  const forecast = type === 'Weather'
  dialog.className = choose ? 'tracks' : forecast ? 'forecast' : 'pause'
  const image = (name) => `url("${import.meta.env.BASE_URL}menu/${name}.jpg")`
  article.innerHTML = `<header><small>RIDGELINE &nbsp; // &nbsp; RALLY</small>
    <h1 id="menu-title">${choose ? 'Select stage' : type}</h1>
    <div class="menu-help">Arrows / WASD · Enter to select${type === 'Stage complete' ? '' : ' · Esc to go back'}</div></header>`
  if (!choose && !forecast) {
    article.firstChild.style.setProperty('--scene', image('stage' + stage))
    article.querySelector('.menu-help').textContent = `${stages[stage] ?? 'Open Meadow'}  /  ${weather.name}  /  ${timeOfDay}`
  }
  const buttons = []
  function button(text, fn) {
    const b = document.createElement('button')
    b.textContent = text
    b.onclick = fn
    article.append(b)
    buttons.push(b)
    return b
  }
  function submenu(label, next) {
    const index = buttons.length
    button(label, () => menu(next, () => menu(type, back, index)))
  }
  function card(name, tag, details, asset, fn) {
    const b = button(name, fn)
    b.className = 'choice'
    b.style.setProperty('--scene', image(asset))
    b.innerHTML = `<span>${tag}</span><strong>${name}</strong><em>${details}</em>`
    return b
  }
  if (forecast) {
    let selected = weather, period = timeOfDay
    const periods = ['Day', 'Sunset', 'Night']
    const times = periods.map((name, i) => {
      const b = button(name, () => {
        period = name
        updateOptions()
      })
      b.className = 'period'
      b.style.setProperty('--scene', image(['weather0', 'sunset', 'weather7'][i]))
      return b
    })
    const descriptions = ['Full visibility', 'Strong crosswinds', 'Wet surface', 'Severe gusts', 'Snow cover', 'Low visibility', 'Blowing sand']
    const options = conditions.map((condition, i) =>
      card(condition.name, condition.fog ? `${condition.fog} m visibility` : 'Open view',
        `${descriptions[i]} · ${condition.grip < 0.8 ? 'Low' : condition.grip < 1 ? 'Reduced' : 'Full'} grip`, `weather${i}`, () => {
        selected = condition
        updateOptions()
      }),
    )
    const summary = document.createElement('div')
    summary.className = 'summary'
    summary.setAttribute('aria-live', 'polite')
    article.append(summary)
    function updateOptions() {
      options.forEach((b, i) => b.setAttribute('aria-pressed', conditions[i] === selected))
      times.forEach((b, i) => b.setAttribute('aria-pressed', periods[i] === period))
      summary.textContent = `${stages[stage] ?? 'Open Meadow'}  /  ${selected.name}  /  ${period}`
    }
    updateOptions()
    button('Cancel', back).className = 'cancel'
    button('Apply weather', () => {
      weather = selected
      timeOfDay = period
      applyWeather()
      resume()
    }).className = 'apply'
    focusIndex = periods.length + conditions.indexOf(weather)
  } else if (choose) {
    const surfaces = ['Gravel', 'Coastal sand', 'Mud', 'Asphalt', 'Rock & gravel', 'Orbital deck', 'Dunes', 'Snow & ice']
    stages.forEach((name, i) => {
      card(name, `0${i + 1}`, `${surfaces[i]}  ·  ${(lengths[i] / 1000).toFixed(2)} km`,
        `stage${i}`, () => select(i))
    })
    card('Open Meadow', 'Free roam', 'Grass  ·  Unlimited', 'stage-1', () => select(-1))
    focusIndex = world.free ? stages.length : stage
    buttons[focusIndex].setAttribute('aria-current', 'true')
    button('Back', back).className = 'back'
  } else {
    if (finished) {
      article.innerHTML += `<p>${stages[stage]} · ${clock(elapsed)} · ${Math.round(s)} m</p>`
      button('Next stage', () => select((stage + 1) % stages.length))
    } else button('Resume', resume)
    button(world.free ? 'Reset car' : 'Restart stage', reset)
    if (!world.free) button('Free Roam', () => select(-1))
    submenu('Select stage', 'Stages')
    if (!finished) submenu(`Weather · ${weather.name} · ${timeOfDay}`, 'Weather')
    const graphics = button(`Graphics · ${quality}`, () => {
      quality = qualityModes[(qualityModes.indexOf(quality) + 1) % qualityModes.length]
      localStorage.setItem('ridgeline.graphics', quality)
      graphics.textContent = `Graphics · ${quality}`
      configureGraphics()
    })
    article.insertAdjacentHTML(
      'beforeend',
      '<p>WASD / Arrows · Space handbrake · C camera<br>R restart · M sound · T weather · G stages · F free roam<br>H hide/show HUD</p>',
    )
  }
  dialog.oncancel = (e) => {
    e.preventDefault()
    if (type !== 'Stage complete') back()
  }
  dialog.onkeydown = (e) => {
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') {
      e.preventDefault()
      if (!e.repeat) document.activeElement.click()
      return
    }
    if (e.code === 'KeyP' && !finished) {
      e.preventDefault()
      if (!e.repeat) resume()
      return
    }
    const vertical = ['ArrowUp', 'KeyW', 'ArrowDown', 'KeyS'].includes(e.code)
    const step = { ArrowUp: -1, KeyW: -1, ArrowDown: 1, KeyS: 1,
      ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 }[e.code]
    if (!step || !buttons.includes(document.activeElement)) return
    e.preventDefault()
    const current = document.activeElement
    if (!vertical) {
      buttons[(buttons.indexOf(current) + step + buttons.length) % buttons.length].focus()
      return
    }
    // Follow the actual rows after responsive layout, including footer actions.
    const rows = [...new Set(buttons.map(b => b.offsetTop))]
    const row = rows[(rows.indexOf(current.offsetTop) + step + rows.length) % rows.length]
    const distance = b => abs(b.offsetLeft - current.offsetLeft)
    buttons.filter(b => b.offsetTop === row).sort((a, b) => distance(a) - distance(b))[0].focus()
  }
  if (!dialog.open) dialog.showModal()
  buttons[focusIndex].focus()
}
$('pause').onclick = () => menu('Paused')
$('weather').onclick = () => menu('Weather')
$('stage').onclick = () => menu('Stages')
$('camera').onclick = () => {
  view = (view + 1) % 3
}
$('sound').onclick = () => {
  sound = !sound
  $('sound').firstChild.innerHTML = icon(sound ? 'sound' : 'mute')
  if (sound) initAudio()
  else silence()
}
function clearKeys() {
  for (const k in keys) keys[k] = false
}
window.onkeydown = (e) => {
  if (e.defaultPrevented || e.repeat) return
  if (dialog.open) return
  if (e.code === 'KeyR') return reset()
  if (e.code === 'Escape' || e.code === 'KeyP') {
    e.preventDefault()
    return menu('Paused')
  }
  if (e.code === 'KeyM') return $('sound').click()
  if (e.code === 'KeyT') return menu('Weather')
  if (e.code === 'KeyG') return menu('Stages')
  if (e.code === 'KeyF') return select(-1)
  if (e.code === 'KeyH') return $('hud').classList.toggle('cinematic')
  if (e.code === 'KeyC') return $('camera').click()
  e.preventDefault()
  keys[e.code] = true
  initAudio()
}
window.onkeyup = (e) => (keys[e.code] = false)
window.onblur = () => {
  clearKeys()
  if (started && !dialog.open) menu('Paused')
}
document.querySelectorAll('[data-key]').forEach((b) => {
  b.onpointerdown = (e) => {
    b.setPointerCapture(e.pointerId)
    keys[b.dataset.key] = true
    initAudio()
  }
  b.onlostpointercapture = () => (keys[b.dataset.key] = false)
})
select(0)
function crash(impact) {
  if (flash > 0) return
  if (sound) audio?.hit(impact / 24, true)
  shake = min(1, impact / 30)
  flash = 0.42
  v *= 0.62
  lateral = turnRate = drift = 0
  const side = Math.sign(x - world.center(s))
  heading = atan(world.slope(s + v * 0.2)) - side * 0.16 * Math.sign(v)
  x = world.center(s) + side * (stage === 3 ? 3 : 3.6)
  for (let j = 0; j < 15; j++) puff()
}
function chassisBase() {
  if (world.free) return world.surface(s, x)
  // Use the snowbank itself as the datum once both tires leave the ruts.
  const h = world.height(s)
  return world.winter ? max(h, world.surface(s, x) - 0.25) : h
}
function fieldGrade(angle, span) {
  const ds = cos(angle) * span, dx = sin(angle) * span
  return (world.surface(s + ds, x + dx) - world.surface(s - ds, x - dx)) / (2 * span)
}
// Resolve four contact patches in the local road frame. The tires follow the
// mesh immediately; the sprung mass lags behind in heave, pitch, and roll.
function suspension(dt, acceleration) {
  const h = chassisBase()
  let lift = 0,
    tilt = 0,
    bank = 0
  for (const wheel of car.wheels) {
    const dx = wheel.s * 1.15
    const X = x + dx * cos(heading) - wheel.z * sin(heading)
    const S = s - wheel.z * cos(heading) - dx * sin(heading)
    wheel.contact = tireFloor(X, S, heading + (wheel.z < 0 ? steer * 0.43 : 0)) - h
    wheel.ground = finishAt(world, S, X, weather)
    lift += wheel.contact / 4
    tilt += (Math.sign(-wheel.z) * wheel.contact) / 4.94
    bank += (wheel.s * wheel.contact) / 4.6
  }
  const slope = atan(tilt), crossSlope = atan(bank)
  tilt = slope + clamp(acceleration * 0.005, -0.15, 0.075)
  bank = atan(bank)
  bank += clamp(lateral * 0.021, -0.12, 0.12)
  if (!dt) {
    rideHeight = lift
    pitch = tilt
    roll = bank
    return
  }
  if (flight) {
    flight.time += dt
    flight.y += (flight.vy - jumpGravity * dt / 2) * dt
    flight.vy -= jumpGravity * dt
    rideHeight = flight.y - h
    pitch += (clamp(atan(flight.vy / max(v, 1)), -0.22, 0.24) - pitch) * dt * 5
    roll *= Math.exp(-dt * 2)
    const closingSpeed = fieldGrade(Math.atan2(flight.dx, flight.ds), 1.25) * abs(v) - flight.vy
    if (rideHeight > lift || (rideHeight > lift - 0.15 && flight.time < flight.duration * 0.5)) return
    const impact = max(0, closingSpeed)
    if (sound) audio?.hit(impact / 6)
    flight = null
    shake = min(0.45, impact / 13)
    rideHeight = lift
    verticalSpeed = -min(7, impact * 0.82)
    pitchRate = rollRate = 0
    roost.emit(0, world, weather, x, s, heading, v, 0, true)
    for (let i = 0; i < 18; i++) puff()
  }
  // Soft initial travel and progressive bump stops let the chassis rebound
  // after landing without pushing the wheels through the body.
  const compression = clamp(lift - rideHeight, -0.5, 0.5)
  const spring = 118 + 1450 * compression ** 2
  verticalSpeed += (compression * spring - verticalSpeed * 9.5) * dt
  pitchRate += ((tilt - pitch) * 125 - pitchRate * 10.5) * dt
  rollRate += ((bank - roll) * 132 - rollRate * 11) * dt
  rideHeight = clamp(rideHeight + verticalSpeed * dt, lift - 0.31, lift + 0.39)
  pitch = clamp(pitch + pitchRate * dt, slope - 0.16, slope + 0.16)
  roll = clamp(roll + rollRate * dt, crossSlope - 0.14, crossSlope + 0.14)
  // Once a bump stop bottoms out it must lift the chassis, not bury a tire.
  for (const wheel of car.wheels) {
    const offset = -wheel.z * Math.tan(pitch) + wheel.s * 1.15 * Math.tan(roll)
    rideHeight = max(rideHeight, wheel.contact - offset - 0.38)
  }
}
function physics(dt) {
  const gas = keys.KeyW || keys.ArrowUp,
    brake = keys.KeyS || keys.ArrowDown,
    hand = keys.Space
  if (gas || brake) started = true
  if (!started || finished) return
  elapsed += dt
  flash = max(0, flash - dt)
  shake *= Math.exp(-5 * dt)
  if (world.free && flight) {
    x += flight.dx * dt
    s += flight.ds * dt
    braking = false
    cameraLoad *= Math.exp(-5 * dt)
    suspension(dt, 0)
    return
  }
  const offset = x - world.center(s),
    off = !world.free && !world.space && abs(offset) > 4.7
  const surface = surfaceAt(world, s, weather)
  const grip = flight ? 0 : surface.grip * weatherGrip(surface, weather) * (off ? 0.72 : 1)
  const target = Number(!!(keys.KeyD || keys.ArrowRight)) - Number(!!(keys.KeyA || keys.ArrowLeft))
  steer += (target - steer) * min(1, dt * 7)
  const dir = Math.sign(v),
    speed = abs(v)
  // Hold at zero after stopping. A fresh brake press engages reverse.
  brakeHold = brake && (brakeHold || v > 0)
  braking = hand || brakeHold
  const force = brakeHold ? (world.space ? -48 : -36 * surface.brake) : gas ? (world.space ? 27 : 16) : brake ? -6 : 0
  const grade = world.free ? fieldGrade(heading, 1)
    : (world.height(s + 1) - world.height(s - 1)) * 0.5 * cos(heading)
  const resistance =
    0.00285 * v * v + (flight ? 0 : surface.drag + (off ? 4 : 0) + (hand ? 13 : 0) + 9.81 * grade * dir)
  const oldV = v
  v = clamp(dir * max(0, speed - dt * resistance) + force * grip * dt, brakeHold ? 0 : -10, world.space ? 94 : 69)
  if (hand && speed < 0.2) v = 0
  // Break rear traction under power or with a handbrake tap. Rebuild grip
  // progressively so countersteering can catch the slide before it snaps back.
  const corner = T.MathUtils.smoothstep(abs(steer), 0.22, 0.9)
  const breakaway = hand ? 1 : corner * (gas ? 0.78 : 0.38)
  const targetDrift = flight ? 0 : breakaway * T.MathUtils.smoothstep(v, 5, hand ? 11 : 19)
  drift += (targetDrift - drift) * (1 - Math.exp(-dt * (targetDrift > drift ? 9 : 2.8)))
  const traction = grip * (1 - 0.25 * min(1, abs(force) / 17))
  const lock = min(world.trial ? 2.2 : 1.6, (world.space ? 58 : world.free ? 47 : 30) / (speed + 2))
  const turn = steer * clamp(v * 0.15, -1, 1) * lock * traction * (1 + drift * (hand ? 0.72 : 0.32))
  const align = world.free ? 0 : (atan(world.slope(s + v * 0.32)) - heading) * min(1, speed / 10) * (1 - drift * 0.68)
  turnRate += (turn + (hand || flight ? 0 : align * (1 + speed * 0.035)) - turnRate) * dt * 11
  heading += turnRate * dt
  if (!world.free) heading = clamp(heading, -1.18, 1.18)
  const rearGrip = grip * surface.bite * (6.6 - 5.35 * drift)
  lateral += (v * turnRate * (1 + 0.65 * drift) - lateral * rearGrip) * dt
  lateral -= weather.wind * gust * min(speed / 20, 1) * 0.17 * dt
  lateral = clamp(lateral, -speed * 0.78, speed * 0.78)
  const previous = s, previousX = x
  // Sliding redirects velocity rather than adding speed.
  const travel = dt * abs(v) / max(0.001, Math.hypot(v, lateral))
  x += (v * sin(heading) - lateral * cos(heading)) * travel
  s += (v * cos(heading) + lateral * sin(heading)) * travel
  if (!world.free) s = max(0, s)
  if (world.space) {
    // Heading is relative to the moving road tangent. Leave some steering
    // assistance at low speed, but require turn-in on high-speed bends.
    const change = world.angle(s) - world.angle(previous)
    heading -= change * clamp(speed / 90, 0.32, 1)
    yaw -= change
  }
  if (!world.free && s === 0 && v < 0) v = 0
  if (!flight && v > 9 && !off) {
    const ramp = world.jumps.some((lip) => previous < lip && s >= lip)
    // Use the sharp lip's incoming grade rather than averaging across it.
    if (ramp || !world.jumps.some((lip) => s < lip && s > lip - 3)) {
      flight = launch(world, s, x, (s - previous) / dt, (x - previousX) / dt,
        chassisBase() + rideHeight, ramp)
      if (flight) turnRate = 0
    }
  }
  if (world.roadside) {
    const impact = world.roadside.strike(s, x, flight?.y ?? chassisBase() + rideHeight,
      heading, x - previousX, s - previous, speed, elapsed)
    if (impact) {
      v *= 1 - impact
      shake = max(shake, min(0.32, impact * speed / 7))
      if (sound) audio?.hit(min(1, speed * impact / 2))
    }
  }
  if (world.space) {
    if (abs(x) > 6.7) {
      crash(speed)
      x = clamp(x, -6.7, 6.7)
    }
  } else if (stage === 3 && abs(x - world.center(s)) > 3.97) {
    crash(speed)
    x = world.center(s) + clamp(x - world.center(s), -3.97, 3.97)
  } else if (!world.free && flight && abs(x - world.center(s)) > 8.7) {
    crash(speed * 0.77)
    x = world.center(s) + clamp(x - world.center(s), -8.7, 8.7)
  } else if (!world.free && !flight && abs(x - world.center(s)) > 4.5) {
    for (const chunk of world.chunks.values())
      for (const [z, X, r] of chunk.objects) {
        if (abs(s - z) < r + 1.35 && abs(x - X) < r + 1.03) crash(speed)
      }
    if (abs(x - world.center(s)) > 8.7) crash(speed * 0.77)
  }
  if (!world.free && s >= lengths[stage]) {
    s = lengths[stage]
    finished = true
  }
  const acceleration = (v - oldV) / dt
  const load = flight ? 0 : clamp(acceleration / (acceleration < 0 ? 30 : 13), -1, 1)
  cameraLoad += (load - cameraLoad) * (1 - Math.exp(-dt * (braking ? 10 : 5)))
  suspension(dt, acceleration)
  if (!flight && !world.space) {
    const slip = abs(lateral) + (braking ? speed * 0.22 : 0)
    const distance = (speed + 2 * slip) * dt
    for (const wheel of car.wheels) {
      const neutral = rideHeight - wheel.z * Math.tan(pitch) + wheel.s * 1.15 * Math.tan(roll)
      if (wheel.contact < neutral - 0.46) continue
      coat(wheel.layer, wheel.ground, distance, dt, weather.wet, true)
      coat(car.mud, wheel.ground, distance / 4, dt / 4, weather.wet, false)
    }
    roost.emit(dt, world, weather, x, s, heading, v, slip, false)
  }
  if (finished) menu('Stage complete')
}
// Roll a rounded tire footprint over the actual terrain triangles. On steep
// faces the first contact can be well ahead of the axle or on a shoulder.
function tireFloor(X, S, angle) {
  const c = cos(angle), f = sin(angle)
  let floor = -Infinity
  for (const u of [-0.22, 0, 0.22]) {
    for (const d of [-0.42, -0.28, -0.14, 0, 0.14, 0.28, 0.42]) {
      const y = world.surface(S + d * c - u * f, X + d * f + u * c)
      const drop = 0.54 - Math.sqrt(0.54 ** 2 - d * d)
      floor = max(floor, y - drop - (u ? 0.012 : 0))
    }
  }
  return floor
}
// A conservative hull of the lug tips and shoulders, independent of spin.
// Test in world space so steering and camber both count.
const tireHull = []
for (const u of [-0.26, -0.18, -0.09, 0, 0.09, 0.18, 0.26]) {
  const radius = abs(u) > 0.2 ? 0.524 : 0.543
  for (let i = 0; i < 36; i++) {
    const a = i * PI / 18
    tireHull.push(new T.Vector3(u, radius * cos(a), radius * sin(a)))
  }
}
const wheelPoint = new T.Vector3(), tirePoint = new T.Vector3(), wheelRotation = new T.Quaternion()
function tireCorrection(hub) {
  wheelPoint.copy(hub.position).applyQuaternion(car.root.quaternion).add(car.root.position)
  wheelRotation.multiplyQuaternions(car.root.quaternion, hub.quaternion)
  let correction = 0
  for (const point of tireHull) {
    tirePoint.copy(point).applyQuaternion(wheelRotation)
    if (tirePoint.y > 0.05) continue
    tirePoint.add(wheelPoint)
    // Allow for the curved tread between samples and sharp mesh seams.
    correction = max(correction, world.surface(-tirePoint.z, tirePoint.x) + 0.01 - tirePoint.y)
  }
  return correction
}
function renderCar(dt, slipAngle) {
  const speed = abs(v),
    h = chassisBase()
  const cameraGrade = world.free ? atan(fieldGrade(yaw, 8)) :
    atan((world.elevation(s + 9) - world.elevation(s - 9)) / 18 * cos(yaw))
  const pivot = rideHeight + 1
  car.root.position.set(x, h + pivot, -s)
  car.root.rotation.y = -heading
  car.body.position.y = rideHeight - pivot
  car.body.rotation.set(pitch, 0, roll)
  car.body.updateMatrix()
  world.contactShadow.set(x, -s, cos(heading), sin(heading))
  world.shadowStrength.value = flight ? 1 / (1 + 2.5 * max(0, rideHeight)) : 1
  world.brakeGlow.value = world.shadowStrength.value * (braking ? 1 : 0.15)
  car.halo.opacity = braking ? 1.4 : 0.36
  car.lamp.color.setRGB(braking ? 6 : 1.3, braking ? 0.14 : 0.027, 0.006)
  for (const { hub, tire, z, s: side, contact, articulate } of car.wheels) {
    hub.rotation.y = z < 0 ? -steer * 0.43 : 0
    const neutral = rideHeight - z * Math.tan(pitch) + side * 1.15 * Math.tan(roll)
    const travel = max(contact - neutral, flight ? -0.24 : -0.46)
    hub.rotation.z = side * (0.033 + clamp(travel, -0.46, 0.43) * 0.22)
    hub.position.y = 0.54 + neutral + travel - pivot
    const correction = tireCorrection(hub)
    if (flight) car.root.position.y += correction
    else hub.position.y += correction
    articulate()
    if (!keys.Space || z < 0) tire.rotation.x -= v * dt * 1.92
  }
  roost.update(dt, world)
  if (!flight && !world.space)
    for (let n = speed * dt * (2.5 + drift * 1.5); n > Math.random(); n--) puff()
  for (const p of dust)
    if (p.visible) {
      p.life -= dt * 1.3
      p.position.y += dt * 0.75
      p.position.x += dt * (p.spread + weather.wind * gust * 0.17)
      p.scale.setScalar((1 - p.life) * 4 + 0.65)
      p.material.opacity = p.life * p.strength
      if (p.life <= 0) p.visible = false
    }
  const chaseYaw = heading - (view === 2 ? 0 : slipAngle * drift * 0.78)
  yaw += (chaseYaw - yaw) * min(1, dt * 5)
  const rush = 1 - Math.exp(-speed / 34)
  const fov = [53, 59, 68][view] + rush * 29 + cameraLoad * 3 + max(0, 1.35 - cam.aspect) * 25
  cam.fov = fov
  cam.updateProjectionMatrix()
  const airborne = !!flight
  const dist = [7.35 - rush * 1.05, 4.85 - rush * 0.48, -0.96][view]
    + cameraLoad * [1.18, 0.65, 0.08][view]
  const cameraHeight = [2.84 - rush * 0.36, 1.82, 1.46][view]
  const vibration = (shake * 0.28 + rush * 0.018) * (Math.random() - 0.5)
  cam.position.set(
    x - sin(yaw) * dist,
    h +
      cameraHeight +
      rideHeight * (view === 2 || airborne ? 1 : 0.32) -
      Math.tan(cameraGrade) * dist +
      vibration,
    -s + cos(yaw) * dist,
  )
  // Keep the chase camera above the backslope when crossing sharp crests.
  const followSlope = world.free || world.trial || world.desert || world.winter
  if (followSlope) {
    const floor = world.surface(-cam.position.z, cam.position.x)
    cam.position.y = max(cam.position.y, floor + (view === 2 ? 1.1 : 1.55))
  }
  const cameraPitch = followSlope && view !== 2
    ? atan((h + (airborne ? rideHeight : 0) + 1.65 - cam.position.y) / dist)
    : cameraGrade - [0.115 - rush * 0.045, 0.042, 0.055][view]
  cam.rotation.order = 'YXZ'
  cam.rotation.set(
    cameraPitch + cameraLoad * 0.024,
    -yaw,
    lateral * 0.004 + vibration * 0.1,
  )
  cam.updateMatrixWorld()
  sunScreen.copy(cam.position).addScaledVector(sunDirection, 180).project(cam)
  sun.target.position.set(x, h + (airborne ? rideHeight : 0), -s - (world.free ? 0 : 10))
  sun.position.copy(sun.target.position).addScaledVector(sunDirection, 56)
  for (const { side, light } of headlights) {
    const aim = heading + side * 0.065
    light.position.set(x + 1.78 * sin(heading) + side * 0.69 * cos(heading),
      h + rideHeight + 1.06 + 1.78 * sin(pitch), -s - 1.78 * cos(heading) + side * 0.69 * sin(heading))
    light.target.position.set(x + 23 * sin(aim), h + rideHeight + 0.28 + 23 * sin(cameraGrade), -s - 23 * cos(aim))
  }
  const gearRange = world.space ? 16 : 11.5
  gear = v < -0.1 ? 'R' : speed < 0.2 ? 'N' : min(6, 1 + Math.floor(speed / gearRange))
  rpm =
    speed < 0.2
      ? 0.09
      : typeof gear === 'number'
        ? 0.19 + (0.78 * (speed - (gear - 1) * gearRange)) / gearRange
        : 0.15 + speed * 0.065
  if (sound && started && !finished)
    audio?.update({
      speed,
      gear,
      rpm,
      stage,
      view,
      air: !!flight,
      travel: verticalSpeed,
      gas: keys.KeyW || keys.ArrowUp,
      slip: braking ? Math.sign(lateral || 1) * speed * 0.22 : lateral,
    })
}
const ctx = $('map').getContext('2d')
function hud(slipAngle) {
  if (!world.free) {
    navigatorCalls.update(s, v)
    $('timer').textContent = clock(elapsed)
    $('progress').style.width = (s / lengths[stage]) * 100 + '%'
  }
  $('speed').textContent = Math.round(abs(v) * 3.6)
  $('gear').textContent = gear
  $('notice').textContent =
    flight
      ? ''
      : !world.free && !world.space && abs(x - world.center(s)) > 5
        ? 'OFF TRACK'
        : drift > 0.35 && abs(slipAngle) > 0.22
          ? `DRIFT  ${Math.round(abs(slipAngle) * 180 / PI)}°`
          : ''
  ticks.forEach((line, j) =>
    line.setAttribute('stroke', j >= 47 ? '#ff492c' : j < rpm * 54 ? '#ffda1a' : '#ffffffbc'),
  )
  if (world.free) return
  ctx.clearRect(0, 0, 410, 410)
  ctx.save()
  ctx.translate(205, 205)
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = i % 5 ? '#ffffff48' : '#ffffffac'
    ctx.fillRect(-1, -198, i % 5 ? 2 : 4, i % 5 ? 6 : 13)
    ctx.rotate(PI / 30)
  }
  ctx.translate(0, 49)
  ctx.rotate(-yaw)
  const path = (a, b, color, width) => {
    ctx.beginPath()
    for (let j = a; j <= b; j += 2) {
      if (world.space) {
        const [dx, dz] = world.mapPoint(s, j, x)
        ctx.lineTo(dx * 0.9, dz * 0.9)
      } else ctx.lineTo((world.center(s + j) - x) * 3.55, -j * 1.64)
    }
    ctx.lineWidth = width
    ctx.strokeStyle = color
    ctx.stroke()
  }
  const ahead = world.space ? 340 : 190
  path(-170, ahead, '#111b22ad', 21)
  path(-170, 0, '#ffffff80', 11)
  path(0, ahead, 'white', 11)
  ctx.restore()
  ctx.save()
  ctx.translate(205, 254)
  ctx.rotate(heading - yaw)
  ctx.beginPath()
  ctx.moveTo(0, -32)
  ctx.lineTo(22, 22)
  ctx.lineTo(0, 13)
  ctx.lineTo(-22, 22)
  ctx.closePath()
  ctx.lineWidth = 6
  ctx.strokeStyle = '#171b20'
  ctx.stroke()
  ctx.fillStyle = '#ffda1a'
  ctx.fill()
  ctx.restore()
}
let last = performance.now(),
  frames = 0,
  tally = 0
function frame(now) {
  requestAnimationFrame(frame)
  const delta = (now - last) / 1000,
    dt = min(0.09, delta)
  last = now
  if (dialog.open) return
  gust = 1 + 0.4 * sin(now * 0.002) + 0.22 * sin(now * 0.005)
  const night = timeOfDay === 'Night'
  particles(dt, weather, night, gust)
  for (let left = dt; left > 0; left -= 1 / 120) physics(min(left, 1 / 120))
  world.update(s, x)
  world.roadside?.update(elapsed)
  tracks()
  const slipAngle = atan(lateral / max(1, abs(v)))
  renderCar(dt, slipAngle)
  hud(slipAngle)
  reflectLandscape()
  photograph(scene, abs(v), night || world.space || weather.fog ? null : sunScreen,
    night ? 0.92 : world.winter ? 0.78 : world.desert ? 0.83 : 1,
    weather.wet && !world.space ? (stage === 3 ? 1 : 0.44) : 0, quality)
  tally += dt
  if (++frames === 90) {
    const previousScale = scale
    if (quality === 'Auto' && tally > 2.3) scale = max(0.6, scale - 0.1)
    if (quality === 'Auto' && tally < 1.65) scale = min(1, scale + 0.05)
    if (previousScale !== scale) resize()
    frames = tally = 0
  }
}
requestAnimationFrame(frame)
