import '@fontsource/barlow/latin-600.css'
import '@fontsource/barlow/latin-700.css'
import '@fontsource/barlow-condensed/latin-800-italic.css'
import './style.css'
import * as T from 'three'
import { buggy, loosen } from './buggy.js'
import { createRoost } from './roost.js'
import { createSound } from './sound.js'
import { readPad, supported } from './gamepad.js'
import { landscape, stages, lengths } from './world.js'
import { conditions, conditionAt, cloudOf, rainOf, precipitation } from './weather.js'
import { waterDrag } from './puddles.js'
import { coDriver } from './codriver.js'
import { surfaceAt, weatherGrip, finishAt, coat } from './surfaces.js'
import { cinema, lightProbe } from './cinema.js'
import { dustTexture } from './atmosphere.js'
import { jumpGravity, launch } from './meadow.js'

import { colors, compare, periods, difficulties, defaultDifficulty } from './grid.js'
import { syncDriver, strategyRow, planPasses, makeField, driveCPU, receivePose, follow, relative } from './field.js'
import { shoulder, deflect, runoffOffset } from './runoff.js'
import { Replay, StageStats } from './replay.js'
import { broadcast } from './broadcast.js'
import { RaceStart } from './start.js'
import { startArch, flyover } from './gantry.js'
import { helicopter } from './helicopter.js'
import { contact, wear } from './contact.js'
import { rivals } from './rivals.js'
import { joinRoom } from './multiplayer.js'

