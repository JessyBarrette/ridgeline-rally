import * as T from 'three'
import boulder from './boulder.json'

import { orbitLength } from './grid.js'
const { sin, cos, PI, floor } = Math

export function orbit(scene, texture) {
  const jumps = [], notes = []
  const angles = new Float64Array(orbitLength + 1)
  let bearing = 0
  function bend(start, length, degrees) {
    const angle = degrees * PI / 180
    for (let i = 0; i <= length; i++) {
      const t = i / length
      // Decreasing radius on the return bends, matching the co-driver call.
      const arc = Math.abs(degrees) === 180 ? t * (0.72 + 0.28 * t) : t
      angles[start + i] = bearing + angle * arc
    }
    bearing += angle
    angles.fill(bearing, start + length)
  }
  for (let leg = 0; leg < 4; leg++) {
    const base = leg * 1500
    const side = leg % 2 ? -1 : 1
    jumps.push(base + 170)
    notes.push({ at: base + 170, type: 'jump' })
    const sweep = [32, 44, 53, 39][leg] * side
    bend(base + 555, 85, sweep)
    bend(base + 640, 170, -2 * sweep)
    bend(base + 810, 85, sweep)
    notes.push({ at: base + 555, type: 'chicane', side })
    notes.push({ at: base + 640, type: 'sweep', side: -side })
    notes.push({ at: base + 810, type: 'bend', side })
    bend(base + 955, 55, -side * 23)
    bend(base + 1010, 55, side * 23)
    notes.push({ at: base + 955, type: 'chicane', side: -side })
    if (leg < 3) {
      bend(base + 1200, 300, side * 180)
      notes.push({ at: base + 1200, type: 'hairpin', side })
    }
  }

  // Integrate a metre-spaced centreline. Transform the circuit into the
  // car's local road frame so even 180° turns use the same wheel contacts.
  const xs = new Float64Array(angles.length), zs = new Float64Array(angles.length)
  for (let i = 1; i < angles.length; i++) {
    const a = (angles[i - 1] + angles[i]) / 2
    xs[i] = xs[i - 1] + sin(a)
    zs[i] = zs[i - 1] - cos(a)
  }
  function sample(data, s) {
    const i = T.MathUtils.clamp(floor(s), 0, orbitLength - 1)
    return data[i] + (data[i + 1] - data[i]) * (s - i)
  }
  const angle = (s) => sample(angles, s)
  const elevation = (s) => 6 * sin(s / 110) + 2 * sin(s / 58)
  function height(s) {
    for (const lip of jumps) {
      const d = s - lip
      if (d >= -40 && d <= 34) return elevation(s) + 3.4 * (1 - Math.abs(d) / (d < 0 ? 40 : 34)) ** 2
    }
    return elevation(s)
  }
  function bank(s) {
    return (angle(s - 14) - angle(s + 14)) * 0.55
  }
  const surface = (s, x) => height(s) + x * bank(s)
  const track = new T.Group(), sky = new T.Group()
  const contactShadow = new T.Vector4(), shadowStrength = { value: 1 }, brakeGlow = { value: 0 }
  scene.add(track, sky)
  scene.background = new T.Color(0x07091d)
  scene.fog = new T.Fog(0x231a4a, 195, 350)
  const color = new T.Color()
  const deckMaterial = new T.MeshPhongMaterial({
    vertexColors: true, side: T.DoubleSide, specular: 0x627197, shininess: 48,
    normalMap: texture('asphalt_02_n.webp'), normalScale: new T.Vector2(0.27, 0.27),
  })
  deckMaterial.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { carPose: { value: contactShadow }, shadowStrength, brakeGlow,
      plating: { value: texture('asphalt_02.webp') } })
    shader.vertexShader = 'varying vec2 deckXZ;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\ndeckXZ=(modelMatrix*vec4(position,1.)).xz;',
    )
    shader.fragmentShader = `varying vec2 deckXZ;
      uniform vec4 carPose;
      uniform sampler2D plating;
      uniform float shadowStrength, brakeGlow;\n` + shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `vec2 tile=abs(fract(vNormalMapUv*2.)-.5);
      float groove=smoothstep(.48,.5,max(tile.x,tile.y));
      float lane=abs(vNormalMapUv.x-.5);
      float lamp=step(.42,max(vColor.r,max(vColor.g,vColor.b)));
      vec3 glow=mix(vec3(.05,.65,1.),vec3(1.,.045,.36),step(.5,vNormalMapUv.x));
      float grain=texture2D(plating,vNormalMapUv*3.).r;
      outgoingLight*=.48+grain*4.-.37*groove;
      outgoingLight+=glow*.29*exp(-abs(lane-.46)*42.)*(.25+grain*6.);
      outgoingLight=mix(outgoingLight,3.2*vColor.rgb,lamp);
      vec2 d=deckXZ-carPose.xy;
      vec2 p=vec2(dot(d,carPose.zw),dot(d,vec2(-carPose.w,carPose.z)));
      outgoingLight *= 1.-.92*shadowStrength*(1.-smoothstep(.53,1.3,length(p/vec2(1.8,2.5))));
      outgoingLight += vec3(.37,.012,.024)*brakeGlow*exp(-length((p-vec2(0.,2.))*vec2(.9,1.7)));
      #include <opaque_fragment>`,
    )
  }
  // Split the deck into short batches for frustum culling.
  for (let start = -100; start <= orbitLength; start += 100) {
    const vertices = [], colors = [], indices = [], uv = []
    function strip(i, left, right, low, high, tint) {
      const base = vertices.length / 3
      color.set(tint)
      for (const s of [i, i + 2]) {
        const a = angle(s)
        for (const [x, y] of [[left, low], [right, high]]) {
          vertices.push(sample(xs, s) + x * cos(a), surface(s, x) + y, sample(zs, s) + x * sin(a))
          colors.push(color.r, color.g, color.b)
          uv.push(x / 16 + 0.5, (s + y) / 10)
        }
      }
      indices.push(base, base + 1, base + 2, base + 2, base + 1, base + 3)
    }
    for (let i = start; i < start + 100; i += 2) {
      const ramp = jumps.some((lip) => i >= lip - 40 && i < lip)
      const deck = floor(i / 10) % 2 ? 0x282e49 : 0x303653
      strip(i, -8, 8, 0, 0, deck)
      if (i % 12 === 0) strip(i, -0.09, 0.09, 0.02, 0.02, 0xbfd9ff)
      if (i === orbitLength) {
        for (let k = -8; k < 8; k++) strip(i, k, k + 1, 0.04, 0.04, k % 2 ? 0xffffff : 0x050612)
      }
      for (const side of [-1, 1]) {
        const neon = ramp ? 0xffde36 : side === 1 ? 0xff4bb7 : 0x39f5ff
        const outside = side * bank(i) > 0.03
        strip(i, side * 7.2, side * 7.55, 0.02, 0.02, neon)
        strip(i, side * 8, side * 8, -1.2, 0.6, 0x464473)
        strip(i, side * 8, side * 8, 0.6, 0.84, outside && i % 8 < 4 ? 0xffbd25 : neon)
        if (i % 20 === 0 || (outside && i % 8 === 0))
          strip(i, side * 8, side * 8, 0.84, 2.3, outside ? 0xffbd25 : neon)
        if (ramp && i % 6 === 0) strip(i, side * 2, side * 6, 0.04, 0.04, neon)
      }
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    const mesh = new T.Mesh(geo, deckMaterial)
    mesh.receiveShadow = true
    track.add(mesh)
  }

  // Keep the asteroid belt outside every leg, including the return hairpins.
  const rock = new T.BufferGeometryLoader().parse(boulder)
  const basalt = new T.MeshStandardMaterial({
    map: texture('rock_07.webp'), normalMap: texture('rock_07_n.webp'), color: 0x9892ae,
    roughness: 0.91,
  })
  const dummy = new T.Object3D()
  let seed = 7429
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let start = 0; start < orbitLength; start += 300) {
    const belt = new T.InstancedMesh(rock, basalt, 72)
    let count = 0
    for (let j = 0; j < 72; j++) {
      const i = start + floor(random() * 300)
      const offset = (j % 2 ? 1 : -1) * (27 + 64 * random())
      const x = xs[i] + offset * cos(angle(i)), z = zs[i] + offset * sin(angle(i))
      const r = 0.55 + 14 * random() ** 4
      let clear = true
      for (let k = 0; k <= orbitLength; k += 10) {
        if ((x - xs[k]) ** 2 + (z - zs[k]) ** 2 < (17 + 1.6 * r) ** 2) {
          clear = false
          break
        }
      }
      if (!clear) continue
      dummy.position.set(x, height(i) + 55 * random() - 26, z)
      dummy.scale.set(r, r * (0.55 + random() * 0.5), r)
      dummy.rotation.set(random() * PI, random() * PI, random() * PI)
      dummy.updateMatrix()
      belt.setMatrixAt(count++, dummy.matrix)
    }
    belt.count = count
    track.add(belt)
  }
  const stars = new T.Mesh(new T.SphereGeometry(335, 72, 36), new T.MeshBasicMaterial({
    map: texture('stars.webp'), side: T.BackSide, fog: false, depthWrite: false,
  }))
  stars.material.color.setRGB(0.84, 1.04, 1.72)
  stars.rotation.set(0.15, 0.45, 0.66)
  sky.add(stars)
  const planet = new T.Mesh(new T.SphereGeometry(63, 80, 48), new T.ShaderMaterial({
    uniforms: { clouds: { value: texture('giant.webp') } },
    vertexShader: `varying vec3 n;varying vec2 st;varying float rim;
      void main(){
        n=normal;st=uv;
        vec4 view=modelViewMatrix*vec4(position,1.);
        rim=1.-max(0.,dot(normalMatrix*normal,normalize(-view.xyz)));
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader: `varying vec3 n;varying vec2 st;varying float rim;uniform sampler2D clouds;
      void main(){
        vec3 gas=texture2D(clouds,vec2(st.x-.215,clamp(st.y,.116,.936))).rgb;
        float light=dot(n,normalize(vec3(-1.,.43,.38)));
        vec3 air=vec3(.22,.36,.66)*pow(rim,3.)*smoothstep(-.4,.6,light);
        gl_FragColor=vec4(gas*(.032+1.7*max(.0,light))+.009*vec3(.55,.68,1.)+air,1.);
      }`,
  }))
  planet.position.set(72, 72, -219)
  planet.rotation.z = -0.29
  for (const [inner, outer, opacity] of [[76, 94, 0.55], [97, 100, 0.86], [102, 113, 0.32]]) {
    const ring = new T.Mesh(new T.RingGeometry(inner, outer, 192),
      new T.ShaderMaterial({
        side: T.DoubleSide, transparent: true, depthWrite: false,
        uniforms: { opacity: { value: opacity } },
        vertexShader: `varying vec2 p;
          void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `varying vec2 p;uniform float opacity;
          void main(){
            float r=length(p);
            float dust=.72+.17*sin(r*.89)+.1*cos(r*6.)+.08*sin(r*21.);
            float shadow=smoothstep(-8.,18.,abs(p.y)-58.)+step(p.x,0.);
            gl_FragColor=vec4(vec3(.71,.57,.47)*min(1.,.14+shadow),opacity*dust);
          }`,
      }))
    ring.rotation.x = PI / 2 - 0.12
    planet.add(ring)
  }
  sky.add(planet)
  const moon = new T.Mesh(new T.SphereGeometry(39, 64, 48), new T.MeshStandardMaterial({
    color: 0xaad1ff, map: texture('moon.webp'), bumpMap: texture('moon.webp'), bumpScale: 0.6, fog: false,
  }))
  moon.position.set(-63, 58, 208)
  sky.add(moon)
  return {
    space: true, theme: 3, notes, jumps, angle, height, elevation, surface,
    center: () => 0, slope: () => 0, snowAt: () => 0,
    contactShadow, shadowStrength, brakeGlow,
    setWeather(condition, night, sunset) {
      scene.fog.far = condition.fog ?? 350
      scene.fog.near = condition.fog ? 5 : 195
      scene.background.set(night ? 0x000000 : 0x090b24)
      stars.material.color.setRGB(0.84, 1.04, 1.72)
      if (night) stars.material.color.multiplyScalar(0.065)
      if (sunset) stars.material.color.setRGB(1.55, 0.7, 0.44)
    },
    update(s) {
      const a = angle(s), X = sample(xs, s), Z = sample(zs, s)
      track.rotation.y = sky.rotation.y = a
      track.position.set(-X * cos(a) - Z * sin(a), 0, X * sin(a) - Z * cos(a) - s)
      sky.position.set(0, height(s), -s)
    },
    mapPoint(s, d, x) {
      const a = angle(s), dx = sample(xs, s + d) - sample(xs, s), dz = sample(zs, s + d) - sample(zs, s)
      return [dx * cos(a) + dz * sin(a) - x, dz * cos(a) - dx * sin(a)]
    },
    dispose() {
      scene.remove(track, sky)
      for (const group of [track, sky]) group.traverse((obj) => {
        if (obj.isInstancedMesh) return obj.dispose()
        obj.geometry?.dispose()
        if (obj.material !== deckMaterial) obj.material?.dispose()
      })
      deckMaterial.dispose()
      basalt.dispose()
      rock.dispose()
    },
  }
}
