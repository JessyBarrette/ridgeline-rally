import * as T from 'three'

// An instanced crown with curved boughs spiralling around the trunk.
export function firCrown() {
  const vertices = [], uv = [], indices = [], colors = []
  for (let i = 0; i < 76; i++) {
    const a = i * 2.39996, t = i / 76
    const reach = (0.24 - 0.17 * t) * (1 + 0.19 * Math.sin(i * 41))
    const base = vertices.length / 3
    for (let j = 0; j <= 2; j++) {
      const f = j / 2
      for (let k = -1; k <= 1; k++) {
        const along = reach * f
        const cross = k * reach * 0.62
        const droop = (0.44 - t * 0.97) * f + 0.24 * Math.abs(k) + f * (1 - f) * 0.4
        vertices.push(
          Math.cos(a) * along - Math.sin(a) * cross,
          0.23 + t * 0.76 - reach * droop,
          Math.sin(a) * along + Math.cos(a) * cross,
        )
        uv.push(k * 0.5 + 0.5, f)
        const light = 0.36 + t * 0.39 + f * 0.55
        colors.push(light * 0.8, light, light * 0.92)
        const n = base + j * 3 + k + 1
        if (j && k > -1) indices.push(n - 4, n - 3, n, n - 4, n, n - 1)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

export function meadowGrass(texture) {
  const material = new T.MeshLambertMaterial({
    map: texture, alphaTest: 0.36, side: T.DoubleSide, alphaToCoverage: true,
  })
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.095,.123,.037),.37);
      diffuseColor.rgb *= mix(vec3(.5,.52,.38),vec3(2.65,2.26,1.43),vMapUv.y);`,
    )
  }
  return material
}

// Model the ribs and folds of the fronds; the fine leaflets share one map.
export function palmCrown() {
  const vertices = [], uv = [], indices = []
  for (let k = 0; k < 17; k++) {
    const a = 2.4 * k, tier = k / 17
    const base = vertices.length / 3
    for (let j = 0; j <= 7; j++) {
      const f = j / 7
      const reach = f * (0.44 - 0.17 * tier) * (1 + 0.23 * Math.sin(k * 21))
      for (const side of [-1, 0, 1]) {
        const w = side * 0.085
        const y = f * (0.03 + 0.47 * tier - 0.32 * f) - 0.072 * Math.abs(side)
        vertices.push(reach * Math.cos(a) + w * Math.sin(a), y, reach * Math.sin(a) - w * Math.cos(a))
        uv.push(0.5 + side * 0.5, f)
        const n = base + j * 3 + side + 1
        if (j && side > -1) indices.push(n - 4, n - 3, n, n - 4, n, n - 1)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}
