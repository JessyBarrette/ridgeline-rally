import * as T from 'three'

// Bake the mullions, blinds and interior lighting once, then reuse the
// facade tiles on all of the office blocks.
function facade(style, sky, skyTint) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const ctx = canvas.getContext('2d')
  let seed = 241 + style
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const rect = (x, y, w, h, c) => {
    ctx.fillStyle = c
    ctx.fillRect(x, y, w, h)
  }
  const stone = style === 1
  rect(0, 0, 1024, 1024, ['#1d2633', '#ac9d8e', '#44505a'][style])
  for (let j = 0; j < 8; j++) {
    const y = j * 128
    rect(0, y, 1024, 2, '#ffffff80')
    rect(0, y + 2, 1024, 4, '#10141999')
    for (let i = 0; i < 16; i++) {
      const x = i * 64,
        gap = stone ? 10 : 3,
        w = 64 - 2 * gap,
        h = stone ? 88 : 108
      const lit = rand() < 0.112
      rect(x + gap - 2, y + 11, w + 4, h + 5, '#141b21')
      rect(x + gap, y + 12, w, h, lit ? '#ffd799' : ['#456076', '#364654', '#607680'][style])
      rect(x + gap, y + 12, w, h, `rgba(9,18,28,${rand() * 0.56})`)
      rect(x + gap, y + 12, w, 7, '#070e1888')
      rect(x + gap, y + 12, 3, h, '#0a101975')
      if (rand() < 0.52) {
        const drop = 12 + rand() * 66
        rect(x + gap, y + 16, w, drop, '#e9e8d626')
        for (let k = 0; k < drop; k += 5) rect(x + gap, y + 16 + k, w, 1, '#11182144')
      }
      if (lit) rect(x + gap + 5, y + 21, w - 9, 4, '#ffedc2')
      if (rand() < 0.5) rect(x + gap + 5, y + 11 + h - 23, rand() * 25, 23, '#09152265')
      rect(x + gap, y + 13 + h, w + 2, 2, '#e8f0fa6a')
      if (!stone) rect(x, y + 6, 1.7, 122, '#e7f0ff88')
      else rect(x, y, 1, 128, '#00000030')
      if (style === 2 || stone) rect(x + gap, y + 64, w, 3, '#11161e')
    }
  }
  const map = new T.CanvasTexture(canvas)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  const mat = new T.MeshLambertMaterial({ map })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.skyline = { value: sky }
    shader.uniforms.skyTint = skyTint
    shader.uniforms.glazing = { value: stone ? 0.13 : 0.44 }
    shader.vertexShader =
      'varying vec3 pos,wall;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      pos=position;wall=normal;`,
      )
    shader.fragmentShader =
      'uniform sampler2D skyline; uniform vec3 skyTint; uniform float glazing; varying vec3 pos,wall;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        vec2 tile = vec2(dot(pos.xz,vec2(wall.z,-wall.x)),pos.y)/vec2(26.,27.);
        vec3 windowColor = texture2D(map,tile).rgb;
        diffuseColor.rgb *= windowColor;`,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        vec3 view = normalize(pos-cameraPosition);
        vec3 reflected = reflect(view,wall);
        vec2 facadeUV=vec2(.5+atan(reflected.x,-reflected.z)*.31,.43+reflected.y*.48);
        vec3 skyLight=texture2D(skyline,facadeUV).rgb;
        float glass=smoothstep(.04,.15,windowColor.b)*step(windowColor.r,windowColor.b);
        outgoingLight+=glass*glazing*skyLight*skyTint*(.58+.42*abs(view.z));
        outgoingLight+=windowColor*max(0.,windowColor.r-windowColor.b)*.9;
        outgoingLight*=mix(.58,1.,smoothstep(0.,26.,pos.y));
        #include <opaque_fragment>`,
        )
  }
  return mat
}

function board(text) {
  const c = document.createElement('canvas')
  c.width = 768
  c.height = 160
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#104f48'
  ctx.fillRect(0, 0, 768, 160)
  ctx.lineWidth = 6
  ctx.strokeStyle = '#e2ede9'
  ctx.strokeRect(7, 7, 754, 146)
  ctx.font = 'bold 70px Arial'
  ctx.fillStyle = '#fff'
  ctx.textAlign = 'center'
  ctx.fillText(text, 384, 104)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return new T.MeshBasicMaterial({ map })
}

