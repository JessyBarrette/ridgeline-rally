import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const { abs, sin, atan, atan2, hypot, PI } = Math
const jackets = [0xd8362a, 0x2469c9, 0xf0b51d, 0xe9e6dc, 0x2f8f57, 0x7a3fb0, 0x1d2836, 0xf07a26]
const skin = [0xf0c3a0, 0xc98e66, 0x8a5a3c, 0x5a3926]

// One merged figure per role, facing +z. Limbs, clothing and the camera flash
// carry attributes so a whole section animates in the vertex shader.
function figure(role) {
  const parts = []
  function add(geo, x, y, z, color, { cloth = 0, limb = 0, glow = 0, tilt = 0 } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo
    g.deleteAttribute('uv')
    g.rotateX(tilt).translate(x, y, z)
    const n = g.attributes.position.count, c = new T.Color(color)
    const fill = (size, values) => new T.BufferAttribute(
      new Float32Array(n * size).map((_, i) => values[i % size]), size)
    g.setAttribute('color', fill(3, [c.r, c.g, c.b]))
    g.setAttribute('kind', fill(3, [cloth, limb, glow]))
    parts.push(g)
  }
  const tube = (r, length) => new T.CapsuleGeometry(r, length, 2, 6)
  const photo = role === 'photographer'
  for (const side of [-1, 1]) {
    add(tube(0.085, 0.66), side * 0.1, 0.42, 0, 0x27303d)
    if (photo) add(tube(0.06, 0.4), side * 0.17, 1.4, 0.17, 0xffffff, { cloth: 1, tilt: 1.2 })
    else {
      add(tube(0.058, 0.46), side * 0.27, 1.14, 0, 0xffffff, { cloth: 1, limb: side })
      add(new T.IcosahedronGeometry(0.066), side * 0.27, 0.83, 0, skin[0], { limb: side })
    }
  }
  add(tube(0.185, 0.36), 0, 1.15, 0, 0xffffff, { cloth: 1 })
  add(new T.IcosahedronGeometry(0.135, 1), 0, 1.66, 0, skin[role === 'marshal' ? 1 : 0])
  add(new T.SphereGeometry(0.148, 8, 4, 0, 2 * PI, 0, PI * 0.45), 0, 1.69, -0.015, 0x2b211b)
  if (photo) {
    add(new T.BoxGeometry(0.2, 0.15, 0.12), 0, 1.6, 0.25, 0x111317)
    add(new T.CylinderGeometry(0.06, 0.075, 0.34, 8), 0, 1.6, 0.46, 0xd9d9d4, { tilt: PI / 2 })
    add(new T.IcosahedronGeometry(0.22, 1), 0, 1.76, 0.3, 0xffffff, { glow: 1 })
  }
  if (role === 'marshal') {
    for (const y of [1.05, 1.24]) add(new T.CylinderGeometry(0.196, 0.196, 0.05, 8), 0, y, 0, 0xf4f3c8)
    add(new T.CylinderGeometry(0.014, 0.014, 0.95, 5), 0.27, 0.42, 0, 0xd5d5d5, { limb: 1 })
    add(new T.BoxGeometry(0.54, 0.4, 0.015), 0.54, 0.18, 0, 0xffd21c, { limb: 1 })
  }
  const merged = mergeGeometries(parts)
  parts.forEach(g => g.dispose())
  return merged
}