const $ = (id) => document.getElementById(id)
const navigatorCalls = coDriver($('call'))
const icons = {
  players: 'M10 8a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM1 20v-2a6 5 0 0 1 12 0v2M16 5a3 3 0 1 1 0 6m0 3q6 0 6 6',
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
// A battered car loses first the left, then both headlights.
function headlampIntensity(side) {
  const night = timeOfDay === 'Night'
  const base = night ? 630 : timeOfDay === 'Sunset' ? 90 : 48 * cloudOf(climate)
  return base * (me.damage > 0.8 || me.damage > 0.45 && side < 0 ? 0 : 1)
}
const particles = precipitation(scene), overcast = new T.Color(0xaacaff)
// weather is the chosen setting; climate is what it is doing right now.
let weather = conditions[0], climate = weather, timeOfDay = 'Day', gust = 1, nextSky = 0
function followWeather() {
  climate = conditionAt(weather, elapsed, world)
  if (climate.name === 'Snowstorm') climate = { ...climate, depth: min(1, elapsed / 90) }
  // Relighting a few times a second is smooth enough for a 12 second change.
  if ((!weather.changing && !climate.depth) || elapsed < nextSky) return
  nextSky = elapsed + 0.2
  relight()
}
function applyWeather() {
  nextSky = 0
  climate = conditionAt(weather, elapsed || 0, world)
  if (climate.name === 'Snowstorm') climate = { ...climate, depth: min(1, (elapsed || 0) / 90) }
  relight()
  $('weather').title = `Weather (T): ${weather.name} · ${timeOfDay}`
  $('weather').classList.toggle('active', timeOfDay !== 'Day' || weather !== conditions[0])
}
function relight() {
  const night = timeOfDay === 'Night', sunset = timeOfDay === 'Sunset'
  const azimuth = world.free ? -0.79 : stage === 1 ? 0.46 : [0.65, -0.35, 0.74, 0.09][world.theme]
  const altitude = world.free ? 0.43 : [0.38, 0.17, 0.34, 0.235][world.theme]
  const bearing = sunset ? atan(world.slope(0)) + 0.24 : azimuth
  sunDirection.set(sin(bearing), sunset ? 0.105 : altitude, -cos(bearing)).normalize()
  world.setWeather(climate, night, sunset, sunDirection)
  car.mud.rain.value = rainOf(climate)
  for (const { light } of headlights) light.intensity = night ? 630 : sunset ? 90 : 48 * cloudOf(climate)
  const by = (clear, dull) => clear + (dull - clear) * cloudOf(climate)
  scene.environmentIntensity = night ? 0.018 : world.space ? 0.16 : sunset ? 0.26 : by(0.65, 0.42)
  sun.intensity = night ? 0.035 : by(sunset ? 4.8 : [5.65, 5.35, 4.65, 5.1][world.theme], 0.68)
  sun.color.set(night ? 0x829aca : sunset ? 0xff913f : [0xffedc8, 0xffca88, 0xffedae, 0xffdeb0][world.theme])
  if (!night && !sunset) sun.color.lerp(overcast, cloudOf(climate))
  ambient.intensity = night ? 0.045 : sunset ? 0.76 : by(1.02, 1.38)
  ambient.color.set(night ? 0x86a3cf : sunset ? 0xb6b6ec : 0xe0efff)
  fill.intensity = night ? 0.035 : sunset ? 0.32 : by(0.48, 0.56)
  fill.color.set(sunset ? 0xffbf92 : 0xd3e6ff)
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
const punctureWheel = car.wheels.find(w => w.z < 0 && w.s < 0)
const roost = createRoost(scene)
const start = new RaceStart()
const arch = startArch(scene)
const filmCrew = helicopter(scene)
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
    return [X, world.surface(S, X) + 0.027, -S, finishAt(world, S, X, climate).track]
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
function puff(X0 = x, S0 = s, angle = heading, brake = braking, slide = lateral) {
  if (world.space || (flight && X0 === x)) return
  const side = (Math.random() < 0.5 ? -1 : 1) * (1 + Math.random() * 0.35)
  const X = X0 + side * cos(angle) - 1.5 * sin(angle)
  const S = S0 - 1.5 * cos(angle) - side * sin(angle)
  const ground = finishAt(world, S, X, climate)
  const smoke = !ground.fragments && (brake || abs(slide) > 3)
  const strength = climate.wet > 0.5 ? 0.42 : smoke ? 0.35 : ground.plume
  if (!strength) return
  const p = dust[next++ % dust.length]
  p.strength = strength
  p.visible = true
  p.life = 1
  p.material.rotation = Math.random() * 2 * PI
  p.spread = side * (0.38 + Math.random() * 0.68)
  p.position.set(X, world.surface(S, X) + 0.16, -S)
  p.material.color.copy(ground.color).lerp(snowColor, climate.wet > 0.5 ? 0.83 : 0.24)
  if (timeOfDay === 'Night') p.material.color.multiplyScalar(0.055)
}
let pad = readPad(), padDevice
const keys = {},
  throttle = () => (keys.KeyW || keys.ArrowUp ? 1 : pad.gas),
  handbrake = () => keys.Space || pad.hand,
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
let cameraLoad, brakeHold, drift, stall, flip, soaked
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
let nextPlan = 0, nextBump = 0
let difficulty = localStorage.getItem('ridgeline.difficulty')
if (!difficulties.includes(difficulty)) difficulty = defaultDifficulty
let solo = localStorage.getItem('ridgeline.solo') === 'true'
let field = [], others = [], me, link, room, seat = 0, green, sent
const drawRivals = rivals(scene, car, $('hud'))
const live = () => green !== undefined
const tape = new Replay()
let stats, classificationTime
const replay = broadcast(car, cam, tape, clock, () => menu('Stage complete'))
const raceSeconds = () => (performance.now() - green) / 1000

function leave() {
  link?.close()
  link = room = green = undefined
  seat = 0
  $('hud').classList.remove('live')
  reset()
}

function connect(code) {
  const name = $('driver').value.trim()
  localStorage.setItem('ridgeline.driver', name)
  const settings = { stage: max(stage, 0), weather: conditions.indexOf(weather), period: timeOfDay, difficulty }
  initAudio()
  menu('Connecting', leave)
  link = joinRoom(settings, code, name, message => {
    switch (message.type) {
      case 'seat':
        seat = message.id
        break
      case 'lobby':
        room = message
        room.host = room.players[0].id
        menu('Race room', leave)
        break
      case 'load':
        green = Infinity
        weather = conditions[room.settings.weather]
        timeOfDay = room.settings.period
        $('hud').classList.add('live')
        select(room.settings.stage)
        initAudio()
        // Allow a frame for the track and materials to compile before reporting ready.
        requestAnimationFrame(() => requestAnimationFrame(() => link?.send({ type: 'ready' })))
        break
      case 'start':
        green = performance.now() + message.countdown
        break
      case 'drive':
        if (message.id === seat) {
          me.time = message.time
          if (dialog.open && finished && $('finishTime')) showResult()
        }
        else if (message.time || message.revision >= field[message.id].revision)
          receivePose(field[message.id], message.pose, message.time, message.stamp)
        break
      case 'strategy':
        for (const row of message.rows) {
          const p = field[row[0]]
          if (p?.cpu) syncDriver(p, row, world)
        }
        break
      case 'contact':
        applyContact(message.hit)
        break
      case 'out':
        room.host = message.host
        if (!message.finished) field[message.id].out = true
        break
    }
  }, reason => {
    leave()
    menu('Multiplayer')
    $('connection').textContent = reason
  })
}

function showResult() {
  const duration = me.time ?? elapsed
  const rank = [...field].sort(compare).indexOf(me) + 1
  $('menu-title').textContent = !others.length ? 'Time trial' : rank === 1 ? 'Victory' : 'P' + rank + ' Finish'
  $('finishTime').textContent = clock(duration)
  const times = stats.sectors(duration)
  for (const [i, time] of times.entries()) $('sector' + i).textContent = clock(time)
}

function openReplay() {
  resume()
  dust.forEach(p => p.visible = false)
  roost.reset()
  skid.visible = false
  replay.open()
}

function recordFinish(dt) {
  if (!started || world.free) return
  for (const p of others) p.spin = (p.spin ?? 0) - p.speed * dt * 1.92
  if (!finished && !tape.due(elapsed)) return
  Object.assign(me, { y: car.root.position.y - 1, heading, pitch, roll, tip: car.root.rotation.z, speed: v, brake: braking })
  const wheels = car.wheels.flatMap(({hub, tire}) =>
    [hub.position.y, hub.rotation.y, hub.rotation.z, tire.rotation.x])
  tape.add(elapsed, field, wheels)
}

function standings(target, results = false) {
  const sorted = [...field].sort(compare)
  const place = sorted.indexOf(me) + 1
  const rows = sorted.map((p, i) => {
    const gap = Math.round(p.s - me.s)
    const status = p.out ? 'DNF' : p.time ? clock(p.time)
      : results ? Math.floor(p.s) + ' m' : p === me ? (p.name === 'You' ? '—' : 'YOU') : (gap > 0 ? '+' : '') + gap + ' m'
    return `<div class="standing ${p === me ? 'mine' : ''}" style="--car:${p.color}">
      <b>${i + 1}</b><span>${p.name}${p.cpu ? ' <sub>AI</sub>' : ''}</span><strong>${status}</strong></div>`
  }).join('')
  const markup = `<div class="place">P${place} <span>/ ${field.length}</span> <small>${live() ? 'LIVE' : 'RACE'}</small></div>${rows}`
  if (target.dataset.last !== markup) {
    target.innerHTML = markup
    target.dataset.last = markup
  }
}

function impactFeedback(strength) {
  if (strength < 1.2) return
  shake = max(shake, min(0.72, strength / 26))
  if (elapsed < nextBump) return
  nextBump = elapsed + 0.16
  padDevice?.vibrationActuator?.playEffect('dual-rumble', {
    duration: 150,
    strongMagnitude: min(1, strength / 22),
    weakMagnitude: min(0.6, strength / 30),
  })
  if (sound && !dialog.open) audio?.hit(strength / 15, strength > 8)
}

function applyContact([id, distance, across, speed, shove, impact, tick, revision]) {
  const p = field[id]
  if (p.out || p.time || revision <= p.revision) return
  p.revision = revision
  if (p === me) {
    if (finished) return
    // Correct the separation without rewinding a moving car by a full
    // network round trip. The next drive packet acknowledges this impulse.
    const lag = clamp(raceSeconds() - tick / 60, 0, 0.12)
    s = clamp(distance + speed * cos(heading) * lag, 0, lengths[stage])
    x = across + speed * sin(heading) * lag
    v = speed
    me.shove = shove
    wear(me, impact)
    impactFeedback(impact)
    sent = -1
  } else {
    Object.assign(p, { s: distance, x: across, speed, shove, tick, goal: null })
    wear(p, impact)
    if (p.cpu) p.y = world.surface(distance, across)
  }
}

function moveField(dt, seconds) {
  for (const p of others) {
    if (p.cpu) driveCPU(p, world, weather, lengths[stage], seconds)
    else if (p.goal) follow(p, dt, seconds)
    else if (p.revision && !p.out && !p.time) {
      // Coast between an impact and the first acknowledged pose.
      p.x += (p.speed * sin(p.heading) + p.shove * cos(p.heading)) * dt
      p.s += (p.speed * cos(p.heading) - p.shove * sin(p.heading)) * dt
      p.shove *= Math.exp(-4 * dt)
    }
  }
  if (!others.length || (live() && room.host !== seat)) return
  Object.assign(me, { s, x, y: chassisBase() + rideHeight, heading, pitch, speed: v, slide: -lateral })
  if (seconds >= nextPlan && seconds > 0) {
    planPasses(field, world, seconds)
    nextPlan = seconds + 0.2
    if (live()) link.send({ type: 'strategy', rows: others.filter(p => p.cpu)
      .map(strategyRow) })
  }
  for (let i = 0; i < field.length; i++) {
    const a = field[i]
    if (a === me && finished) continue
    for (let j = i + 1; j < field.length; j++) {
      const b = field[j]
      if (b === me && finished) continue
      if (contact(world, a, b) === undefined) continue
      a.goal = b.goal = null
    }
  }
  if (me.touched) {
    s = me.s
    x = me.x
    v = me.speed
    impactFeedback(me.impact)
    me.impact = 0
  }
}

function advanceField() {
  const seconds = live() ? max(0, raceSeconds()) : elapsed
  Object.assign(me, { s, x })
  for (const p of field) {
    if (!p.touched) continue
    if (live() && p !== me) {
      link.send({ type: 'contact', hit: [p.id, min(lengths[stage], p.s), p.x, p.speed,
        p.shove, p.impact, p.cpu ? p.tick : Math.floor(seconds * 60), ++p.revision] })
    }
    p.impact = 0
    p.touched = false
    sent = -1
  }
  if (live() && seconds > 0 && !me.time && (finished || seconds - sent >= 0.05)) {
    sent = seconds
    // Guests pivot at ground level, so lift a tipped car clear of the road.
    const tip = car.root.rotation.z
    link.send({ type: 'drive', revision: me.revision, pose: [s, x,
      flip ? car.root.position.y - cos(tip) : chassisBase() + rideHeight,
      heading, pitch, roll + tip, dialog.open ? 0 : v, Number(braking), me.shove, -lateral] })
  }
  if (finished && !live()) me.time = elapsed
  if (dialog.open && $('results')) {
    standings($('results'), true)
    if (finished && $('finishTime')) showResult()
  }
}

function reset(showIntro = false) {
  silence()
  replay.close()
  skid.visible = true
  stats = new StageStats()
  tape.clear()
  nextPlan = nextBump = 0
  field = makeField(world, live() ? room.players : [{ id: 0, name: 'You' }],
    world.free || (solo && !live()) ? 1 : colors.length, live() ? room.settings.difficulty : difficulty)
  me = field[seat]
  others = field.filter(p => p !== me)
  start.reset(others.length > 0, showIntro === true && !matchMedia('(prefers-reduced-motion: reduce)').matches)
  $('eventName').textContent = stages[stage] ?? ''
  $('eventDetail').textContent = world.free ? '' :
    [(lengths[stage] / 1000).toFixed(2) + ' KM', weather.name, timeOfDay].join('  /  ')
  $('eventNumber').textContent = 'STAGE 0' + (stage + 1) + '   •   ' + field.length + ' DRIVERS'
  car.paint.color.set(me.color)
  s = me.s
  x = me.x
  sent = -1
  heading = yaw = me.heading
  $('order').hidden = !others.length
  $('lights').hidden = true
  $('online').textContent = live() ? 'Room ' + room.code : 'Multiplayer'
  $('online').insertAdjacentHTML('afterbegin', icon('players'))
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
  stall = flip = nextSky = 0
  car.mud.snow.value = 0
  if (weather.changing || climate.depth) applyWeather()
  brakeHold = false
  roost.reset()
  world.roadside?.reset()
  world.update(s, x)
  if (!world.free) navigatorCalls.start(world, lengths[stage])
  suspension(0, 0)
  lastTracks = null
  born.array.fill(-10)
  born.needsUpdate = true
  finished = started = braking = false
  car.body.rotation.set(0, 0, 0)
  car.root.rotation.z = 0
  dust.forEach((p) => (p.visible = false))
  $('notice').textContent = ''
  resume()
}
// Right the car on the road at its current distance. The race clock keeps
// running, so being stuck already cost the time it cost.
function recover() {
  x = world.center(s)
  heading = yaw = atan(world.slope(s))
  v = lateral = turnRate = drift = cameraLoad = shake = flash = 0
  me.shove = 0
  flight = null
  verticalSpeed = pitchRate = rollRate = 0
  stall = flip = 0
  brakeHold = false
  suspension(0, 0)
  sent = -1
  if (sound) audio?.hit(0.35)
  for (let i = 0; i < 10; i++) puff()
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
  reset(true)
}
function resume() {
  dialog.close()
  document.activeElement?.blur()
  clearKeys()
}
function menu(type, back = resume, focusIndex = 0) {
  silence()
  clearKeys()
  if (live()) type = finished ? 'Stage complete' : 'Live race'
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
  function levelButton(current, inRoom) {
    const label = () => 'AI difficulty · ' + current
    const picker = button(label(), () => {
      current = difficulties[(difficulties.indexOf(current) + 1) % difficulties.length]
      difficulty = current
      localStorage.setItem('ridgeline.difficulty', current)
      picker.textContent = label()
      if (inRoom) link.send({ type: 'difficulty', difficulty })
      else for (const p of field) p.difficulty = difficulty
    })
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
  if (type === 'Multiplayer') {
    article.insertAdjacentHTML('beforeend', `<p id="connection">Up to four friends on an eight-car grid. AI fills empty seats. Car contact is enabled.</p>
      <label>Driver name<input id="driver" maxlength="12" placeholder="Driver"></label>`)
    $('driver').value = localStorage.getItem('ridgeline.driver') || ''
    button('Create room', () => connect(''))
    article.insertAdjacentHTML('beforeend', '<label>Room code<input id="code" maxlength="4" placeholder="0000" autocomplete="off"></label>')
    button('Join room', () => {
      const code = $('code').value.trim().toUpperCase()
      if (/^[0-9A-F]{4}$/.test(code)) connect(code)
      else $('connection').textContent = 'Enter the four characters shown on the host screen.'
    })
    button('Back', back)
  } else if (type === 'Connecting') {
    button('Cancel', leave)
  } else if (type === 'Race room') {
    const { stage, weather, period } = room.settings
    article.querySelector('.menu-help').textContent = [stages[stage], conditions[weather].name, period].join(' / ')
    article.firstChild.style.setProperty('--scene', image('stage' + stage))
    article.insertAdjacentHTML('beforeend', `<small>ROOM CODE</small><h1>${room.code}</h1>
      <p>Open this game on another device and choose Multiplayer → Join room.</p>`)
    for (const p of room.players) {
      const row = document.createElement('div')
      row.className = 'standing'
      row.style.setProperty('--car', colors[p.id])
      row.textContent = p.name + (seat === p.id ? ' · YOU' : '') + (p === room.players[0] ? ' · HOST' : '')
      article.append(row)
    }
    if (room.host === seat) {
      button('Start race', () => link.send({ type: 'launch' }))
      levelButton(room.settings.difficulty, true)
    } else article.insertAdjacentHTML('beforeend', `<p>AI difficulty · ${room.settings.difficulty} · Waiting for host to start</p>`)
    button('Leave room', leave)
  } else if (type === 'Stage complete') {
    dialog.classList.add('finish')
    article.querySelector('small').textContent = others.length ? 'RACE RESULTS   /   ' + me.difficulty.toUpperCase() : 'STAGE COMPLETE'
    article.insertAdjacentHTML('beforeend', `<section class="summaryPanel">
      <small>Stage time</small><strong id="finishTime"></strong>
      <div class="metrics"><span>Top speed<b>${Math.round(stats.topSpeed)} km/h</b></span>
      <span>Air time<b>${stats.airTime.toFixed(1)} s</b></span></div>
      ${[0,1,2].map(i => `<div class="sector">Sector 0${i+1}<b id="sector${i}"></b></div>`).join('')}
      </section>${others.length ? '<div id="results"></div>' : ''}`)
    showResult()
    if (tape.count > 1) button('Watch replay', openReplay)
    if (live()) button('Leave race', leave)
    else {
      button('Next stage', () => select((stage + 1) % stages.length))
      button('Restart stage', reset)
      submenu('Select stage', 'Stages')
    }
  } else if (live()) {
    article.insertAdjacentHTML('beforeend', '<p>The race clock keeps running.</p>')
    button('Continue racing', resume)
    article.insertAdjacentHTML('beforeend', `<p>AI difficulty · ${room.settings.difficulty}</p>`)
    article.insertAdjacentHTML('beforeend', '<div id="results"></div>')
    button('Leave race', leave)
  } else if (forecast) {
    let selected = weather, period = timeOfDay
    const times = periods.map((name, i) => {
      const b = button(name, () => {
        period = name
        updateOptions()
      })
      b.className = 'period'
      b.style.setProperty('--scene', image(['weather0', 'sunset', 'weather7'][i]))
      return b
    })
    const descriptions = ['Full visibility', 'Strong crosswinds', 'Wet surface', 'Severe gusts', 'Snow cover', 'Low visibility', 'Blowing sand', 'Storms come and go']
    const options = conditions.map((condition, i) =>
      card(condition.name, condition.fog ? `${condition.fog} m visibility` : 'Open view',
        `${descriptions[i]} · ${condition.grip < 0.8 ? 'Low' : condition.grip < 1 ? 'Reduced' : 'Full'} grip`, condition.changing ? 'stage0' : `weather${i}`, () => {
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
    button('Resume', resume)
    button(world.free ? 'Reset car' : 'Restart stage', reset)
    submenu('Multiplayer', 'Multiplayer')
    if (!world.free) button(solo ? 'Race with AI' : 'Solo time trial', () => {
      solo = !solo
      localStorage.setItem('ridgeline.solo', solo)
      reset()
    })
    if (others.length) levelButton(difficulty, false)
    if (!world.free) button('Free Roam', () => select(-1))
    submenu('Select stage', 'Stages')
    submenu(`Weather · ${weather.name} · ${timeOfDay}`, 'Weather')
    const graphics = button(`Graphics · ${quality}`, () => {
      quality = qualityModes[(qualityModes.indexOf(quality) + 1) % qualityModes.length]
      localStorage.setItem('ridgeline.graphics', quality)
      graphics.textContent = `Graphics · ${quality}`
      configureGraphics()
    })
    article.insertAdjacentHTML(
      'beforeend',
      '<p>WASD / Arrows · Space handbrake · C camera<br>R recover · M sound · T weather · G stages · F free roam<br>H hide/show HUD<br>Pad: triggers + left stick · A handbrake · Y camera<br>View recover · Menu pause</p>',
    )
  }
  dialog.oncancel = (e) => {
    e.preventDefault()
    if (type !== 'Stage complete') back()
  }
  dialog.onkeydown = (e) => {
    if (document.activeElement?.tagName === 'INPUT') {
      if (e.code === 'Enter') {
        e.preventDefault()
        buttons[document.activeElement.id === 'code' ? 1 : 0].click()
      }
      return
    }
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') {
      e.preventDefault()
      if (!e.repeat) document.activeElement.click()
      return
    }
    if (e.code === 'KeyP' && !finished && (!link || live())) {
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
  if ($('results')) standings($('results'), true)
  if (!dialog.open) dialog.showModal()
  buttons[focusIndex].focus()
}
$('skip').onclick = () => start.skip(live())
$('online').onclick = () => menu('Multiplayer')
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
  if (replay.active) {
    if (e.code === 'Enter' && document.activeElement?.tagName === 'BUTTON') return
    if (e.code !== 'Tab') {
      e.preventDefault()
      replay.key(e.code)
    }
    return
  }
  if (e.code === 'Enter' && !$('skip').hidden) {
    e.preventDefault()
    start.skip(live())
    return
  }
  if (live() && ['KeyG', 'KeyT', 'KeyF'].includes(e.code)) return
  if (e.code === 'KeyL') return menu('Multiplayer')
  if (e.code === 'KeyR') {
    // Mid-run the key recovers in place; a deliberate restart lives in
    // the pause menu. Live rooms never reset locally.
    if (started && !finished && !world.free) return recover()
    return live() ? undefined : reset()
  }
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
  if (!replay.active && (started || start.signal) && !dialog.open) menu('Paused')
}
// A Bluetooth pad dropping out mid-stage pauses, just like losing focus.
window.addEventListener('gamepaddisconnected', window.onblur)
function pollPad() {
  const before = pad.pressed
  const pads = document.hasFocus() ? [...(navigator.getGamepads?.() ?? [])] : []
  padDevice = pads.find(supported)
  pad = readPad(padDevice)
  for (const code in pad.pressed) {
    if (!pad.pressed[code] || before[code]) continue
    initAudio()
    const press = new KeyboardEvent('keydown', { code, cancelable: true })
    if (!dialog.open) {
      if (replay.active || code.startsWith('Key') || code === 'Enter') window.dispatchEvent(press)
    } else if (code === 'Escape') dialog.dispatchEvent(new Event('cancel', { cancelable: true }))
    else dialog.dispatchEvent(press)
  }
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
function scrape(impact, side, dt) {
  // A grazing contact costs little speed. Even sustained wall contact
  // leaves steering available without resetting heading or drift.
  if (impact <= 0) return
  const dir = Math.sign(v)
  turnRate -= side * dir * min(1, impact / 4) * dt * 14
  if (flash > 0 || impact < 1.5) return
  flash = 0.26
  wear(me, impact)
  v -= dir * min(abs(v) * 0.68, impact * 0.68)
  me.shove -= side * min(5, impact * 0.3)
  impactFeedback(impact)
  for (let j = 0; j < min(8, impact); j++) puff()
}

function roadEdge(previous, previousX, dt, margin) {
  const center = world.center(s)
  const offset = x - center
  const before = previousX - world.center(previous)
  const side = Math.sign(offset)
  if (world.space || stage === 3) {
    const limit = world.space ? 6.7 : 3.97
    if (abs(offset) > limit) {
      const normalSpeed = side * (offset - before) / dt / Math.hypot(1, world.slope(s))
      x = center + side * limit
      scrape(normalSpeed, side, dt)
    }
    return
  }
  x = center + runoffOffset(before, offset, margin.outer)
  if (flight || abs(offset) < 5) return
  for (const [start, chunk] of world.chunks) {
    if (s < start - 7 || s > start + 107) continue
    for (const [z, X, r] of chunk.objects) {
      const hit = deflect(x, s, previousX, previous, X, z, r + 1.3, dt)
      if (!hit) continue
      x = hit.x
      s = max(0, hit.s)
      scrape(hit.impact, side, dt)
    }
  }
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
  const h = chassisBase(), local = world.surface(s, x) - h
  let lift = 0,
    tilt = 0,
    bank = 0
  for (const wheel of car.wheels) {
    const dx = wheel.s * 1.15
    const X = x + dx * cos(heading) - wheel.z * sin(heading)
    const S = s - wheel.z * cos(heading) - dx * sin(heading)
    // More than a metre between a tire and the ground under the car means
    // a near-vertical face, not suspension travel. Cap it so the pose
    // cannot explode, while the car still climbs with the bank itself.
    wheel.contact = clamp(tireFloor(X, S, heading + (wheel.z < 0 ? steer * 0.43 : 0)) - h, local - 1, local + 1)
    wheel.ground = finishAt(world, S, X, climate)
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
    // Throttle lifts the nose and brake drops it, so a jump can be
    // steered onto the landing slope.
    const bias = (throttle() ? 0.15 : 0) - (keys.KeyS || keys.ArrowDown || pad.brake ? 0.15 : 0)
    pitch += (clamp(atan(flight.vy / max(v, 1)) + bias, -0.27, 0.33) - pitch) * dt * 5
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
    // A nose planted far off the landing slope bruises the car, and a
    // very hard hit onto a steep hillside can tip it onto its side.
    // Long-travel suspension soaks up the first 8 m/s of any landing.
    wear(me, impact - 8)
    const mismatch = max(0, abs(pitch - slope) - 0.2)
    if (mismatch > 0) wear(me, mismatch * 12)
    const hillside = atan(fieldGrade(heading + PI / 2, 1.15))
    if (impact > 8 && abs(hillside) > 0.38) {
      flip = Math.sign(hillside)
      shake = max(shake, 0.5)
    }
    roost.emit(0, world, climate, x, s, heading, v, 0, true)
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
  const gas = flip ? 0 : throttle(),
    brake = flip ? 0 : keys.KeyS || keys.ArrowDown ? 1 : pad.brake,
    hand = flip ? false : handbrake()
  if (gas || brake || live() || start.enabled && start.ready) started = true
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
  const offset = x - world.center(s)
  const margin = world.free || world.space || stage === 3 ? null : shoulder(world, offset, v)
  const off = margin && abs(offset) > 4.7
  const surface = surfaceAt(world, s, climate)
  const punctured = me.damage > 0.7
  // Deeper water under one side drags that side and pulls the nose round.
  let water = 0, pull = 0
  if (world.puddles && !flight && climate.wet > 0.3) {
    for (const wheel of car.wheels) {
      const X = x + wheel.s * 1.15 * cos(heading) - wheel.z * sin(heading)
      const S = s - wheel.z * cos(heading) - wheel.s * 1.15 * sin(heading)
      const depth = world.puddles.depth(S, X, climate.wet)
      water += depth / 4
      pull += wheel.s * depth / 4
      if (depth > 0.15 && abs(v) > 4 && Math.random() < dt * 60) {
        roost.splash(world, X, S, heading, v, wheel.s, depth * min(1, abs(v) / 25),
          finishAt(world, S, X, climate).color, quality === 'Performance' ? 4 : 10)
        puff()
      }
    }
    if (water > 0.1 && !soaked && sound) audio?.splash(min(1, abs(v) / 25) * min(1, water * 2))
  }
  soaked = water > 0.1
  const grip = (flight ? 0 : surface.grip * weatherGrip(surface, climate) * (margin?.grip ?? 1)) * (punctured ? 0.9 : 1) *
    (1 - 0.35 * water * min(1, abs(v) / 25))
  const target = flip ? 0 : clamp(Number(!!(keys.KeyD || keys.ArrowRight)) - Number(!!(keys.KeyA || keys.ArrowLeft)) + pad.steer, -1, 1)
  steer += (target - steer) * min(1, dt * 7)
  const dir = Math.sign(v),
    speed = abs(v)
  // Hold at zero after stopping. A fresh brake press engages reverse.
  brakeHold = brake && (brakeHold || v > 0)
  braking = hand || brakeHold
  const force = (brakeHold ? (world.space ? -48 : -36 * surface.brake) * brake : gas ? (world.space ? 27 : 16) * gas : -6 * brake) * (1 - 0.3 * me.damage)
  const grade = world.free ? fieldGrade(heading, 1)
    : (world.height(s + 1) - world.height(s - 1)) * 0.5 * cos(heading)
  const resistance =
    0.00285 * v * v + (flight ? 0 : surface.drag + (margin?.drag ?? 0) + (hand ? 13 : 0) + (flip ? 14 : 0) + waterDrag(water, speed) + 9.81 * grade * dir)
  const oldV = v
  v = clamp(dir * max(0, speed - dt * resistance) + force * grip * dt, brakeHold ? 0 : -10,
    (world.space ? 94 : 69) * (1 - 0.14 * me.damage) * (punctured ? 0.82 : 1))
  if (hand && speed < 0.2) v = 0
  // Break rear traction under power or with a handbrake tap. Rebuild grip
  // progressively so countersteering can catch the slide before it snaps back.
  const corner = T.MathUtils.smoothstep(abs(steer), 0.22, 0.9)
  const breakaway = hand ? 1 : corner * (0.38 + 0.4 * gas)
  const targetDrift = flight ? 0 : breakaway * T.MathUtils.smoothstep(v, 5, hand ? 11 : 19)
  drift += (targetDrift - drift) * (1 - Math.exp(-dt * (targetDrift > drift ? 9 : 2.8)))
  const traction = grip * (1 - 0.25 * min(1, abs(force) / 17))
  const lock = min(world.trial ? 2.2 : 1.6, (world.space ? 58 : world.free ? 47 : 30) / (speed + 2))
  const turn = steer * clamp(v * 0.15, -1, 1) * lock * traction * (1 + drift * (hand ? 0.72 : 0.32))
  const align = world.free ? 0 : (atan(world.slope(s + v * 0.32)) - heading) * min(1, speed / 10) * (1 - drift * 0.68)
  // Only assist well beyond the shoulder. Ease the nose back toward the
  // road tangent without taking over a deliberate drift near the edge.
  const recovery = !flight && margin?.deep
    ? margin.deep * min(speed / 6, 1) * (2.8 * (atan(world.slope(s)) - heading) - Math.sign(offset) * dir * 1.15)
    : 0
  turnRate += (turn + recovery + pull * 0.9 * dir * min(1, speed / 20) + (hand || flight ? 0 : align * (1 + speed * 0.035)) - turnRate) * dt * 11
  heading += turnRate * dt
  if (!world.free) heading = clamp(heading, -1.18, 1.18)
  // On loose ground full lock otherwise sustains a slide even when the
  // driver is actively countersteering back toward the road.
  const edgeGrip = margin ? T.MathUtils.smoothstep(abs(offset), 5, 9)
    : world.space ? T.MathUtils.smoothstep(abs(offset), 5.7, 6.7)
    : stage === 3 ? T.MathUtils.smoothstep(abs(offset), 3, 3.97) : 0
  const counter = !hand && !flight
    ? edgeGrip * max(0, -Math.sign(offset) * steer * dir)
    : 0
  const rearGrip = grip * surface.bite * (6.6 - 5.35 * drift) + counter * 3.4
  lateral += (v * turnRate * (1 + 0.65 * drift) - lateral * rearGrip) * dt
  lateral -= climate.wind * gust * min(speed / 20, 1) * 0.17 * dt
  // A puncture drags its corner: a tug that grows with speed, so it pulls
  // in corners and at pace but never shoves a slow or stopped car.
  if (punctured) lateral -= min(speed / 18, 1) * 2.2 * dt
  lateral = clamp(lateral, -speed * 0.78, speed * 0.78)
  const previous = s, previousX = x
  // Sliding redirects velocity rather than adding speed.
  const travel = dt * abs(v) / max(0.001, Math.hypot(v, lateral))
  x += (v * sin(heading) - lateral * cos(heading)) * travel
  s += (v * cos(heading) + lateral * sin(heading)) * travel
  x += me.shove * cos(heading) * dt
  s -= me.shove * sin(heading) * dt
  me.shove *= Math.exp(-4 * dt)
  if (!world.free) s = max(0, s)
  moveField(dt, elapsed)
  if (world.space) {
    // Heading is relative to the moving road tangent. Leave some steering
    // assistance at low speed, but require turn-in on high-speed bends.
    const change = world.angle(s) - world.angle(previous)
    heading -= change * clamp(speed / 90, 0.32, 1)
    yaw -= change
  }
  if (!world.free && s === 0 && v < 0) v = 0
  if (!flight && !flip && v > 9 && !off) {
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
  if (!world.free) roadEdge(previous, previousX, dt, margin)
  stall = started && !finished && !flight && abs(v) < 1.2 ? stall + dt : 0
  // Touch players have no recover key, so a flipped car rights itself.
  if (flip && stall > 4) {
    if (world.free) flip = 0
    else recover()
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
    // Snow settles on the panels and blows thin at speed.
    const settled = climate.name === 'Snowstorm' ? climate.count / conditions[4].count * (1 - 0.35 * min(1, speed / 40)) : 0
    car.mud.snow.value += (settled - car.mud.snow.value) * dt * 0.05
    for (const wheel of car.wheels) {
      const neutral = rideHeight - wheel.z * Math.tan(pitch) + wheel.s * 1.15 * Math.tan(roll)
      if (wheel.contact < neutral - 0.46) continue
      coat(wheel.layer, wheel.ground, distance, dt, rainOf(climate), true)
      coat(car.mud, wheel.ground, distance / 4, dt / 4, rainOf(climate), false)
    }
    roost.emit(dt, world, climate, x, s, heading, v, slip, false)
  }
  if (!world.free) stats.update(s, lengths[stage], elapsed, v, !!flight, dt)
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
  car.root.rotation.z += (flip * 1.47 - car.root.rotation.z) * min(1, dt * 6)
  car.root.position.set(x, h + pivot + abs(car.root.rotation.z) * 0.34, -s)
  car.root.rotation.y = -heading
  car.body.position.y = rideHeight - pivot - 0.08 * me.damage
  car.body.rotation.set(pitch, 0, roll + 0.05 * me.damage * (me.id % 2 || -1))
  car.body.updateMatrix()
  loosen(car.panels, me.damage)
  world.contactShadow.set(x, -s, cos(heading), sin(heading))
  world.shadowStrength.value = flight ? 1 / (1 + 2.5 * max(0, rideHeight)) : 1
  world.brakeGlow.value = world.shadowStrength.value * (braking ? 1 : 0.15)
  car.halo.opacity = braking ? 1.4 : 0.36
  car.lamp.color.setRGB(braking ? 6 : 1.3, braking ? 0.14 : 0.027, 0.006)
  let raise = 0
  for (const { hub, tire, z, s: side, contact, articulate } of car.wheels) {
    hub.rotation.y = (z < 0 ? -steer * 0.43 : 0) +
      (me.damage > 0.7 && hub === punctureWheel.hub ? sin(elapsed * 33) * 0.05 : 0)
    const neutral = rideHeight - z * Math.tan(pitch) + side * 1.15 * Math.tan(roll)
    const travel = max(contact - neutral, flight ? -0.24 : -0.46)
    hub.rotation.z = side * (0.033 + clamp(travel, -0.46, 0.43) * 0.22)
    hub.position.y = 0.54 + neutral + travel - pivot
    const correction = tireCorrection(hub)
    if (flight || flip) car.root.position.y += correction
    else {
      // Past the end of its travel a wheel lifts the car, not the spring.
      const give = min(correction, 0.2)
      hub.position.y += give
      raise = max(raise, correction - give)
    }
    articulate()
    if (!handbrake() || z < 0) tire.rotation.x -= v * dt * 1.92
  }
  // Rest the belly on a hump between the wheels instead of sinking in.
  if (!flight && !flip) raise = max(raise, world.surface(s, x) - 0.35 - (car.root.position.y - 1))
  car.root.position.y += raise
  roost.update(dt, world)
  if (!flight && !world.space)
    for (let n = speed * dt * (2.5 + drift * 1.5); n > Math.random(); n--) puff()
  for (const p of dust)
    if (p.visible) {
      p.life -= dt * 1.3
      p.position.y += dt * 0.75
      p.position.x += dt * (p.spread + climate.wind * gust * 0.17)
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
  const terrainFollow = world.free || world.space || stage === 3 ? 0 :
    T.MathUtils.smoothstep(abs(x - world.center(s)), 4, 7)
  const dist = [7.35 - rush * 1.05, 4.85 - rush * 0.48, -0.96][view]
    + cameraLoad * [1.18, 0.65, 0.08][view]
  const cameraHeight = [2.84 - rush * 0.36, 1.82, 1.46][view]
  const vibration = (shake * 0.28 + rush * 0.018) * (Math.random() - 0.5)
  cam.position.set(
    x - sin(yaw) * dist,
    h +
      cameraHeight +
      rideHeight * (view === 2 || airborne ? 1 : 0.32 + 0.68 * terrainFollow) -
      Math.tan(cameraGrade) * dist +
      vibration,
    -s + cos(yaw) * dist,
  )
  // Keep the chase camera above the backslope when crossing sharp crests.
  const followSlope = world.free || world.trial || world.desert || world.winter
  const follow = followSlope ? 1 : terrainFollow
  if (follow) {
    const floor = world.surface(-cam.position.z, cam.position.x)
    cam.position.y += follow * max(0, floor + (view === 2 ? 1.1 : 1.55) - cam.position.y)
  }
  const normalPitch = cameraGrade - [0.115 - rush * 0.045, 0.042, 0.055][view]
  const aimHeight = T.MathUtils.lerp(h + (airborne ? rideHeight : terrainFollow * rideHeight) + 1.65,
    car.root.position.y, min(1, abs(car.root.rotation.z) / 1.47))
  const cameraPitch = view === 2 ? normalPitch :
    T.MathUtils.lerp(normalPitch, atan((aimHeight - cam.position.y) / dist), follow)
  cam.rotation.order = 'YXZ'
  cam.rotation.set(
    cameraPitch + cameraLoad * 0.024,
    -yaw,
    lateral * 0.004 + vibration * 0.1,
  )
  if (start.intro) flyover(cam, world, start.intro)
  cam.updateMatrixWorld()
  sunScreen.copy(cam.position).addScaledVector(sunDirection, 180).project(cam)
  sun.target.position.set(x, h + (airborne ? rideHeight : 0), -s - (world.free ? 0 : 10))
  sun.position.copy(sun.target.position).addScaledVector(sunDirection, 56)
  for (const { side, light } of headlights) {
    const aim = heading + side * 0.065
    light.intensity = headlampIntensity(side)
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
  const revving = !start.ready && start.remaining <= 3
  if (revving) rpm = 0.14 + throttle() * (0.68 + 0.06 * sin(start.remaining * 23))
  arch(world, s, start.signal, start.enabled, start.ready)
  const opponent = drawRivals(others, world, cam, s, x, dt, puff, quality)
  if (sound && (started || revving) && !finished)
    audio?.update({
      speed,
      opponent,
      revving,
      gear,
      rpm,
      stage,
      view,
      air: !!flight,
      travel: verticalSpeed,
      gas: throttle(),
      slip: braking ? Math.sign(lateral || 1) * speed * 0.22 : lateral,
    })
}
const ctx = $('map').getContext('2d')
function hud(slipAngle) {
  if (others.length) standings($('order'))
  const presenting = start.intro > 0.05
  $('hud').classList.toggle('presenting', presenting)
  $('intro').hidden = !presenting
  $('skip').hidden = !presenting && (live() || !start.signal || start.ready)
  if (!$('skip').hidden) $('skip').textContent = presenting ? 'Skip intro  ›' : 'Start now  ›'
  const lights = $('lights')
  lights.hidden = !start.signal
  lights.dataset.signal = start.signal
  $('countdown').textContent = start.ready ? 'GO' : Math.ceil(start.remaining)
  if (!world.free) {
    navigatorCalls.update(s, v)
    $('timer').textContent = clock(elapsed)
    $('progress').style.width = (s / lengths[stage]) * 100 + '%'
  }
  $('speed').textContent = Math.round(abs(v) * 3.6)
  $('speed').style.color = me.damage > 0.7 ? '#ff6a52' : ''
  $('gear').textContent = gear
  $('notice').textContent =
    flip
      ? 'FLIPPED · R RECOVERS'
      : flight
      ? ''
      : !world.free && !world.space && abs(x - world.center(s)) > 8
        ? (x > world.center(s) ? '‹  ROAD LEFT' : 'ROAD RIGHT  ›')
        : drift > 0.35 && abs(slipAngle) > 0.22
          ? `DRIFT  ${Math.round(abs(slipAngle) * 180 / PI)}°`
          : me.damage > 0.7
            ? 'PUNCTURED TYRE'
            : stall > 2.5
              ? 'STALLED · R RECOVERS'
              : climate.arriving
                ? { Rain: 'RAIN COMING', Snowstorm: 'SNOW COMING', Sandstorm: 'SANDSTORM COMING' }[climate.name]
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
  for (const p of others) {
    if (p.out || p.time || abs(p.s - s) > ahead) continue
    const [dx, dz] = relative(world, s, x, p)
    ctx.beginPath()
    ctx.arc(dx * (world.space ? 0.9 : 3.55), dz * (world.space ? 0.9 : 1.64), 11, 0, 2 * PI)
    ctx.fillStyle = p.color
    ctx.strokeStyle = '#101922'
    ctx.lineWidth = 5
    ctx.fill()
    ctx.stroke()
  }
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
  pollPad()
  if (dialog.open || replay.active) {
    if (live()) {
      const seconds = max(0, raceSeconds())
      if (!finished) elapsed = seconds
      moveField(dt, seconds)
      advanceField()
    } else if (finished && others.some(p => !p.time)) {
      // Let the rest of the field cross the line without advancing the
      // player's timer or writing to the sealed replay.
      const until = classificationTime + min(delta, 0.25)
      while (classificationTime < until) {
        const step = min(1 / 60, until - classificationTime)
        classificationTime += step
        moveField(step, classificationTime)
      }
      advanceField()
    }
    if (replay.active) {
      const focus = replay.draw(min(0.25, delta), world, seat, drawRivals, quality)
      filmCrew(world, focus.s, delta)
      sun.target.position.set(focus.x, focus.y, -focus.s)
      sun.position.copy(sun.target.position).addScaledVector(sunDirection, 56)
      for (const {side, light} of headlights) {
        const aim = focus.heading + side * 0.065
        light.intensity = headlampIntensity(side)
        light.position.set(focus.x + 1.78 * sin(aim) + side * 0.69 * cos(aim),
          focus.y + 1.06, -focus.s - 1.78 * cos(aim) + side * 0.69 * sin(aim))
        light.target.position.set(focus.x + 23 * sin(aim), focus.y + 0.28 + 23 * sin(focus.pitch), -focus.s - 23 * cos(aim))
      }
      const night = timeOfDay === 'Night'
      photograph(scene, 0, null, night ? 0.92 : world.winter ? 0.78 : world.desert ? 0.83 : 1,
        world.space ? 0 : (climate.wet || 0) * (stage === 3 ? 1 : 0.44), quality)
      replay.savePhoto(renderer.domElement)
    }
    return
  }
  gust = 1 + 0.4 * sin(now * 0.002) + 0.22 * sin(now * 0.005)
  const night = timeOfDay === 'Night'
  followWeather()
  particles(dt, climate, night, gust)
  // Low frame rates must not make a live car run in slow motion against
  // a wall-clock field. Bound catch-up after a suspended browser tab.
  const previousSignal = start.signal
  start.update(dt, throttle() || keys.KeyS || keys.ArrowDown || pad.brake, live() ? raceSeconds() : undefined)
  if (start.signal && start.signal !== previousSignal && sound) audio?.cue(start.signal === 4)
  let simulation = start.ready ? dt : 0
  if (live()) {
    const seconds = max(0, raceSeconds())
    simulation = min(0.5, delta, max(0, seconds - elapsed))
    elapsed = seconds - simulation
  }
  for (let left = simulation; left > 0; left -= 1 / 120) physics(min(left, 1 / 120))
  world.update(s, x)
  advanceField()
  world.roadside?.update(elapsed)
  tracks()
  const slipAngle = atan(lateral / max(1, abs(v)))
  renderCar(dt, slipAngle)
  filmCrew(world, s, dt)
  recordFinish(dt)
  if (finished) {
    classificationTime = elapsed
    menu('Stage complete')
  }
  hud(slipAngle)
  reflectLandscape()
  photograph(scene, abs(v), night || world.space || cloudOf(climate) > 0.3 ? null : sunScreen,
    night ? 0.92 : world.winter ? 0.78 : world.desert ? 0.83 : 1,
    world.space ? 0 : (climate.wet || 0) * (stage === 3 ? 1 : 0.44), quality)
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