export function cityScenery(sky, concrete, skyTint) {
  const walls = [0, 1, 2].map((i) => facade(i, sky, skyTint))
  const signs = ['↑  Downtown  ↑', '↑  Central Ave  ↑', '↑  Riverside  ↑'].map(board)
  const iron = new T.MeshPhongMaterial({ color: 0x343b41, shininess: 36 })
  const trim = new T.MeshPhongMaterial({ color: 0x93989d })
  const cement = new T.MeshLambertMaterial({ map: concrete, color: 0xdedede })
  const lamp = new T.MeshBasicMaterial({ color: 0xfff5d4 })
  const green = new T.MeshBasicMaterial({ color: 0x47ffad })
  lamp.color.multiplyScalar(3.5)
  green.color.multiplyScalar(3)
  const red = new T.MeshLambertMaterial({ map: concrete, color: 0xe5391e })
  const awning = new T.MeshLambertMaterial({ color: 0x23414c })
  function section(start, box, rand, center, height, slope) {
    // Skybridges tie the two rows of towers together above the street.
    if (start % 300 === 0) {
      const s = start + 70, x = center(s), y = height(s) + 14
      box(walls[0], x, y, -s, 36, 3.6, 5)
      for (const side of [-1, 1]) {
        box(trim, x, y + side * 1.86, -s, 36, 0.3, 5.6)
        box(lamp, x, y - 1.96, -s + side * 2.81, 31, 0.075, 0.08)
        for (let i = -4; i <= 4; i++)
          box(iron, x + i * 3.2, y, -s + side * 2.59, 0.24, 4.85, 0.19).rotation.z = i % 2 ? 0.73 : -0.73
      }
    }
    for (const side of [-1, 1]) {
      for (let j = 0; j < 5; j++) {
        const s = start + 10 + j * 20
        const h = 19 + rand() ** 1.35 * 78
        const x = center(s) + side * (22 + rand() * 4)
        const y = height(s)
        const mat = walls[Math.floor(rand() * 3)]
        const depth = 16 + rand() * 3
        box(mat, x, y + h * 0.5 - 1, -s, 18, h + 2, depth)
        if (j % 2 === 0) {
          for (const edge of [-1, 1]) {
            const z = -s + edge * (depth / 2 - 0.4)
            box(iron, x - side * 9.16, y + h / 2, z, 0.48, h, 0.74)
            box(j ? lamp : green, x - side * 9.43, y + h / 2 + 3, z, 0.08, h - 6, 0.12)
          }
        }
        box(iron, x, y + h, -s, 18.5, 0.8, depth + 0.5)
        box(trim, x, y + h + 1, -s, 8 + rand() * 6, 2.8, 10)
        box(mat, x + side * 25, y + h * 0.6, -s, 23, h * 1.4, 21)
        box(walls[2], x - side * 9.1, y + 2, -s, 0.52, 4.4, depth)
        box(j % 2 ? awning : red, x - side * 9.8, y + 3.85, -s, 2, 0.42, depth)
        for (let k = -2; k <= 2; k++) {
          box(cement, x - side * 9.4, y + 1.95, -s + k * 3.4, 0.6, 4, 0.4)
          box(lamp, x - side * 9.45, y + 3.36, -s + k * 3.4, 0.1, 0.09, 2.9)
        }
        if (j % 2 === 0)
          for (let floor = 1; floor < h / 4; floor++)
            box(trim, x - side * 9.1, y + floor * 4, -s, 0.44, 0.16, depth)
      }
      for (let j = 0; j < 50; j++) {
        const s = start + j * 2 + 1,
          angle = -Math.atan(slope(s)),
          len = 2.02 / Math.cos(angle)
        const X = center(s),
          y = height(s)
        box(cement, X + side * 5.62, y + 0.085, -s, 0.85, 0.24, len).rotation.y = angle
        box(j % 4 < 2 ? red : cement, X + side * 5.48, y + 0.5, -s, 0.33, 0.78, len).rotation.y = angle
        box(iron, X + side * 5.48, y + 0.93, -s, 0.29, 0.09, len).rotation.y = angle
        box(iron, X + side * 5.51, y + 0.21, -s, 0.5, 0.21, len).rotation.y = angle
        if (j % 3 === 1) box(lamp, X + side * 5.31, y + 0.77, -s, 0.04, 0.075, 0.34).rotation.y = angle
        if (j % 2 === 0) box(trim, X + side * 5.76, y + 0.62, -s, 0.11, 1.22, 0.12)
      }
      for (let j = 0; j < 4; j++) {
        const s = start + j * 25 + 9,
          x = center(s) + side * 6.35,
          y = height(s)
        box(iron, x, y + 3.8, -s, 0.15, 7.6, 0.15)
        box(iron, x, y + 0.68, -s, 0.34, 1.36, 0.34)
        box(iron, x - side * 1.15, y + 7.55, -s, 2.45, 0.12, 0.14)
        box(trim, x - side * 2.46, y + 7.5, -s, 1.02, 0.18, 0.43)
        box(lamp, x - side * 2.46, y + 7.39, -s, 0.95, 0.06, 0.39)
      }
    }
    const s = start + 39,
      x = center(s),
      y = height(s)
    for (const side of [-1, 1]) {
      box(iron, x + side * 5.91, y + 3.4, -s, 0.24, 6.8, 0.24)
      box(iron, x + side * 4.25, y + 5.76, -s, 0.47, 1.35, 0.43)
      box(green, x + side * 4.25, y + 5.38, 0.24 - s, 0.29, 0.29, 0.09)
    }
    box(iron, x, y + 6.52, -s, 12.2, 0.32, 0.39)
    if (start % 200 === 0) box(signs[Math.abs(start / 200) % 3], x, y + 6.2, 0.22 - s, 6.9, 1.45, 0.14)
  }
  return {
    section,
    dispose() {
      for (const m of [...walls, ...signs]) m.map.dispose()
      for (const m of [...walls, ...signs, iron, trim, cement, lamp, green, red, awning]) m.dispose()
    },
  }
}
