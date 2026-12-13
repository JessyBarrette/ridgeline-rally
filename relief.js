import * as T from 'three'

const { sin, cos, abs, max, PI } = Math
const smooth = T.MathUtils.smoothstep

// Folded ridges share world-space samples across streaming section boundaries.
function folds(s, d) {
  let n = 0
  for (let weight = 1; weight > 0.045; weight *= 0.51) {
    n += weight * (0.55 - abs(sin(s) * cos(d)))
    ;[s, d] = [1.71 * s + 1.16 * d, 1.71 * d - 1.16 * s]
  }
  return n
}

export function relief(stage, texture, frost) {
  const coast = stage === 1, jungle = stage === 2, desert = stage === 6
  const alpine = !coast && !jungle && !desert
  const material = new T.MeshPhongMaterial({
    map: texture('rock_face_03.webp'), normalMap: texture('rock_face_03_n.webp'),
    normalScale: new T.Vector2(0.85, 0.85), specular: 0x101010, side: T.DoubleSide,
  })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.frost = frost
    shader.uniforms.stoneTint = { value: new T.Color(desert ? 0xff874b : coast ? 0xefcca3 : 0xb5babd) }
    shader.vertexShader = 'attribute float altitude; varying float level; varying vec3 rockPos;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `#include <begin_vertex>
        level=altitude;
        rockPos=position;
        ${stage === -1 ? '' : `transformed.y-=max(0.,level+16.)*smoothstep(166.,256.,distance(position.xz,cameraPosition.xz));`}`,
    )
    shader.fragmentShader = `uniform float frost; uniform vec3 stoneTint; varying float level; varying vec3 rockPos;\n` +
      shader.fragmentShader.replace('#include <map_fragment>', `
        vec3 face=abs(cross(dFdx(rockPos),dFdy(rockPos)));
        vec3 w=pow(normalize(face),vec3(3.));
        w/=max(.001,w.x+w.y+w.z);
        diffuseColor.rgb*=w.x*texture2D(map,rockPos.zy/15.).rgb+
          w.y*texture2D(map,rockPos.xz/15.).rgb+w.z*texture2D(map,rockPos.xy/15.).rgb;
      `).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float up=transformDirectionByInverseViewMatrix(normal,viewMatrix).y;
        float grain=texture2D(map,vMapUv*3.9).r;
        float seam=level+.72*sin(vMapUv.x*1.7)+grain*1.3;
        float bed=.87+.085*sin(seam*1.65)+.055*cos(seam*6.3);
        diffuseColor.rgb*=stoneTint*bed*(.95+1.4*grain);
        ${desert ? `diffuseColor.rgb*=mix(vec3(.77,.52,.39),vec3(1.55,1.58,1.28),
          smoothstep(-.7,.6,sin(.43*seam)+.4*sin(.88*seam)));` : `
        float moss=smoothstep(.18,.82,up+grain*.78)*${jungle ? '1.' : coast ? '.32*smoothstep(4.,14.,level)' : '.69*(1.-smoothstep(7.,29.,level))'};
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.043,.092,.021)*(.4+grain*3.),moss);
        float snowline=${alpine ? 'smoothstep(22.,48.,seam)' : '0.'};
        float snow=smoothstep(.44,.74,up*.69+grain*.61+max(frost,snowline)*.58-.34);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.76,.85,.98)*(.86+grain*.42),snow);`}
        diffuseColor.rgb*=.58+.42*smoothstep(-3.,19.,level);`)
  }

  function section(start, center, elevation) {
    const positions = [], uv = [], levels = [], indices = []
    function point(x, y, z, u, v, h, stride, connect) {
      const i = levels.length
      positions.push(x, y, z)
      uv.push(u, v)
      levels.push(h)
      if (connect) indices.push(i - stride - 1, i - stride, i, i - stride - 1, i, i - 1)
    }
    const ring = stage === -1
    for (const side of ring ? [1] : [-1, 1]) {
      const sea = coast && side === 1
      const rows = ring ? 512 : 50
      for (let j = 0; j <= rows; j++) {
        const s = start + j * 2, a = j * 2 * PI / rows
        const base = ring || sea ? 0 : elevation(s)
        const bend = ring ? 0 : center(s)
        for (let k = 0; k <= 48; k++) {
          const d = 16 + k * 2.5
          const u = ring ? 130 * sin(a) : s + side * 143
          const v = ring ? 130 * cos(a) + d : d
          const crags = folds(u / 21, v / 17)
          const valley = sin(u / 43 + v / 36) + 0.54 * cos(u / 17 - v / 29)
          const peak = 0.5 + 0.5 * sin(u / 31 + v / 15 + crags * 0.55)
          const rise = smooth(d, 16, 48 + 14 * valley)
          const fall = 1 - smooth(d, 103, 136)
          let h
          if (sea) {
            const stack = smooth(crags + 0.4 * valley, 0.67, 1.21)
            const opening = smooth(abs(s - 77 - 500 * Math.round((s - 77) / 500)), 57, 94)
            h = -9 + stack * (17 + 13 * peak) * smooth(d, 65, 82) * fall * opening
          } else if (desert || jungle) {
            const shelf = valley * 0.52 + 0.47 * sin(u / 17 + v / 11) + (desert ? 0 : 0.13 * crags)
            const cliff = smooth(shelf, -0.13, desert ? 0.25 : 0.58)
            h = -12 + rise * fall * (11 + 5 * crags + cliff * (30 + 13 * peak + 6 * valley))
          } else {
            const skyline = 22 + 16 * valley + 29 * crags + peak * 23
            h = -12 + rise * fall * max(5, skyline) * (coast ? 0.6 : stage === 7 ? 1.35 : 1)
          }
          const r = 174 + d
          const x = ring ? r * sin(a) : side * d + bend * (1 - 0.72 * smooth(d, 20, 70))
          const z = ring ? -r * cos(a) : -s
          point(x, base + h, z, s / 13, (h + d * 0.57) / 13, h, 49, j && k)
        }
      }
    }
    // A wave-cut opening with thicker, asymmetric feet below the waterline.
    if (coast && start % 500 === 0) {
      const s = start + 77, x = center(s) + 45 + 5 * sin(start)
      const span = 15 + 3 * sin(start * 0.015), height = 20 + 5 * sin(start * 0.023)
      for (let j = 0; j <= 56; j++) {
        const a = PI * j / 56
        for (let k = 0; k <= 24; k++) {
          const b = 2 * PI * k / 24
          const rough = folds(4 * a + cos(b) + start, 2 * sin(b))
          const r = 4.1 + 3.6 * cos(a) ** 2 + rough * 1.9 + 0.9 * sin(7 * a)
          const lateral = (span + r * cos(b)) * cos(a)
          const y = (height + r * cos(b)) * sin(a) - 3
          point(x + lateral * 0.88 - r * sin(b) * 0.48, y, -s + lateral * 0.48 + r * sin(b) * 0.88,
            j / 10, k / 8, y, 25, j && k)
        }
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    g.setAttribute('altitude', new T.Float32BufferAttribute(levels, 1))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setIndex(indices)
    g.computeVertexNormals()
    const mesh = new T.Mesh(g, material)
    mesh.receiveShadow = !ring
    return mesh
  }
  return { section, material }
}
