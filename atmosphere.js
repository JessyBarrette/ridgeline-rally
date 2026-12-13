import * as T from 'three'

// A shared, soft-edged turbulence map for the expanding tire plumes.
export function dustTexture() {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')
  for (let step = 4; step <= 64; step *= 2) {
    const layer = document.createElement('canvas')
    layer.width = layer.height = step
    const ctx = layer.getContext('2d')
    for (let i = 0; i < step * step; i++) {
      ctx.fillStyle = `hsl(0 0% ${Math.random() * 100}%)`
      ctx.fillRect(i % step, Math.floor(i / step), 1, 1)
    }
    context.globalAlpha = 4 / step
    context.drawImage(layer, 0, 0, size, size)
  }
  const pixels = context.getImageData(0, 0, size, size)
  for (let j = 0; j < size * size; j++) {
    const r = Math.hypot(j % size - 64, Math.floor(j / size) - 64) / 64
    const value = pixels.data[j * 4] / 255
    pixels.data[j * 4 + 3] = 255 * Math.max(0, 1 - r * r) ** 2 * value ** 1.6
    pixels.data.fill(255, j * 4, j * 4 + 3)
  }
  context.putImageData(pixels, 0, 0)
  return new T.CanvasTexture(canvas)
}

// Low fog and shafts share one draw per terrain section. Their depth is
// tested against the foliage, so trunks break up the light as the camera moves.
export function hazeMaterial(time, stage) {
  return new T.ShaderMaterial({
    uniforms: {
      time,
      mist: { value: new T.Color([0xcbddee, 0xffdfbe, 0xd7ebcf][stage]) },
      density: { value: [0.16, 0.08, 0.2][stage] },
    },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `
      uniform float time;
      attribute float shaft;
      varying float ray, fade;
      varying vec2 st;
      varying vec3 location;
      void main() {
        ray = shaft;
        st = uv;
        location = position;
        location.x += (1.-ray)*1.35*sin(time*.28+position.z*.12);
        vec4 view = viewMatrix*vec4(location,1.);
        fade = smoothstep(3.,17.,-view.z)*(1.-smoothstep(62.,140.,-view.z));
        gl_Position = projectionMatrix*view;
      }`,
    fragmentShader: `
      uniform vec3 mist;
      uniform float density,time;
      varying float ray, fade;
      varying vec2 st;
      varying vec3 location;
      void main(){
        vec2 p = st*2.-1.;
        float soft = max(0.,1.-dot(p,p));
        float ripple = .77+.13*sin(location.x*.82+time*.6+sin(location.y*1.7))+
          .1*sin(location.x*.35-location.y*1.13-time*.33);
        float veil = soft*soft*ripple;
        float streak = pow(soft,2.)*(.7+.3*sin(24.*st.x+time*.6));
        float alpha = fade*density*mix(veil,streak*1.12,ray);
        gl_FragColor = vec4(mix(mist,vec3(1.,.82,.51),ray),alpha);
        #include <colorspace_fragment>
      }`,
  })
}

export function hazeSection(start, center, ground, stage, material) {
  const pos = [],
    uv = [],
    kind = [],
    indices = []
  function sheet(x, y, z, w, h, ray) {
    const base = kind.length
    for (const v of [0, 1])
      for (const u of [0, 1]) {
        const lean = ray * v * (stage === 1 ? -1 : 1)
        pos.push(
          x + (u - 0.5) * w * (1 - v * ray * 0.63) + lean * h * 1.45,
          y + v * h,
          z - v * ray * h * 1.2,
        )
        uv.push(u, v)
        kind.push(ray)
      }
    indices.push(base, base + 1, base + 2, base + 2, base + 1, base + 3)
  }
  for (let i = 0; i < 9; i++) {
    const s = start + 5 + i * 11
    const side = stage === 1 ? -1 : i % 2 ? -1 : 1
    const dx = side * (9 + 3 * Math.sin(s * 0.35))
    const x = center(s) + dx,
      y = ground(s, dx)
    sheet(x, y - 2.4, -s, 28 + 7 * Math.cos(s), 8 + 2 * Math.sin(s), 0)
    if (i % 3 === 1 || stage === 2) {
      sheet(x, y - 1, -s, 5.5, 11, 1)
      sheet(x + 2.6, y - 1, -s, 1.6, 11, 1)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setAttribute('shaft', new T.Float32BufferAttribute(kind, 1))
  geo.setIndex(indices)
  return new T.Mesh(geo, material)
}

export function wind(shader, time, type, windScale) {
  shader.uniforms.windTime = time
  shader.uniforms.windScale = windScale
  const grass = type === 'grass'
  const flex = grass
    ? 'step(.12,color.g)*.17'
    : type === 'palm'
      ? 'length(position.xy)*.075'
      : 'uv.y*uv.y*.026'
  shader.vertexShader =
    'uniform float windTime, windScale;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vec2 field = ${grass ? 'position.xz' : 'instanceMatrix[3].xz'};
      float t = windTime;
      float gust = sin(.39*field.x+.21*field.y-t*2.)+.55*sin(field.y*.85+t*2.7);
      float flutter = sin(3.25*position.x+field.y*1.43+t*4.1);
      float flex = windScale*${flex};
      transformed.x += flex*(.45+.68*gust+.22*flutter);
      transformed.${grass ? 'z' : 'y'} += flex*(.26*gust+.17*flutter);`,
    )
}
