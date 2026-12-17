import * as T from 'three'

export const conditions = [
  { name: 'Clear', grip: 1, wind: 0, count: 0, fall: 0 },
  { name: 'Windy', grip: 1, wind: 15, count: 650, fall: 0.5 },
  { name: 'Rain', grip: 0.84, wind: 3, count: 4300, fall: 24, fog: 120, sky: 0x899db2, wet: true },
  { name: 'Hurricane', grip: 0.73, wind: 32, count: 8500, fall: 21, fog: 66, sky: 0x586d7f, wet: true },
  { name: 'Snowstorm', grip: 0.63, wind: 9, count: 6200, fall: 4, fog: 58, sky: 0xc5d6e3 },
  { name: 'Fog', grip: 0.97, wind: 0, count: 0, fall: 0, fog: 47, sky: 0xb3bcc6 },
  { name: 'Sandstorm', grip: 0.86, wind: 24, count: 5400, fall: 2, fog: 64, sky: 0xd49b5e },
  { name: 'Changeable', grip: 0.84, wind: 3, count: 0, fall: 0, changing: true },
]
const { smoothstep } = T.MathUtils
export const cloudOf = c => c.cloud ?? (c.fog ? 1 : 0)
export const rainOf = c => c.rain ?? Number(!!c.wet)

// Changeable weather is a pure function of race time, so the player
// and every AI step see the same storm.
export function conditionAt(condition, time, world) {
  if (!condition.changing) return condition
  if (world.space) return conditions[0]
  const storm = conditions[world.winter ? 4 : world.desert ? 6 : 2]
  const t = time % 84
  const cloud = smoothstep(t, 12, 24) * (1 - smoothstep(t, 46, 58))
  // The road soaks and dries more slowly than the sky changes.
  const soak = smoothstep(t, 17, 34) * (1 - smoothstep(t, 56, 80))
  return {
    ...storm, cloud,
    arriving: t > 9 && t < 18,
    count: Math.round(storm.count * cloud),
    wind: storm.wind * cloud,
    grip: 1 + (storm.grip - 1) * soak,
    wet: storm.wet ? soak : 0,
    rain: storm.wet ? cloud : 0,
  }
}

// Wrap a world-space particle field around the camera so driving through it
// produces parallax without having to spawn new particles along the course.
export function precipitation(scene) {
  const geometry = new T.BufferGeometry()
  const seeds = []
  const capacity = Math.max(...conditions.map((c) => c.count))
  for (let i = 0; i < capacity; i++) {
    const seed = [Math.random(), Math.random(), Math.random()]
    seeds.push(...seed, ...seed)
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(seeds, 3))
  const uniforms = {
    drift: { value: new T.Vector2() },
    velocity: { value: new T.Vector2() },
    snow: { value: false },
    opacity: { value: 0 },
    tint: { value: new T.Color() },
  }
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform vec2 drift, velocity;
      uniform bool snow;
      varying float fade;
      void main() {
        vec3 box = vec3(52.,24.,52.);
        vec3 p = position*box;
        if (snow) p += .5*box*mod(float(gl_VertexID),2.);
        p.xy += drift*(.8+.4*position.z);
        p.x += sin(p.y*.6+position.x*13.)*(snow ? .6 : .03);
        p = mod(p-cameraPosition+.5*box,box)-.5*box;
        fade = smoothstep(.65,2.,length(p))*(1.-smoothstep(15.,26.,length(p)));
        if (!snow) p.xy += velocity*mod(float(gl_VertexID),2.)*.018;
        gl_Position = projectionMatrix*vec4(mat3(viewMatrix)*p,1.);
        gl_PointSize = clamp(32./max(1.,gl_Position.w),1.,7.);
      }`,
    fragmentShader: `
      uniform float opacity;
      uniform vec3 tint;
      uniform bool snow;
      varying float fade;
      void main() {
        float alpha = opacity*fade;
        if (snow) alpha *= 1.-smoothstep(.25,.5,length(gl_PointCoord-.5));
        gl_FragColor = vec4(tint,alpha);
      }`,
  })
  const streaks = new T.LineSegments(geometry, material)
  const flakes = new T.Points(geometry, material)
  streaks.frustumCulled = flakes.frustumCulled = false
  scene.add(streaks, flakes)
  return (dt, condition, night, gust) => {
    const snow = condition.name === 'Snowstorm'
    uniforms.tint.value.set(condition.name === 'Sandstorm' ? 0xffcb8a : 0xf0f8ff)
    flakes.visible = uniforms.snow.value = snow
    streaks.visible = !snow && condition.count > 0
    geometry.setDrawRange(0, condition.count * (snow ? 1 : 2))
    uniforms.opacity.value = (snow ? 0.68 : 0.32) * (night ? 0.58 : 1)
    uniforms.velocity.value.set(condition.wind * gust, -condition.fall)
    uniforms.drift.value.addScaledVector(uniforms.velocity.value, dt)
  }
}