// Pick viewing areas at jumps, the start and the finish, or at regular
// intervals where a stage has no jumps. Everyone stands beyond the furthest
// point a car reaches, and off slopes too steep to stand on.
export function crowd({ stage, length, jumps, city, desert, beach, center, slope, ground, height, surface }) {
  const inner = city ? 6.1 : desert ? 23 : 19.5
  const stops = jumps.length ? jumps.map(lip => lip + 22)
    : Array.from({ length: Math.floor(length / 130) }, (_, i) => 100 + i * 130)
  const steep = (s, dx) => hypot(ground(s, dx + 0.6) - ground(s, dx - 0.6), ground(s + 0.6, dx) - ground(s - 0.6, dx)) / 1.2
  // Lower is better: gentle ground, high enough above the road to be seen.
  function cost(s, side) {
    let sum = 0
    for (const d of [-8, 0, 8]) {
      const rise = ground(s + d, side * (inner + 1)) - height(s + d)
      sum += steep(s + d, side * (inner + 1)) + (rise < 1.5 ? (1.5 - rise) * 0.8 : (rise - 1.5) * 0.06)
    }
    return sum
  }
  const zones = [38, ...stops, length - 14].filter((s, i, all) => s < length - 10 && (!i || s - all[i - 1] > 35))
    .map(s => ({ s, side: beach || cost(s, -1) < cost(s, 1) ? -1 : 1 }))

  const time = { value: 0 }, focus = { value: new T.Vector2() }
  const material = new T.MeshLambertMaterial({ vertexColors: true })
  material.onBeforeCompile = shader => {
    shader.uniforms.crowdTime = time
    shader.uniforms.crowdFocus = focus
    shader.vertexShader = `attribute vec3 kind; uniform float crowdTime; uniform vec2 crowdFocus; varying float flash;
      ` + shader.vertexShader
      .replace('#include <color_vertex>', `#include <color_vertex>
        vColor.rgb = mix(color.rgb, instanceColor.rgb, kind.x);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec2 spot = instanceMatrix[3].xz;
        float phase = fract(sin(dot(spot, vec2(12.99, 78.23))) * 437.5) * 6.28;
        float cheer = 1. - smoothstep(22., 70., distance(spot, crowdFocus));
        float lift = kind.y * (.12 + cheer * (2.35 + .42 * sin(crowdTime * 8. + phase)));
        if (kind.y != 0.) {
          vec2 shoulder = vec2(kind.y * .24, 1.4), arm = transformed.xy - shoulder;
          transformed.xy = shoulder + mat2(cos(lift), sin(lift), -sin(lift), cos(lift)) * arm;
        }
        transformed.y += cheer * .13 * max(0., sin(crowdTime * 7. + phase * 3.));
        transformed.x += .03 * transformed.y * sin(crowdTime * 1.1 + phase);
        flash = kind.z;
        if (kind.z > .5 && (cheer < .2 || fract(crowdTime * .83 + phase) > .07)) transformed = vec3(0., 1.6, .25);`)
    shader.fragmentShader = 'varying float flash;\n' + shader.fragmentShader
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += flash * vec3(5.);')
  }
  const geometry = { spectator: figure('spectator'), marshal: figure('marshal'), photographer: figure('photographer') }
  const dummy = new T.Object3D(), tint = new T.Color()

  // Stable per person, independent of the scenery's random sequence.
  const hash = (s, i) => {
    const n = sin(s * 12.9898 + i * 78.233 + stage * 37.7) * 43758.5453
    return n - Math.floor(n)
  }
  const people = zones.flatMap(({ s, side }) => {
    const list = []
    function stand(role, at, out, i) {
      const dx = side * out
      if (!city && steep(at, dx) > 0.95) return
      list.push({ role, s: at, dx, color: role === 'marshal' ? 0xff5a12 : jackets[Math.floor(hash(at, i) * jackets.length)],
        turn: -side * PI / 2 - atan(slope(at)) + (hash(at, i + 0.3) - 0.5) * 0.7, size: 0.92 + 0.15 * hash(at, i + 0.6) })
    }
    const rows = city ? 2 : 3
    for (let i = 0; i < 24; i++) {
      stand('spectator', s - 8 + 16 * (i + hash(s, i) * 0.7) / 24, inner + 0.8 + (i % rows) * 1 + hash(s, i + 50) * 0.35, i)
    }
    stand('photographer', s - 9.6, inner + 0.5, 90)
    stand('photographer', s + 9.4, inner + 0.5, 91)
    stand('marshal', s - 11.5, inner + 0.4, 92)
    return list
  })

  return {
    people, inner, zones,
    // Keep trees and boulders from hiding or sharing a viewing area.
    clears: (s, dx) => zones.some(z => abs(s - z.s) < 13 && dx * z.side > 0 && abs(dx) < inner + 5),
    section(start, rail) {
      const group = new T.Group()
      for (const role in geometry) {
        const here = people.filter(p => p.role === role && p.s >= start && p.s < start + 100)
        if (!here.length) continue
        const mesh = new T.InstancedMesh(geometry[role], material, here.length)
        here.forEach((p, i) => {
          dummy.position.set(center(p.s) + p.dx, surface(p.s, center(p.s) + p.dx) - 0.05, -p.s)
          dummy.rotation.y = p.turn
          dummy.scale.setScalar(p.size)
          dummy.updateMatrix()
          mesh.setMatrixAt(i, dummy.matrix)
          mesh.setColorAt(i, tint.set(p.color))
        })
        mesh.castShadow = mesh.receiveShadow = true
        group.add(mesh)
      }
      // Posts and tape along the front of each area.
      for (const z of zones) for (let i = 0; i < 9; i++) {
        const s = z.s - 12 + i * 3
        if (s < start || s >= start + 100) continue
        const at = d => [center(d) + z.side * inner, surface(d, center(d) + z.side * inner) + 0.92, -d]
        const [x, y, Z] = at(s)
        rail(false, x, y - 0.45, Z, 0.06, 1.05, 0.06, 0, 0)
        if (i === 8) continue
        const [X, Y, W] = at(s + 3)
        const dx = X - x, dy = Y - y, dz = W - Z, length = hypot(dx, dy, dz)
        rail(true, (x + X) / 2, (y + Y) / 2, (Z + W) / 2, 0.02, 0.09, length,
          atan2(dy, -dz), Math.asin(-dx / length))
      }
      return group
    },
    update(s, x) {
      time.value = (performance.now() * 0.001) % 1000
      focus.value.set(x, -s)
    },
    dispose() {
      material.dispose()
      for (const role in geometry) geometry[role].dispose()
    },
  }
}
