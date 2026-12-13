import * as T from 'three'

const seaLevel = -0.92

// All strips use world coordinates so crests continue across chunk boundaries.
export function oceanMaterial(sky) {
  return new T.ShaderMaterial({
    uniforms: { time: { value: 0 }, sky: { value: sky }, tint: { value: new T.Color() }, chopScale: { value: 1 } },
    vertexShader: `
      uniform float time, chopScale;
      attribute float shore;
      varying vec3 waterPos;
      varying float depth, breaker;
      void main() {
        vec3 p = position;
        float offshore = smoothstep(1., 14., shore);
        float phase = mix(shore, p.x, offshore) * .84 + time * 1.85
                    + .62 * sin(.39 * p.z + time * .42) + .12*p.z;
        float wind = .5+.5*sin(.072*p.z+.043*p.x-time*.46);
        float swell = (sin(phase) + .21*sin(phase*2. - .8))*(.78+.52*wind);
        float chop = sin(p.x*1.48 - p.z*.53 + time*2.36)
                   + .56*sin(p.z*1.32 + p.x*.52 + time*1.64);
        p.y += (.108 + .065*offshore)*swell + .044*chop;
        p.y += .08*sin(.31*p.x + .24*p.z + time*1.15);
        p.y += .09*offshore*sin(.49*p.x-.17*p.z+time*1.34);
        p.y = mix(position.y,p.y,chopScale);
        depth = shore*.21 + p.y - position.y;
        breaker = swell * (1. - smoothstep(2., 10., shore));
        waterPos = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(p,1.);
      }`,
    fragmentShader: `
      uniform vec3 tint;
      uniform sampler2D sky;
      uniform float time;
      varying float depth, breaker;
      varying vec3 waterPos;
      float hash(vec2 p) {
        vec3 q = fract(p.xyx * vec3(.1031,.103,.0973));
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      float noise(vec2 p) {
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main() {
        vec2 p = waterPos.xz;
        vec3 eye = normalize(cameraPosition - waterPos);
        float distanceToEye = distance(cameraPosition, waterPos);
        float detail = 1. - smoothstep(18., 100., distanceToEye);
        float a = noise(p*vec2(2.6,1.4) + vec2(time*.91,-time*.37));
        float b = noise(p*vec2(5.2,3.3) + vec2(time*1.22,time*.43));
        float grain = noise(p*15. + vec2(time*2.,-time));
        vec3 n = normalize(cross(dFdx(waterPos),dFdy(waterPos)));
        n.xz += (vec2(a,b)-.5)*.29*detail;
        n = normalize(mix(n,vec3(0.,1.,0.),.65*smoothstep(40.,170.,distanceToEye)));
        vec3 ray = reflect(-eye,n);
        vec2 uv = vec2(.5 + atan(ray.x,-ray.z)*.3756, .558 + abs(ray.y)*.56);
        vec3 reflection = texture2D(sky,uv).rgb;
        float fresnel = .045 + .79*pow(1.-clamp(dot(eye,n),0.,1.),4.);
        vec3 shallows = mix(vec3(.34,.48,.32),vec3(.038,.46,.39),smoothstep(0.,.83,depth));
        vec3 water = mix(shallows,vec3(.008,.13,.20),smoothstep(.66,4.8,depth));
        water *= .84 + .33*a + .14*b;
        vec3 color = mix(water,reflection,fresnel*.76);
        vec3 sun = normalize(vec3(.444,.17,-.896));
        float glint = max(0.,dot(ray,sun));
        color += vec3(1.,.74,.39)*(pow(glint,68.)*.42 + pow(glint,900.)*3.);
        float bubbles = .48*a + .32*b + .2*grain;
        float wash = 1. - smoothstep(.0,.39,depth + .42*(a-.5));
        float foam = smoothstep(.65,1.17,bubbles + max(wash,breaker*.56));
        color = mix(color,vec3(.93,.965,.89),foam*(.48+.46*grain));
        // Match the background's cylinder projection at the far edge rather
        // than stretching a single row of sky pixels across the horizon.
        vec2 horizonUV = vec2(.5 + atan(-eye.x,eye.z)*.3756, .553 - eye.y*.56);
        color = mix(color,texture2D(sky,horizonUV).rgb,smoothstep(100.,260.,distanceToEye));
        gl_FragColor = vec4(color*tint,1.);
        #include <colorspace_fragment>
      }`,
  })
}

export function oceanStrip(start, center, height, material) {
  // Resolve breaking waves near the beach; space vertices farther apart offshore.
  const offsets = Array.from({ length: 49 }, (_, i) => i * 0.45 - 2.7)
  offsets.push(20, 21, 22, 23, 24, 25, 27, 29, 31, 34, 38, 43, 50, 60, 75, 100, 140, 200, 300, 430)
  const positions = [],
    shore = [],
    indices = []
  for (let row = 0; row <= 200; row++) {
    const s = start + row * 0.5
    const road = height(s)
    // Intersection with the sandy slope used by ground() in world.js.
    const coast = center(s) + 4.6 + (road - seaLevel) / (0.21 + road / 8)
    for (let k = 0; k < offsets.length; k++) {
      const i = shore.length,
        prev = i - offsets.length
      positions.push(coast + offsets[k], seaLevel, -s)
      shore.push(offsets[k])
      if (row && k) indices.push(prev - 1, prev, i, prev - 1, i, i - 1)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('shore', new T.Float32BufferAttribute(shore, 1))
  geometry.setIndex(indices)
  return new T.Mesh(geometry, material)
}
