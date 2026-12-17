import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { bodywork, numberPlate } from './shells.js'
import { paints, accents, rims, stock } from './garage.js'

export function batch(group) {
  const bins = new Map()
  for (const obj of [...group.children]) {
    if (!obj.isMesh) continue
    obj.updateMatrix()
    const geo = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone()
    geo.applyMatrix4(obj.matrix)
    if (!bins.has(obj.material)) bins.set(obj.material, [])
    bins.get(obj.material).push(geo)
    group.remove(obj)
  }
  for (const [mat, list] of bins) {
    const mesh = new T.Mesh(mergeGeometries(list), mat)
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
    list.forEach((g) => g.dispose())
  }
}

export function buggy(reflections) {
  const coating = () => ({ amount: { value: 0 }, color: { value: new T.Color() } })
  const root = new T.Group(),
    body = new T.Group(),
    wheels = [],
    mud = { ...coating(), rain: { value: 0 }, snow: { value: 0 } }
  root.add(body)
  const material = (color, metalness = 0.15, roughness = 0.55) =>
    new T.MeshStandardMaterial({ color, metalness, roughness })
  const paint = new T.MeshPhysicalMaterial({
      color: 0xffa309, metalness: 0.37, roughness: 0.32, clearcoat: 0.92, clearcoatRoughness: 0.14,
    }),
    frame = material(0x24272b, 0.68, 0.39),
    dark = material(0x0c1014),
    steel = material(0xaeb1b5, 0.86, 0.29),
    red = material(0xbc230e, 0.33, 0.31),
    glass = material(0x131f27, 0.45, 0.095),
    accent = material(0x181b20, 0.2, 0.42),
    rim = material(0xaeb1b5, 0.86, 0.29)
  // Packed channels: individual droplets, patchy buildup, and grit.
  const splatter = new T.TextureLoader().load(import.meta.env.BASE_URL + 'splatter.webp')
  splatter.wrapS = splatter.wrapT = T.RepeatWrapping
  splatter.anisotropy = 4
  function finishMaterial(mat, layer = mud) {
    const isTire = layer !== mud
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.dirt = layer.amount
      shader.uniforms.rain = mud.rain
      shader.uniforms.settled = mud.snow
      shader.uniforms.rubberSurface = { value: isTire ? 1 : 0 }
      shader.uniforms.soilColor = layer.color
      shader.uniforms.splatter = { value: splatter }
      shader.uniforms.scenery = { value: reflections }
      shader.uniforms.gloss = {
        value:
          mat === glass
            ? 0.46
            : mat === steel || mat === rim
              ? 0.3
              : mat === paint
                ? 0.17
                : mat === frame
                  ? 0.23
                  : isTire
                    ? 0
                    : 0.07,
      }
      shader.vertexShader =
        'varying vec3 local, faceDir;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nlocal=position; faceDir=normal;',
        )
      shader.fragmentShader =
        'uniform samplerCube scenery; uniform float gloss, dirt, rubberSurface, rain, settled; uniform vec3 soilColor; uniform sampler2D splatter; varying vec3 local, faceDir;\n' +
        shader.fragmentShader
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
        vec3 weights = pow(abs(faceDir),vec3(5.));
        weights /= max(dot(weights,vec3(1.)),.001);
        vec3 p = local * .79;
        vec3 soil = texture2D(splatter,p.zy + .33).rgb * weights.x
                  + texture2D(splatter,p.xz + .61).rgb * weights.y
                  + texture2D(splatter,p.xy + .14).rgb * weights.z;
        float exposure = clamp(1.17 - local.y*.51 + abs(local.x)*.23,.28,1.24);
        float tread = smoothstep(.486,.515,length(local.yz));
        float load = mix(exposure, .88 - tread*.32, rubberSurface) * dirt;
        float crust = smoothstep(1.21,1.44, load + soil.g + (soil.b-.44)*.55);
        float drops = smoothstep(.91,1.02,soil.r + load*.78 + soil.g*.19);
        float cover = max(crust,drops) * smoothstep(.0,.15,dirt) * (1.-rubberSurface*tread*.36);
        float wet = max(smoothstep(.26,.88,soil.r) * cover,rain*(.52+.48*soil.g));
        float grit = texture2D(splatter,(local.xy+local.z*vec2(.37,.83))*3.8).b;
        float wear = (.045+.48*rubberSurface)*(.12+soil.g)*(.32+grit);
        wear += rubberSurface*(1.-tread)*smoothstep(.13,.74,soil.r)*.31;
        diffuseColor.rgb *= .89+.23*grit;
        diffuseColor.rgb = mix(diffuseColor.rgb,soilColor*.42,min(.62,wear)*dirt*(1.-.72*rain));
        diffuseColor.rgb *= 1.-.24*wet;
        vec3 clay = soilColor * (.45 + soil.b*1.4 + soil.g*.32) * (1.-wet*.61);
        diffuseColor.rgb = mix(diffuseColor.rgb, soilColor*1.55,clamp(load*.32*soil.g,0.,.3));
        diffuseColor.rgb = mix(diffuseColor.rgb,clay,cover*.96);
        float powder = (1.-rubberSurface)*smoothstep(.45,.9,faceDir.y)*
          smoothstep(.62,.95,settled*1.25+.35*soil.g);
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.78,.85,.93),powder);
        cover = max(cover,powder);`,
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `#include <roughnessmap_fragment>
          roughnessFactor=clamp(mix(roughnessFactor+.22*(grit-.42),.9,cover)-.32*wet,.085,1.);`,
          )
          .replace(
            '#include <metalnessmap_fragment>',
            `#include <metalnessmap_fragment>
          metalnessFactor *= 1.-cover;`,
          )
          .replace(
            '#include <opaque_fragment>',
            `
            vec3 eye = normalize(vViewPosition);
            vec3 mirror = transformDirectionByInverseViewMatrix(reflect(-eye, normal), viewMatrix);
            float grazing = pow(1.-max(dot(eye,normal),0.), 3.);
            float sheen = mix(gloss * (.28 + 1.6*grazing)+wet*.18, wet*.09, cover);
            vec3 reflected = textureCube(scenery,mirror).rgb;
            outgoingLight = outgoingLight*(1.-.55*sheen) + reflected*min(.78,sheen);
            float groove = mix(.34,1.,smoothstep(.47,.522,length(local.yz)));
            outgoingLight *= mix(1.,groove,rubberSurface);
            #include <opaque_fragment>`,
          )
    }
  }
  for (const mat of [paint, frame, steel, dark, red, glass, accent, rim]) finishMaterial(mat)
  const numbers = numberPlate(stock.number)
  const numberMat = new T.MeshStandardMaterial({ map: numbers.map, roughness: 0.5 })
  let shell = new T.Group()
  shell.name = 'shell:buggy'
  body.add(shell)
  let parent = shell
  function part(g, m, x, y, z) {
    const obj = new T.Mesh(g, m)
    obj.position.set(x, y, z)
    parent.add(obj)
    return obj
  }
  const box = (m, x, y, z, w, h, l) =>
    part(
      m === paint || m === glass
        ? new RoundedBoxGeometry(w, h, l, 2, 0.038)
        : Math.min(w, h, l) > 0.025
          ? new RoundedBoxGeometry(w, h, l, 1, 0.009)
          : new T.BoxGeometry(w, h, l),
      m,
      x,
      y,
      z,
    )
  const cyl = (m, x, y, z, r, h) => part(new T.CylinderGeometry(r, r, h, 24), m, x, y, z)
  const V = (...p) => new T.Vector3(...p)
  const bolt = (x, y, z, r = 0.016) => {
    part(new T.CylinderGeometry(r, r, 0.016, 6), steel, x, y, z).rotation.x = Math.PI / 2
  }
  function rod(m, a, b, r = 0.037) {
    const p = V(...a),
      q = V(...b),
      mid = p.clone().lerp(q, 0.5)
    const o = cyl(m, ...mid, r, p.distanceTo(q))
    o.quaternion.setFromUnitVectors(V(0, 1, 0), q.sub(p).normalize())
  }
  function suspension(side, z, hub) {
    const arm = new T.Group(),
      shock = new T.Group()
    root.add(arm, shock)
    parent = arm
    const rear = z > 0
    for (const y of [-0.085, 0.085]) {
      rod(steel, [0, y, 0.36], [side, y, 0], 0.038)
      rod(frame, [0, y, -0.36], [side, y, 0], 0.048)
    }
    const reach = rear ? 0.52 : 0
    rod(steel, [side * 0.74, 0, reach], [side, 0, 0], 0.045)
    batch(arm)
    parent = shock
    cyl(steel, 0, 0.5, 0, 0.043, 1)
    cyl(frame, 0, 0.79, 0, 0.066, 0.38)
    for (const y of [0.08, 0.92]) cyl(steel, 0, y, 0, 0.106, 0.065)
    const coil = Array.from({ length: 113 }, (_, i) =>
      V(0.092 * Math.sin(i * 0.45), 0.1 + i / 140, 0.092 * Math.cos(i * 0.45)),
    )
    part(new T.TubeGeometry(new T.CatmullRomCurve3(coil), 112, 0.021, 6), rear ? red : paint, 0, 0, 0)
    batch(shock)
    const pivot = V(side * 0.32, 0.53, z)
    const top = V(side * 0.65, rear ? 1.06 : 1.16, z + reach)
    const axis = V(0, 1, 0),
      delta = V()
    return () => {
      arm.position.copy(pivot).applyMatrix4(body.matrix)
      delta.subVectors(hub.position, arm.position)
      arm.scale.x = Math.hypot(delta.x, delta.y)
      arm.rotation.z = Math.atan2(side * delta.y, side * delta.x)
      shock.position.copy(arm.position).lerp(hub.position, 0.74)
      shock.position.z += reach
      delta.copy(top).applyMatrix4(body.matrix).sub(shock.position)
      shock.scale.y = delta.length()
      shock.quaternion.setFromUnitVectors(axis, delta.normalize())
    }
  }
  box(dark, 0, 0.62, 0, 1.43, 0.36, 3.35)
  const panel = (name, x, y, z) => {
    parent = new T.Group()
    parent.name = name
    parent.position.set(x, y, z)
    shell.add(parent)
    return parent
  }
  const bonnet = panel('bonnet', 0, 1.1, -0.62)
  box(paint, 0, -0.12, -0.62, 1.58, 0.28, 1.26).rotation.x = -0.14
  batch(bonnet)
  parent = shell
  box(dark, 0, 1, 0, 1.45, 0.6, 1.46)
  box(glass, 0, 1.43, -0.64, 1.31, 0.67, 0.04).rotation.x = 0.48
  box(glass, 0, 1.49, 0.48, 1.34, 0.49, 0.035).rotation.x = -0.31
  box(paint, 0, 1.79, 0.02, 1.53, 0.085, 1.42)
  // Recessed scoop with louvres and exposed panel hardware.
  box(frame, 0, 1.855, -0.09, 0.54, 0.097, 0.5).rotation.x = 0.06
  for (let i = 0; i < 5; i++)
    box(dark, 0, 1.912 - i * 0.004, -0.22 + i * 0.078, 0.43, 0.026, 0.043).rotation.x = -0.26
  for (const d of [-1, 1]) {
    box(accent, 0.18 * d, 1.835, 0.02, 0.25, 0.009, 1.42)
    box(accent, 0.38 * d, 1.835, 0.02, 0.045, 0.009, 1.42)
    box(frame, d * 0.66, 1.835, 0.6, 0.066, 0.018, 0.077)
    for (let j = 0; j < 5; j++) cyl(steel, d * 0.69, 1.836, -0.52 + j * 0.275, 0.015, 0.013)
  }
  box(frame, 0, 1.73, 0, 1.55, 0.07, 1.47)
  box(frame, 0, 1.86, -0.59, 1.35, 0.11, 0.12)
  const white = new T.MeshBasicMaterial({ color: 0xfff8d9 })
  white.color.multiplyScalar(2.1)
  for (let i = -7; i <= 7; i++) box(white, i * 0.084, 1.86, -0.656, 0.065, 0.069, 0.015)
  const lamp = new T.MeshBasicMaterial({ color: 0xff2610 })
  const glow = document.createElement('canvas')
  glow.width = glow.height = 64
  const ctx = glow.getContext('2d'),
    grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, 'white')
  grad.addColorStop(0.25, '#fff7')
  grad.addColorStop(1, '#fff0')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 64, 64)
  const halo = new T.SpriteMaterial({
    map: new T.CanvasTexture(glow),
    blending: T.AdditiveBlending,
    color: 0xff1703,
    depthWrite: false,
  })
  box(frame, 0, 1.77, 0.759, 1.22, 0.105, 0.09)
  for (let i = -6; i <= 6; i++) {
    box(Math.abs(i) <= 1 ? lamp : white, i * 0.088, 1.766, 0.807, 0.066, 0.045, 0.012)
  }
  const lit = new T.SpriteMaterial({
    map: halo.map,
    color: 0xffefd2,
    blending: T.AdditiveBlending,
    depthWrite: false,
    opacity: 0.22,
  })
  for (const d of [-1, 1]) {
    const glow = new T.Sprite(lit)
    glow.position.set(d * 0.36, 1.77, 0.85)
    glow.scale.set(1.26, 0.32, 1)
    shell.add(glow)
  }
  box(frame, 0, 1.04, 1.16, 1.5, 0.23, 0.87)
  box(dark, 0, 0.86, 1.57, 0.97, 0.54, 0.27)
  for (let i = 0; i < 9; i++) box(frame, 0, 0.7 + i * 0.048, 1.72, 0.91, 0.027, 0.045)
  for (let s of [-1, 1]) {
    const x = s * 0.72
    if (s < 0) {
      const side = panel('left', x, 1.14, 0)
      box(paint, 0, -0.19, 0, 0.17, 0.43, 1.97).rotation.z = s * 0.15
      batch(side)
      parent = shell
    } else box(paint, x, 0.95, 0, 0.17, 0.43, 1.97).rotation.z = s * 0.15
    box(paint, s * 0.48, 1.23, 1.2, 0.68, 0.16, 1.04).rotation.x = 0.12
    box(frame, s * 0.57, 1.09, 1.72, 0.55, 0.25, 0.12)
    box(dark, s * 0.57, 1.09, 1.781, 0.48, 0.173, 0.023)
    for (let j = 0; j < 2; j++) {
      box(red, s * 0.57, 1.055 + j * 0.078, 1.79, 0.46, 0.057, 0.02)
      for (let k = -4; k <= 4; k++)
          box(lamp, s * 0.57 + k * 0.049, 1.055 + j * 0.078, 1.805, 0.036, 0.024, 0.011)
    }
    for (const d of [-1, 1])
      cyl(steel, s * 0.57 + d * 0.24, 1.09, 1.79, 0.016, 0.022).rotation.x = Math.PI / 2
    for (let i = 0; i < 5; i++)
      box(frame, s * 0.39, 1.335 - i * 0.008, 1.05 + i * 0.071, 0.32, 0.022, 0.043).rotation.x = -0.2
    const sprite = new T.Sprite(halo)
    sprite.position.set(s * 0.57, 1.095, 1.83)
    sprite.scale.set(0.98, 0.44, 1)
    shell.add(sprite)
    rod(frame, [x, 0.93, -1.01], [x, 1.76, -0.43], 0.052)
    rod(frame, [x, 1.75, 0.53], [x, 1.14, 1.55], 0.055)
    rod(frame, [x, 1.74, 0.52], [x, 0.77, 0.56], 0.047)
    rod(frame, [x, 1.73, 0.56], [-x, 1.05, 0.75], 0.041)
    box(dark, s * 0.355, 1.32, 0.25, 0.52, 0.67, 0.25).rotation.x = 0.12
    box(dark, s * 0.355, 1.61, 0.26, 0.33, 0.23, 0.19)
    box(red, s * 0.355, 1.42, 0.4, 0.065, 0.34, 0.03)
    box(frame, s * 0.91, 1.37, -0.6, 0.24, 0.14, 0.14)
    box(steel, s * 0.91, 1.37, -0.52, 0.19, 0.1, 0.01)
    for (let z of [-1.2, 1.27]) {
      const layer = coating()
      const rubber = material(0x232528, 0, 0.78)
      finishMaterial(rubber, layer)
      const hub = new T.Group(),
        tire = new T.Group()
      root.add(hub)
      hub.add(tire)
      hub.position.set(s * 1.15, 0.526, z)
      parent = tire
      cyl(rubber, 0, 0, 0, 0.486, 0.46).rotation.z = Math.PI / 2
      // Staggered, swept lugs and rounded shoulders leave open channels
      // between the blocks instead of a continuous cylindrical silhouette.
      for (let i = 0; i < 28; i++)
        for (const k of [-1.5, -0.5, 0.5, 1.5]) {
          const edge = Math.abs(k) > 1
          const a = (i * Math.PI) / 14 + (edge ? 0.107 : 0) + Math.sign(k) * 0.023
          const radial = edge ? 0.48 : 0.497
          const block = box(rubber, k * 0.122, radial * Math.cos(a), radial * Math.sin(a),
            edge ? 0.134 : 0.117, 0.068, i % 2 ? 0.078 : 0.085)
          block.rotation.set(a, Math.sign(k) * (edge ? 0.19 : 0.41), edge ? -k * 0.14 : 0)
        }
      for (let d of [-1, 1]) {
        for (const [r, t, m] of [
          [0.388, 0.094, rubber],
          [0.285, 0.032, rim],
          [0.244, 0.029, frame],
        ]) {
          part(new T.TorusGeometry(r, t, 10, 40), m, d * 0.191, 0, 0).rotation.y = Math.PI / 2
        }
        cyl(dark, d * 0.225, 0, 0, 0.254, 0.06).rotation.z = Math.PI / 2
        cyl(steel, d * 0.26, 0, 0, 0.087, 0.05).rotation.z = Math.PI / 2
        for (let j = 0; j < 6; j++) box(rim, d * 0.26, 0, 0, 0.04, 0.48, 0.034).rotation.x = j * 0.524
        for (let j = 0; j < 12; j++) {
          const a = j * Math.PI / 6
          cyl(steel, d * 0.288, 0.218 * Math.cos(a), 0.218 * Math.sin(a), 0.014, 0.015).rotation.z = Math.PI / 2
        }
      }
      batch(tire)
      wheels.push({ hub, tire, s, z, layer, articulate: suspension(s, z, hub) })
      parent = shell
    }
    rod(frame, [s * 0.68, 0.56, 1.84], [s * 0.79, 0.85, 1.57], 0.055)
    rod(frame, [s * 0.66, 0.55, 1.89], [s * 0.31, 0.83, 1.87], 0.031)
    rod(frame, [s * 0.64, 0.54, 1.86], [s * 0.23, 0.43, 1.6], 0.046)
    rod(steel, [s * 0.5, 0.77, 1.52], [s * 0.55, 0.79, 1.9], 0.099)
    for (const z of [1.74, 1.83]) part(new T.TorusGeometry(0.1, 0.009, 7, 28), frame, s * 0.54, 0.79, z)
    for (const y of [0.56, 0.67, 0.9]) bolt(s * 0.34, y, 1.76)
    for (const y of [0.98, 1.18]) bolt(s * 0.808, y, 1.79)
    rod(steel, [s * 0.53, 0.54, 1.65], [s * 0.23, 0.89, 1.75], 0.019)
    rod(frame, [s * 0.18, 0.63, 1.79], [s * 0.23, 0.41, 1.8], 0.022)
    box(dark, s * 0.61, 1.232, 1.54, 0.15, 0.04, 0.31).rotation.x = 0.12
    part(new T.TorusGeometry(0.091, 0.013, 7, 28), steel, s * 0.55, 0.79, 1.922)
    cyl(dark, s * 0.55, 0.79, 1.91, 0.074, 0.018).rotation.x = Math.PI / 2
    rod(frame, [s * 0.51, 1.19, 1.25], [s * 0.51, 1.51, 1.62])
  }
  rod(frame, [-0.7, 0.55, 1.85], [0.7, 0.55, 1.85], 0.06)
  box(frame, 0, 0.46, 1.74, 0.57, 0.19, 0.12).rotation.x = -0.38
  for (let j = -2; j <= 2; j++) box(steel, j * 0.105, 0.766, 1.76, 0.072, 0.019, 0.01)
  part(new T.TorusGeometry(0.074, 0.024, 7, 18), red, -0.38, 0.491, 1.932)
  for (const s of [-1, 1]) {
    bolt(s * 0.22, 0.51, 1.83, 0.021)
    bolt(s * 0.1, 0.49, 1.83, 0.021)
    rod(steel, [s * 0.25, 0.91, 1.79], [s * 0.25, 0.64, 1.79], 0.009)
  }
  box(paint, 0, 1.075, 1.79, 0.51, 0.096, 0.042)
  for (let i = -3; i <= 3; i++)
    box(dark, i * 0.062, 1.077, 1.813, 0.033, 0.055, 0.015).rotation.z = -0.28
  const plate = (x, y, z, w, h, turn) => {
    part(new T.PlaneGeometry(w, h), numberMat, x, y, z).rotation.y = turn
  }
  for (const s of [-1, 1]) plate(s * 0.85, 1, 0.1, 0.4, 0.28, s * Math.PI / 2)
  const wing = panel('wing', 0, 1.51, 1.6)
  box(frame, 0, 0, 0, 1.96, 0.087, 0.4).rotation.x = -0.16
  box(paint, 0, 0.024, 0.2, 1.96, 0.061, 0.036)
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 96
  const label = canvas.getContext('2d')
  label.fillStyle = '#181b20'
  label.fillRect(0, 0, 1024, 96)
  label.fillStyle = '#fff'
  label.textAlign = 'center'
  label.font = 'italic 900 78px Arial'
  label.fillText('R I D G E L I N E', 512, 78, 490)
  label.fillStyle = '#ffbd00'
  for (const x of [14, 799]) for (let i = 0; i < 5; i++) label.fillRect(x + i * 46, 20, 27, 56)
  const decal = new T.CanvasTexture(canvas)
  decal.colorSpace = T.SRGBColorSpace
  decal.anisotropy = 8
  part(new T.PlaneGeometry(1.89, 0.143), new T.MeshStandardMaterial({ map: decal, roughness: 0.48 }), 0, 0.022, 0.224)
  for (const x of [-0.92, -0.49, 0.49, 0.92]) bolt(x, 0.021, 0.235, 0.012)
  for (const s of [-1, 1]) box(paint, s * 0.98, 0, 0, 0.04, 0.2, 0.46).rotation.x = -0.12
  batch(wing)
  batch(shell)
  const bodies = bodywork({
    box, cyl, rod, panel, batch, plate,
    resume() { parent = shell },
    glowAt(x, y, z) {
      const sprite = new T.Sprite(halo)
      sprite.position.set(x, y, z)
      sprite.scale.set(0.98, 0.44, 1)
      shell.add(sprite)
    },
    mats: { paint, accent, dark, frame, steel, glass, white, lamp },
  })
  for (const id in bodies) {
    shell = parent = new T.Group()
    shell.name = 'shell:' + id
    shell.visible = false
    body.add(shell)
    bodies[id]()
    batch(shell)
  }
  return { root, body, wheels, mud, halo, lamp, paint, accent, rim, numberMat, panels: panelsOf(body),
    equip(setup) {
      paint.color.set(paints[setup.paint])
      accent.color.set(accents[setup.accent])
      rim.color.set(rims[setup.rims][1])
      numbers.draw(setup.number)
      dress(body, setup.car)
    } }
}

// Show one of the interchangeable bodies on a car or a clone of it.
export function dress(root, id) {
  root.traverse(node => {
    if (node.name.startsWith('shell:')) node.visible = node.name === 'shell:' + id
  })
}

// Each panel works loose past the first damage level and tears off at the second.
const fixings = [
  ['left', 'z', 0.25, 0.5, -1.6],
  ['bonnet', 'x', 0.4, 0.75, 0.6],
  ['wing', 'x', 0.55, 1, 1.5],
]
export function panelsOf(root) {
  const panels = []
  root.traverse(node => {
    const fixing = fixings.find(f => f[0] === node.name)
    if (!fixing) return
    const [, axis, loose, off, swing] = fixing
    panels.push({ node, axis, loose, off, swing })
  })
  return panels
}
export function loosen(panels, damage) {
  for (const { node, axis, loose, off, swing } of panels) {
    node.rotation[axis] = Math.max(0, damage - loose) * swing
    node.visible = damage < off
  }
}
