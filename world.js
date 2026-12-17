import * as T from 'three'
import { oceanMaterial, oceanStrip } from './ocean.js'
import { hazeMaterial, hazeSection, wind } from './atmosphere.js'
import { batch } from './buggy.js'
import { cityScenery } from './city.js'
import { orbit } from './orbit.js'
import { fieldHeight, meadow } from './meadow.js'
import { firCrown, meadowGrass, palmCrown } from './foliage.js'
import { relief } from './relief.js'
import { roadside } from './roadside.js'
import { crowd } from './crowd.js'
import { clutter } from './clutter.js'
import { puddles, visible } from './puddles.js'
import { cloudOf } from './weather.js'
import boulder from './boulder.json'

export const stages = [
  'Alpine Pass', 'Sunset Coast', 'Jungle Run', 'Metro Sprint',
  'Ridge Trial', 'Orbital Rush', 'Desert Dunes', 'Frost Summit',
]
import { lengths } from './grid.js'
export { lengths }
const { sin, cos, abs, max, min } = Math
const loader = new T.TextureLoader(),
  maps = {}
function texture(name) {
  if (!maps[name]) {
    const t = loader.load(import.meta.env.BASE_URL + name)
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.colorSpace = name.endsWith('_n.webp') ? T.NoColorSpace : T.SRGBColorSpace
    t.anisotropy = 8
    maps[name] = t
  }
  return maps[name]
}
function sign() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#ffcf09'
  ctx.fillRect(0, 0, 128, 128)
  ctx.fillStyle = '#18181b'
  ctx.fill(new Path2D('M8 0H66L124 64L66 128H8L66 64Z'))
  return new T.CanvasTexture(c)
}
const arrow = sign()
function foliage() {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 1024
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#878040'
  ctx.fill(new Path2D('M247 1024L256 0L265 1024Z'))
  for (let j = 8; j < 938; j += 9)
    for (const side of [-1, 1]) {
      const w = sin((j / 1024) * Math.PI) ** 0.72 * (175 + Math.random() * 76)
      ctx.fillStyle = `hsl(${74 + Math.random() * 27},46%,${22 + Math.random() * 20}%)`
      ctx.beginPath()
      ctx.moveTo(256, j)
      ctx.quadraticCurveTo(256 + side * w * 0.61, j - w * 0.18, 256 + side * w, j - w * 0.74)
      ctx.quadraticCurveTo(256 + side * w * 0.65, j - w * 0.1, 256, j + 10)
      ctx.fill()
    }
  return new T.CanvasTexture(c)
}
const leaf = foliage()
leaf.colorSpace = T.SRGBColorSpace
// Survey points every 25 metres. Ease into each crest and hollow, with
// shorter rock steps between the longer climbs.
const trialProfile = [
  0, 7, 3, 14, 16, 6, 12, 1, 5, 16, 22, 11, 15, 5, 0, 10,
  7, 18, 25, 14, 20, 9, 4, 14, 10, 21, 11, 6, 16, 23, 13, 4, 7,
]
function trialElevation(s) {
  const u = max(0, min(trialProfile.length - 1, s / 25))
  const i = min(Math.floor(u), trialProfile.length - 2)
  const t = u - i
  return trialProfile[i] + (trialProfile[i + 1] - trialProfile[i]) * t * t * (3 - 2 * t)
    + 0.42 * sin(s / 3.4) + 0.19 * sin(s / 1.55)
}

export function landscape(scene, stage) {
  if (stage === 5) return orbit(scene, texture)
  const free = stage === -1
  const trial = stage === 4, desert = stage === 6, winter = stage === 7
  const id = free || trial || winter ? 0 : desert ? 1 : stage
  const beach = stage === 1,
    jungle = id === 2,
    city = id === 3
  const time = { value: 0 }
  const windScale = { value: 1 }
  const haze = hazeMaterial(time, city ? 1 : id)
  const daylightHaze = haze.uniforms.density.value
  const night = { value: 0 }, snowfall = { value: 0 }
  const cliffs = city ? null : relief(stage, texture, snowfall)
  const skyline = free ? cliffs.section(0) : null
  if (skyline) scene.add(skyline)
  const wetness = { value: 0 }
  // Alternate sheltered sections, open valleys, and steep rocky cuts.
  function clearing(s, side) {
    return T.MathUtils.smoothstep(sin(s / 71 + side * 0.84 - 1.4) + 0.33 * sin(s / 31), -0.12, 0.85)
  }
  function ridge(s, side) {
    return T.MathUtils.smoothstep(cos(s / 48 + side * 1.64) + 0.4 * sin(s / 17), 0.24, 1.3)
  }
  const sky = texture(['alpine.jpg', 'coast.jpg', 'jungle.jpg', 'metro.jpg'][id])
  const skyTint = { value: new T.Color() }
  const streets = city ? cityScenery(sky, texture('concrete_wall_004.webp'), skyTint) : null
  sky.wrapS = T.MirroredRepeatWrapping
  sky.wrapT = T.ClampToEdgeWrapping
  // A distant, world-fixed panorama. Project its rays with the game camera,
  // but keep the backdrop at far depth without reducing road depth precision.
  const radius = beach ? 40000 : 12000
  const panorama = new T.CylinderGeometry(radius, radius, radius * 6, 128, 1, true)
  const uv = panorama.attributes.uv
  const horizon = [0.548, 0.553, 0.56, 0.45][id]
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, 0.5 + (0.5 - uv.getX(i)) * 2.36, horizon + (uv.getY(i) - 0.5) * 3.36)
  }
  const backdrop = new T.Mesh(
    panorama,
    new T.MeshBasicMaterial({
      map: sky,
      side: T.BackSide,
      fog: false,
      depthWrite: false,
    }),
  )
  const skyPower = { value: 1 }
  const dusk = { value: 0 }, solar = { value: new T.Vector3() }
  backdrop.material.onBeforeCompile = (shader) => {
    shader.uniforms.skyPower = skyPower
    shader.uniforms.dusk = dusk
    shader.uniforms.solar = solar
    shader.fragmentShader = 'uniform float skyPower,dusk; uniform vec3 solar; varying vec3 skyRay;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `outgoingLight*=skyPower;
       if(dusk>0.){
         vec3 ray=normalize(skyRay);
         float facing=max(0.,dot(ray,solar));
         float glow=pow(facing,12.);
         float horizon=1.-smoothstep(.04,.49,abs(ray.y));
         float clouds=dot(outgoingLight,vec3(.24,.64,.12));
         vec3 light=mix(vec3(.22,.16,.46),vec3(1.42,.42,.13),horizon);
         light+=vec3(1.5,.42,.07)*glow;
         outgoingLight=mix(outgoingLight,clouds*light+outgoingLight*.12,dusk);
       }
       #include <opaque_fragment>`,
    )
    shader.vertexShader = 'varying vec3 skyRay;\n' + shader.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\nskyRay=(modelMatrix*vec4(position,1.)).xyz-cameraPosition; gl_Position.z = gl_Position.w;',
    )
    if (desert) shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `float altitude = smoothstep(.55,.88,vMapUv.y);
       diffuseColor.rgb *= mix(vec3(1.,.68,.38),vec3(.14,.42,.81),altitude)
          + .12*texture2D(map,vec2(vMapUv.x,max(.66,vMapUv.y))).rgb;`,
    )
  }
  backdrop.renderOrder = 100
  scene.add(backdrop)
  scene.fog = new T.Fog(
    desert ? 0xf9c78a : winter ? 0xdceafa : [0xa4b6c5, 0xffe1bb, 0xb3c2b7, 0xd4c8b9][id],
    jungle ? 18 : 45,
    jungle ? 160 : 265,
  )
  scene.background = scene.fog.color
  const daylightFog = scene.fog.clone()
  const jumps = free ? [] : [
    [67, 561, 897, 1218, 1484, 1806, 2123, 2677, 2994],
    [82, 393, 801, 1235, 1644, 1849, 2257, 2460],
    [88, 504, 815, 1299, 1468, 1782, 2265, 2573, 2912, 3231],
    [],
    [],
    [],
    [100, 450, 835, 1220, 1600, 1960, 2335, 2730, 3100, 3420],
    [185, 760, 1380, 1990, 2500],
  ][stage]
  function route(s) {
    if (desert) return 24 * sin(s / 54) - 7 * sin(s / 19)
    if (winter) return 14 * sin(s / 28) - 6 * sin(s / 13) + 19 * sin(s / 73)
    return city
      ? 18 * cos(s / 59) - 7 * cos(s / 26) + 3 * sin(s / 15)
      : beach
        ? 10 * sin(s / 31) - 5 * sin(s / 16)
        : jungle
          ? 17 * sin(s / 31) + 6 * cos(s / 14)
          : 15 * sin((s - 18) / 38) + 8 * cos((s - 4) / 21) + 12 * sin(s / 83)
  }
  // Keep the takeoff and landing on a common tangent, with eased transitions.
  const runways = jumps.map((lip) => ({
    lip,
    start: route(lip - 12),
    slope: (route(lip + 70) - route(lip - 12)) / 82,
  }))
  function center(s) {
    if (free) return 0
    if (trial) return 9 * sin(s / 12) - 3 * sin(s / 5.6) + 8 * sin(s / 32)
    for (const section of runways) {
      const d = s - section.lip
      if (d < -44 || d > 102) continue
      const t = min(1, (d + 44) / 32, (102 - d) / 32)
      const blend = t * t * (3 - 2 * t)
      return route(s) * (1 - blend) + (section.start + (d + 12) * section.slope) * blend
    }
    return route(s)
  }
  const standing = free || winter ? null : puddles(stage, lengths[stage], jumps, center, {
    narrow: trial, frozen: s => id === 0 && sin(s * 0.012 - 2) > 0.45,
  })
  const pools = { value: Array.from({ length: visible }, () => new T.Vector4(0, 1e6, 1, 1)) }
  const poolFill = { value: 0 }
  function terrain(s) {
    if (desert) return 6 * cos(s / 24) + 2.2 * cos(s / 10) + 9 * sin(s / 85)
    if (winter) return s * 0.055 + 12 * sin(s / 58) - 4 * sin(s / 18)
    return city
      ? 1.65 * sin(s / 82) + 0.57 * cos(s / 35)
      : beach
        ? 0.36 * sin(s / 17)
        : 2.25 * cos(s / 39 + 0.77) + 1.9 * cos(s / 71) + 0.32 * sin(s / 10) + 0.053 * sin(s / 3)
  }
  // A consistent landing grade prevents a downhill bend from turning a
  // small crest into a cliff. Blend back into rolling terrain at either end.
  for (const section of runways) {
    section.base = terrain(section.lip - 10)
    section.grade = (terrain(section.lip + 50) - section.base) / 60
  }
  function elevation(s) {
    if (trial) return trialElevation(s)
    for (const section of runways) {
      const d = s - section.lip
      if (d < -35 || d > 75) continue
      const t = min(1, (d + 35) / 25, (75 - d) / 25)
      const blend = t * t * (3 - 2 * t)
      return terrain(s) * (1 - blend) + (section.base + (d + 10) * section.grade) * blend
    }
    return terrain(s)
  }
  function height(s) {
    for (const lip of jumps) {
      const d = s - lip
      if (d < -16 || d > 14) continue
      const t = d < 0 ? 1 + d / 16 : 1 - d / 14
      return elevation(s) + (desert ? 1.12 : 0.48) * (d < 0 ? t * t : t * t * (3 - 2 * t))
    }
    return elevation(s)
  }
  const slope = (s) => center(s + 0.5) - center(s - 0.5)
  function roadHeight(s, x) {
    if (city) return height(s) + 0.007 * sin(s * 1.3 + x)
    if (trial) {
      const steps = max(0, sin(s / 7)) * sin(s * 1.42 + x * 0.9)
      return height(s) + max(0, 1 - abs(x) / 5) * (0.25 * steps + 0.12 * x * sin(s / 4))
    }
    const rut = abs(x) - 1.15 - 0.19 * sin(s * 0.39)
    if (winter) {
      const bank = T.MathUtils.smoothstep(abs(x), 3.2, 5)
      return height(s) + bank * (0.78 + 0.23 * sin(s / 4 + x)) +
        0.08 * sin(s * 0.68 + x) - 0.14 * Math.exp(-4 * rut * rut)
    }
    if (desert) return height(s) + 0.1 * sin(s * 0.52 + x) + 0.055 * sin(s * 1.38 - x * 0.3)
    const washboard = 0.042 * sin(2.25 * s + x + sin(s * 0.43))
    const bumps = 0.14 * sin(s * 0.83 + 1.2 * x) * cos(s * 0.25 - x * 0.71)
    const ridges = 0.115 * sin(s * 0.57 + sin(s * 0.2) + 0.46 * x)
    const roughness = [1, 0.86, 1.15][id] * max(0, min(1, 5 - abs(x)))
    return height(s) + roughness * (bumps + washboard + ridges - 0.09 * Math.exp(-6 * rut * rut))
  }
  const ground = (s, x) => {
    if (city) return height(s) + 0.095
    const d = max(0, abs(x) - 4.6)
    if (desert) {
      const dune = 0.5 + 0.5 * sin(x / 12 + 1.3 * sin(s / 31) + s / 21)
      const sand = 12 * dune ** 1.6 + 4 * sin(x / 13 - s / 38) - 3
      return height(s) + T.MathUtils.smoothstep(d, 1, 33) * sand + d * 0.055
    }
    if (beach && x > 0) return height(s) * max(0, 1 - d / 8) - d * 0.21
    // Give the verge a gradual crossfall before the hillside rises.
    const rough = 0.22 + 0.78 * T.MathUtils.smoothstep(d, 2.5, 8)
    const side = Math.sign(x)
    const relief = ridge(s, side) * (jungle ? 0.81 : 0.62) - clearing(s, side) * 0.42
    return (
      height(s) + (winter ? 0.9 + min(18, d * 0.56 * rough) : 0) +
      rough * relief * min(22, max(0, d - 2)) +
      rough * d * (0.215 + 0.19 * sin(s / 31 + Math.sign(x) * 2) + 0.12 * sin(s / 9 + x * 0.12)) +
      rough * min(1, d * 0.42) * (0.31 * sin(x * 2 + s / 3) + 0.42 * cos(s / 5 - x) + 0.17 * sin(x * 4 + s * 2))
    )
  }
  const lam = (map, color = 0xffffff) => new T.MeshLambertMaterial({ map, color, side: T.DoubleSide })
  const contactShadow = new T.Vector4()
  const shadowStrength = { value: 1 }
  const brakeGlow = { value: 0 }
  const snowBand = { value: winter ? 2 : id === 0 && !free ? 1 : 0 }
  function soil(map, color, isRoad = false, normals = null) {
    const mat = new T.MeshPhongMaterial({
      color,
      map,
      normalMap: normals,
      normalScale: new T.Vector2(0.81, 0.81),
      bumpMap: normals ? null : map,
      bumpScale: 0.009,
      specularMap: map,
      specular: jungle ? 0xe1d6be : 0xbba380,
      shininess: jungle ? 26 : 13,
      side: T.DoubleSide,
    })
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.carPose = { value: contactShadow }
      shader.uniforms.shadowStrength = shadowStrength
      shader.uniforms.brakeGlow = brakeGlow
      shader.uniforms.snowBand = snowBand
      shader.uniforms.roadSurface = { value: isRoad ? 1 : 0 }
      shader.uniforms.asphalt = { value: city && isRoad ? 1 : 0 }
      shader.uniforms.skyline = { value: sky }
      shader.uniforms.night = night
      shader.uniforms.skyTint = skyTint
      shader.uniforms.snowfall = snowfall
      shader.uniforms.wetness = wetness
      shader.uniforms.pools = pools
      shader.uniforms.poolFill = poolFill
      shader.uniforms.sand = { value: desert ? 1 : 0 }
      shader.uniforms.aggregate = { value: texture('gravel_road.webp') }
      shader.uniforms.snowDetail = { value: texture('snow_02.webp') }
      shader.vertexShader =
        'varying vec2 terrainXZ;\n' +
        shader.vertexShader.replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
          terrainXZ = worldPosition.xz;`,
        )
      shader.fragmentShader =
        `uniform sampler2D skyline, aggregate, snowDetail;
         uniform vec3 skyTint;
         uniform vec4 carPose, pools[${visible}];
         uniform float poolFill;
         uniform float night, snowfall, wetness, sand, shadowStrength, brakeGlow, snowBand, roadSurface, asphalt;
         varying vec2 terrainXZ;\n` +
        shader.fragmentShader
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
          float freeze = sin(-terrainXZ.y*.012 - 2.) + .17*sin(terrainXZ.x*.55+terrainXZ.y*.34);
          float snow = snowBand*smoothstep(.69,1.12,freeze+diffuseColor.g*.65);
          if(sand>.5){
            float ripple = sin(terrainXZ.y*9.+terrainXZ.x*2.+sin(terrainXZ.x*1.6));
            diffuseColor.rgb = vec3(.88,.46,.14)*(.56+diffuseColor.r*.68+.028*ripple)*(1.-.21*roadSurface);
          }
          float rut = abs(abs(vMapUv.x-.5)-.115+.012*sin(vMapUv.y*5.));
          float channel = 1.-smoothstep(.011,.062,rut);
          float grit = texture2D(aggregate,terrainXZ*.43).r;
          float variation = texture2D(aggregate,terrainXZ*.036).r;
          float dirt = roadSurface*(1.-asphalt);
          diffuseColor.rgb *= 1.+dirt*(clamp((grit-.21)*2.4,-.35,.6)-channel*.18);
          float puddle = wetness*roadSurface*smoothstep(.17,.27,
            variation+.047*channel+.027*sin(terrainXZ.y*1.3)-.12*grit);
          float pool = 0.;
          if(roadSurface>.5 && poolFill>0.) for(int i=0;i<${visible};i++) {
            vec2 q = (terrainXZ-pools[i].xy)/pools[i].zw;
            pool = max(pool,1.-smoothstep(.8,.98,length(q)/poolFill+.5*(variation-.25)));
          }
          // Only the pools that slow a car should read as standing water.
          puddle = max(puddle*.4,pool);
          snow = max(snow,snowfall);
          snow *= 1.-roadSurface*(.15+.65*(1.-smoothstep(.012,.056,rut)));
          if(snowBand>1.5) snow = 1.-roadSurface*(.09+.24*(1.-smoothstep(.012,.06,rut)));
          if(snow>.001) {
            vec3 flakes = texture2D(snowDetail,terrainXZ*.25).rgb;
            diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.56,.68,.8)*(.39+flakes)+.19*diffuseColor.rgb,snow);
          }
          float ice = step(1.5,snowBand)*roadSurface*smoothstep(.73,.9,sin(-terrainXZ.y*.046-2.));
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.22,.43,.61)+.12*diffuseColor.rgb,ice);
          diffuseColor.rgb *= 1.-wetness*.28-puddle*.25;
          if(asphalt>.5) {
            float lateral=abs(vMapUv.x-.5)*10.;
            float stripe=1.-smoothstep(.052,.07,abs(lateral-.115));
            float edges=1.-smoothstep(.054,.073,abs(lateral-4.62));
            float crosswalk=step(37.,mod(-terrainXZ.y,100.))*step(mod(-terrainXZ.y,100.),40.)*step(.43,fract(lateral*1.26));
            float paintWear=smoothstep(.012,.145,diffuseColor.g);
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.93,.52,.046),stripe*paintWear);
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.84,.84,.81),max(crosswalk,edges)*paintWear);
          }
          diffuseColor.rgb = mix(diffuseColor.rgb,mix(diffuseColor.rgb*.5,vec3(.3,.37,.43),.35+.5*asphalt),.8*pool*(1.-.9*night));`,
          )
          .replace(
            '#include <normal_fragment_maps>',
            `#include <normal_fragment_maps>
             #ifdef USE_NORMALMAP_TANGENTSPACE
               vec3 grains = texture2D(normalMap,vNormalMapUv*5.3).xyz*2.-1.;
               normal = normalize(normal + tbn*vec3(grains.xy*.33,0.));
               normal = normalize(mix(normal,nonPerturbedNormal,puddle*.92));
             #endif`,
          )
          .replace(
            '#include <opaque_fragment>',
            `
          vec2 d = terrainXZ - carPose.xy;
          outgoingLight += vec3(.32,.45,.57)*(1.-.94*night)*max(ice,wetness*.6)*roadSurface*
            pow(1.-abs(dot(normal,normalize(vViewPosition))),4.);
          if(asphalt>.5 || puddle>.01 || ice>.01) {
            vec3 ray=transformDirectionByInverseViewMatrix(reflect(-normalize(vViewPosition),normal),viewMatrix);
            vec2 reflected=vec2(.5+atan(ray.x,-ray.z)*.3756,.43+ray.y*.52);
            vec3 cityLight=texture2D(skyline,reflected).rgb*skyTint;
            float fresnel = pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.);
            float glaze = max(ice*.6,puddle);
            outgoingLight+=cityLight*(.13*asphalt+glaze*.83)*(1.-.95*night)*fresnel;
          }
          vec2 local = abs(vec2(dot(d,carPose.zw), dot(d,vec2(-carPose.w,carPose.z))));
          float ahead = dot(d,vec2(carPose.w,-carPose.z));
          float beam = abs(local.x-.78)/max(.1,1.+ahead*.29);
          outgoingLight += night*diffuseColor.rgb*vec3(1.32,1.2,1.02)*
            smoothstep(1.,4.,ahead)*(1.-smoothstep(12.,65.,ahead))*(1.-smoothstep(.21,.88,beam));
          if(asphalt>.5){
            vec2 lamp=vec2(abs(vMapUv.x-.5)*10.-3.89,mod(-terrainXZ.y+3.5,25.)-12.5);
            outgoingLight+=night*vec3(1.,.62,.24)*(.07+diffuseColor.rgb)*exp(-dot(lamp,lamp)*.043);
          }
          float chassis = 1. - smoothstep(.35,1.65,length(local / vec2(1.2,1.9)));
          float tires = 1. - smoothstep(.13,.78,length(local - vec2(1.15,1.23)));
          outgoingLight *= 1. - shadowStrength * max(.93*chassis,.97*tires);
          vec2 trail = (local-vec2(.64,2.1))*vec2(1.75,.88);
          outgoingLight += vec3(.26,.013,.002)*brakeGlow*exp(-dot(trail,trail))*
            smoothstep(1.,1.6,dot(d,vec2(-carPose.w,carPose.z)));
          #include <opaque_fragment>`,
          )
    }
    return mat
  }
  const road = soil(
    texture(city ? 'asphalt_02.webp' : desert ? 'gravelly_sand.jpg' : 'road.jpg'),
    [0xf1e4cf, 0xfff6e0, 0xbe9372, 0xd4d9df][id],
    true,
    texture(city ? 'asphalt_02_n.webp' : winter ? 'snow_02_n.webp' : desert ? 'gravelly_sand_n.webp' : 'gravel_road_n.webp'),
  )
  const field = soil(
    texture(
      city
        ? 'concrete_wall_004.webp'
        : free ? 'grass_ground.webp' : beach || desert
          ? 'gravelly_sand.jpg'
          : jungle
            ? 'forest_leaves_03.webp'
            : 'aerial_rocks_01.webp',
    ),
    jungle ? 0x91b978 : 0xffffff,
    false,
    city ? null : texture(free ? 'grass_ground_n.webp' : winter ? 'snow_02_n.webp' : beach || desert ? 'gravelly_sand_n.webp' : 'aerial_rocks_01_n.webp'),
  )
  if (free) field.color.multiplyScalar(1.72)
  const stone = soil(texture('rock_07.webp'), 0xe0dcd4, false, texture('rock_07_n.webp'))
  const gravel = lam(null, beach ? 0x967354 : 0x625346)
  function canopy(map) {
    const mat = new T.MeshPhongMaterial({
      map,
      alphaTest: 0.38,
      alphaToCoverage: true,
      side: T.DoubleSide,
      specularMap: map,
      specular: 0x908659,
      shininess: 24,
      bumpMap: map,
      bumpScale: 0.023,
    })
    // Thin leaves also transmit warm sunlight when viewed against the sun.
    mat.onBeforeCompile = (shader) => {
      wind(shader, time, map === leaf ? 'palm' : 'fir', windScale)
      shader.uniforms.frost = snowfall
      shader.uniforms.bough = { value: mat === bough ? 1 : 0 }
      shader.fragmentShader = `uniform float frost, bough;\n` + shader.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
          float deposit = frost * (.18 + .68*bough) * smoothstep(.04,.27,diffuseColor.g);
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.65,.75,.9),deposit);`,
      )
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        #if NUM_DIR_LIGHTS > 0
          float backlight = max(0., dot(normalize(-vViewPosition), directionalLights[0].direction));
          float transmission = min(1., directionalLights[0].color.r * .25);
          outgoingLight += transmission * diffuseColor.g * vec3(1.25, 0.88, 0.25) * pow(backlight, 6.);
        #endif
        #include <opaque_fragment>`,
      )
    }
    mat.customProgramCacheKey = () => (map === leaf ? 'palm' : 'fir')
    return mat
  }
  const leafMat = canopy(leaf)
  const bough = canopy(texture('bough.webp'))
  bough.vertexColors = true
  bough.alphaTest = 0.27
  const fir = firCrown()
  const tuft = meadowGrass(texture('fescue.webp'))
  const trees = id === 0 ? [0, 1].map((n) => canopy(texture(`conifer${n}.webp`))) : []
  if (winter) trees.forEach((tree) => {
    tree.emissive.set(0x52637a)
    tree.color.set(0xc1d8ff)
  })
  if (winter) bough.emissive.set(0x303947)
  const shrub = canopy(texture('shrub.webp'))
  shrub.color.set(0x99bb99)
  const crown = city || jungle ? canopy(texture('crown.webp')) : null
  if (crown) crown.color.set(0xb9cbbb)
  const bark = texture('bark.webp')
  bark.repeat.y = 4
  const wood = new T.MeshPhongMaterial({
      map: bark,
      bumpMap: bark,
      bumpScale: 0.034,
      specular: 0x35271b,
      shininess: 12,
    }),
    white = lam(null, 0xede8db),
    black = lam(null, 0x171a1b),
    yellow = lam(null, 0xffb600)
  const chevron = new T.MeshBasicMaterial({ map: arrow, side: T.DoubleSide })
  const grassMat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  grassMat.onBeforeCompile = (shader) => wind(shader, time, 'grass', windScale)
  const hills = free ? meadow(scene, field, tuft) : null
  const plane = new T.PlaneGeometry(1, 1, 1, 5),
    rockGeo = new T.BufferGeometryLoader().parse(boulder),
    pebble = new T.IcosahedronGeometry(1),
    trunk = new T.CylinderGeometry(0.65, 1, 1, 7)
  const palm = palmCrown()
  const water = beach ? oceanMaterial(sky) : null
  const leafDepth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking })
  const firDepth = leafDepth.clone()
  leafDepth.onBeforeCompile = (shader) => wind(shader, time, 'palm', windScale)
  firDepth.onBeforeCompile = (shader) => wind(shader, time, 'fir', windScale)
  const chunks = new Map()
  const roadsideProps = roadside(chunks, surface)
  const litter = free ? null : clutter({ stage, length: lengths[stage], jumps, city, trial, center, slope })
  const fans = free ? null : crowd({ stage, length: lengths[stage], jumps, city, desert, beach, center, slope, ground, height, surface })
  const signBox = new T.BoxGeometry()
  const lanes = Array.from({ length: 21 }, (_, i) => i * 0.5 - 5)
  const side = [5, 5.55, 6, 7, 8, 9, 10, 11, 12, 14, 16, 18, 21, 25, 31, 40, 60, 90]
  // Query the same triangles the renderer uses, including their diagonal split.
  function surface(s, X) {
    const start = Math.floor(s / 100) * 100
    const chunk = chunks.get(start)
    if (!chunk) {
      const dx = X - center(s)
      const blend = min(1, max(0, (abs(dx) - 5) / 0.55))
      return roadHeight(s, dx) * (1 - blend) + ground(s, dx) * blend
    }
    const row = (s - start) * 2,
      j = Math.floor(row),
      t = row - j
    let vertices = chunk.roadVertices, stride = lanes.length * 3
    const edge = (k) => vertices[j * stride + k] * (1 - t) + vertices[(j + 1) * stride + k] * t
    const left = X < edge(0)
    if (left || X > edge(stride - 3)) {
      vertices = left ? chunk.left : chunk.right
      stride = side.length * 3
    }
    let lo = 0, hi = stride / 3 - 1
    while (hi - lo > 1) {
      const mid = (hi + lo) >> 1
      if (X < edge(mid * 3)) hi = mid
      else lo = mid
    }
    const a = j * stride + lo * 3, b = a + stride
    const diagonal = vertices[a] * (1 - t) + vertices[b + 3] * t
    if (X > diagonal) {
      const u = min(1 - t, (X - diagonal) / (vertices[a + 3] - vertices[a]))
      return vertices[a + 1] * (1 - u - t) + vertices[a + 4] * u + vertices[b + 4] * t
    }
    const u = min(t, (diagonal - X) / (vertices[b + 3] - vertices[b]))
    return vertices[a + 1] * (1 - t) + vertices[b + 1] * u + vertices[b + 4] * (t - u)
  }
  function chunk(start) {
    const group = new T.Group(),
      objects = [],
      bins = new Map()
    if (water) group.add(oceanStrip(start, center, height, water))
    if (cliffs) group.add(cliffs.section(start, center, elevation))
    if (!city) group.add(hazeSection(start, center, ground, id, haze))
    let seed = 31997 + start + id
    const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
    function stripe(offsets, mat) {
      const pos = [],
        uv = [],
        idx = [],
        w = offsets.length
      for (let j = 0; j <= 200; j++) {
        const s = start + j * 0.5
        offsets.forEach((x, k) => {
          const edge = !city && abs(x) === 5 ? sin(s * 0.85) * 0.22 + cos(s * 1.81) * 0.11 : 0
          const dx = x + edge
          const y = abs(x) <= 5 ? roadHeight(s, x) : ground(s, dx)
          pos.push(center(s) + dx, y - (desert ? 0 : max(0, abs(x) - 33) * 1.43), -s)
          uv.push(mat === road ? x / 10 + 0.5 : x / 8, s / (mat === road ? 14 : 8))
          const a = j * w + k
          if (j && k) idx.push(a - w - 1, a - w, a, a - w - 1, a, a - 1)
        })
      }
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      g.setIndex(idx)
      g.computeVertexNormals()
      const m = new T.Mesh(g, mat)
      m.receiveShadow = true
      group.add(m)
      return g.attributes.position.array
    }
    const roadVertices = stripe(lanes, road)
    const right = stripe(side, field)
    const left = stripe(side.map((x) => -x).reverse(), field)
    const dummy = new T.Object3D()
    const props = []
    // Register now so scenery can be placed on the finished ground mesh.
    chunks.set(start, { group, objects, roadVertices, left, right, props })
    function prop(s, x, y, height, radius, tree = false) {
      const item = { id: `${start}:${props.length}`, s, x, y, height, radius, tree, parts: [] }
      props.push(item)
      return item
    }
    function put(g, m, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0, owner, panel = 0) {
      if (!bins.has(m)) bins.set(m, { g, arr: [] })
      dummy.position.set(x, y, z)
      dummy.scale.set(w, h, d)
      dummy.rotation.set(rx, ry, rz)
      dummy.updateMatrix()
      const bin = bins.get(m)
      if (owner) owner.parts.push({ bin, index: bin.arr.length, panel })
      bin.arr.push(dummy.matrix.clone())
    }
    const blades = [],
      colors = []
    const markers = new T.Group()
    function box(mat, x, y, z, w, h, d) {
      const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat)
      m.position.set(x, y, z)
      markers.add(m)
      return m
    }
    streets?.section(start, box, rand, center, height, slope)
    if (city) {
      for (const dir of [-1, 1])
        for (let j = 0; j < 6; j++) {
          const s = start + j * 16 + 6,
            x = center(s) + dir * 8.25,
            y = height(s)
          const h = 4 + rand() * 2
          box(black, x, y + 0.23, -s, 1.42, 0.25, 1.42)
          put(trunk, wood, x, y + h * 0.47, -s, 0.145, h * 0.94, 0.145)
          for (let k = 0; k < 4; k++)
            put(
              plane,
              crown,
              x + rand() - 0.5,
              y + h + 0.45 * rand(),
              -s,
              h * 1.2,
              h * 1.17,
              1,
              0,
              k * 0.79,
            )
        }
    }
    for (const dir of city ? [] : [-1, 1]) {
      if (!desert && (!beach || dir === -1)) {
        for (let i = 0; i < (beach ? 18 : 145); i++) {
          const s = start + rand() * 100,
            dx = dir * (11.8 + rand() ** 1.5 * 43.1),
            x = center(s) + dx,
            y = ground(s, dx) - (id === 0 ? 1.45 : 0.6)
          const open = clearing(s, dir)
          const h = (5 + rand() * 12) * (id === 0 && s > 16 && s < 136 ? 0.48 : 1) * (1 - 0.45 * open)
          if (open > 0 && rand() < open * 0.95) continue
          if (fans.clears(s, dx)) continue
          if (
            id === 0 &&
            s > 15 &&
            s < 160 &&
            abs(x - center(0) - s * slope(0)) < s * 0.31 &&
            rand() < 0.87
          )
            continue
          // Leave windows between groves to reveal the cliffs beyond.
          if (abs(dx) > 33 || (abs(dx) > 12 && sin(s / 24 + dir * 1.2) > -0.13)) continue
          let sapling
          if (abs(dx) < 12) {
            const base = ground(s, dx)
            if (h <= 6.5) {
              const radius = h * (id === 0 ? 0.018 : 0.022)
              sapling = prop(s, x, base, y + h - base, radius, true)
              // Leave the root attached when the trunk breaks above the soil.
              put(trunk, wood, x, base + 0.03, -s, radius * 1.12, 0.48, radius * 1.12)
            } else objects.push([s, x, 0.37])
          }
          if (id === 0) {
            const mat = trees[i % 2],
              r = rand() * 0.7
            if (abs(dx) < 16) {
              const length = sapling ? sapling.height - 0.2 : h
              put(trunk, wood, x, y + h - length * 0.5, -s, h * 0.018, length, h * 0.018, 0, 0, 0, sapling)
              put(fir, bough, x, y, -s, h, h, h, 0, r * 8, 0, sapling)
              continue
            }
            put(plane, mat, x, y + h / 2, -s, h * 0.49, h, 1, 0, r)
            if (abs(dx) < 24) put(plane, mat, x, y + h / 2, -s, h * 0.49, h, 1, 0, r - 1.57)
          } else {
            const lean = (rand() - 0.5) * (sapling ? 0.08 : 0.35)
            const length = sapling ? sapling.height - 0.2 : h
            put(trunk, wood, x, y + h - length / 2, -s, h * 0.022, length, h * 0.022, 0, 0, lean, sapling)
            const size = min(10, h)
            put(palm, leafMat, x - h * sin(lean) / 2, y + h * (1 + cos(lean)) / 2, -s,
              size, size, size, (rand() - 0.5) * 0.5, rand() * 6, lean, sapling)
            if (jungle)
              for (let k = 0; k < 3; k++)
                put(plane, crown, x, y + h * 0.69, -s, h * 0.86, h * 0.81, 1, 0, k, 0, sapling)
          }
        }
        for (let i = 0; i < 110; i++) {
          const s = start + rand() * 100,
            dx = dir * (11.2 + rand() ** 1.6 * 15.7),
            x = center(s) + dx
          if (fans.clears(s, dx)) continue
          const r = min(
            (abs(dx) - 10.3) * 0.82,
            (0.18 + rand() ** 3 * min(4, (abs(dx) - 5) * 0.62)) *
              (beach ? 0.62 : 1) *
              (1 - 0.75 * clearing(s, dir) + 0.6 * ridge(s, dir)),
          )
          put(
            rockGeo,
            stone,
            x,
            ground(s, dx) - r * 0.25,
            -s,
            r * 1.26,
            r * 0.96,
            r,
            rand() - 0.5,
            rand() * 6.28,
            rand() - 0.5,
          )
          if (r > 0.54 && abs(dx) < 15) objects.push([s, x, r])
          if (jungle || (beach && i % 4 === 0))
            put(palm, leafMat, x, ground(s, dx) + 0.35, -s, 2, 1.8, 1, -0.3, rand())
          if (!winter && i % 3 === 0 && abs(dx) < 19 && abs(dx) > 7.5) {
            const size = jungle ? 3.5 : 1.4 + 1.2 * cos(s * 0.39)
            for (let k = 0; k < 2; k++)
              put(
                plane,
                shrub,
                x,
                ground(s, dx) + size * 0.23,
                -s,
                size * 1.25,
                size,
                1,
                -0.14,
                k * 1.42,
              )
          }
        }
      }
      if (beach && dir === 1 && start % 300 === 100) {
        // Eroded sea stacks sit well outside the racing line.
        for (let j = 0; j < 14; j++) {
          const s = start + 28 + rand() * 47
          const size = 2 + rand() * 7
          put(
            rockGeo,
            stone,
            center(s) + 32 + rand() * 22,
            -1.8,
            -s,
            size,
            size * (0.5 + rand() * 1.8),
            size,
            0.2,
            rand() * 3,
            0.18,
          )
        }
      }
      for (let i = 0; i < (winter || desert ? 0 : 420); i++) {
        const s = start + rand() * 100,
          dx = dir * (rand() ** 0.28 * 5.5),
          r = 0.018 + rand() ** 3 * 0.084
        const y = abs(dx) < 5 ? roadHeight(s, dx) : ground(s, dx)
        put(pebble, gravel, center(s) + dx, y - 0.01, -s, r, r * 0.51, r * 0.77, 0, rand())
      }
      if (!desert && !winter && (!beach || dir < 0))
        for (let i = 0; i < 1700; i++) {
          const s = start + rand() * 100,
            dx = dir * (4.8 + rand() ** 1.9 * 10),
            x = center(s) + dx,
            y = ground(s, dx) - 0.1
          const meadow = clearing(s, dir)
          if (i % 3 === 0) {
            const size = 0.44 + 0.24 * sin(s * 6 + x)
            put(plane, tuft, x, y + 0.5 * size, -s, size * 1.85, size, 1, 0, s)
          }
          const h = (0.2 + rand() * 0.56) * (jungle ? 1.7 : 1) * (1 + 0.42 * meadow),
            t = 0.23 + rand() * 0.4
          for (let j = 0; j < 7; j++) {
            const X = x + rand() * 0.4,
              Z = -s + rand() * 0.32
            blades.push(
              X,
              y,
              Z,
              X + 0.024,
              y,
              Z + 0.02,
              X + (rand() - 0.5) * 0.52,
              y + h * rand(),
              Z + 0.1,
            )
            colors.push(
              0.068,
              0.06,
              0.015,
              0.095,
              0.074,
              0.016,
              jungle ? t * 0.32 : t * (1 + meadow * 0.5),
              t * 0.93,
              t * 0.22,
            )
          }
          if (!beach && meadow > 0.35 && rand() < 0.32) {
            const tint = jungle ? [1, 0.23, 0.08] : rand() < 0.55 ? [1, 0.78, 0.13] : [0.81, 0.62, 1]
            const top = y + h * 0.8
            blades.push(x - 0.069, top, -s, x + 0.069, top, -s, x, top + 0.11, -s + 0.041)
            colors.push(...tint, ...tint, ...tint)
          }
        }
      for (const lip of jumps) {
        if (lip < start || lip >= start + 100) continue
        const X = center(lip) + dir * 4.85,
          Y = roadHeight(lip, dir * 4.85)
        const sign = prop(lip, X, Y, 2.7, 0.32)
        put(signBox, black, X, Y + 1.2, -lip, 0.09, 2.6, 0.09, 0, 0, 0, sign)
        for (let i = 0; i < 3; i++) {
          put(signBox, chevron, X, Y + 1.06 + i * 0.64, -lip + 0.1, 0.64, 0.72, 0.04,
            0, -Math.atan(slope(lip)), Math.PI / 2, sign, i + 1)
        }
      }
      for (let s = start + 10; s < start + 100; s += trial ? 10 : 20) {
        const x = center(s) + dir * (trial ? 3.65 : 5.25),
          y = ground(s, dir * 5.25)
        const post = prop(s, x, y, 0.94, 0.06)
        put(signBox, white, x, y + 0.42, -s, 0.11, 1.04, 0.11, 0, 0, 0, post)
        put(signBox, black, x, y + 0.79, -s, 0.12, 0.26, 0.12, 0, 0, 0, post)
        put(signBox, yellow, x, y + 0.83, 0.07 - s, 0.084, 0.127, 0.02, 0, 0, 0, post)
        const bend = slope(s + 14) - slope(s - 10)
        if (bend * dir < -0.32) {
          for (let j = 0; j < 3; j++) {
            const a = s + j * 5,
              X = center(a) + dir * 5.55,
              Y = ground(a, dir * 5.55)
            const sign = prop(a, X, Y, 1.93, 0.49)
            put(signBox, black, X, Y + 0.76, -a, 0.09, 1.65, 0.09, 0, 0, 0, sign)
            put(signBox, chevron, X, Y + 1.39, 0.12 - a, 1.06, 1.08, 0.04,
              0, -dir * 0.4, dir > 0 ? Math.PI : 0, sign, 1)
          }
        }
      }
    }
    if (start === lengths[stage]) {
      const x = center(start),
        y = height(start)
      for (const d of [-1, 1]) box(black, x + 5 * d, y + 2, -start, 0.25, 5, 0.25)
      for (let i = 0; i < 30; i++)
        for (let j = 0; j < 3; j++)
          box(
            (i + j) % 2 ? white : black,
            x + (i - 14.5) * 0.35,
            y + 4 + j * 0.35,
            -start,
            0.35,
            0.35,
            0.12,
          )
    }
    litter.section(start, surface, prop, put)
    group.add(fans.section(start, (tape, x, y, z, w, h, d, rx, ry) =>
      put(signBox, tape ? yellow : black, x, y, z, w, h, d, rx, ry)))
    batch(markers)
    group.add(markers)
    if (!city) {
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(blades, 3))
      g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
      g.computeVertexNormals()
      const grass = new T.Mesh(g, grassMat)
      grass.receiveShadow = true
      group.add(grass)
    }
    for (const [mat, bin] of bins) {
      const { g, arr } = bin
      const m = new T.InstancedMesh(g, mat, arr.length)
      bin.mesh = m
      arr.forEach((a, i) => m.setMatrixAt(i, a))
      m.castShadow = true
      if (mat === tuft) m.castShadow = false
      if (mat === leafMat) m.customDepthMaterial = leafDepth
      if (trees.includes(mat) || mat === bough || mat === shrub || mat === crown) m.customDepthMaterial = firDepth
      m.receiveShadow = !trees.includes(mat)
      group.add(m)
    }
    scene.add(group)
  }
  function remove(k) {
    const { group } = chunks.get(k)
    scene.remove(group)
    group.traverse((o) => {
      if (o.isInstancedMesh) o.dispose()
      else if (o.geometry) o.geometry.dispose()
    })
    chunks.delete(k)
  }
  return {
    theme: id,
    roadside: free ? null : roadsideProps,
    free,
    trial,
    desert,
    winter,
    setWeather(condition, dark, sunset, sunDirection) {
      night.value = Number(dark)
      if (winter) {
        for (const tree of [...trees, bough]) tree.emissiveIntensity = dark ? 0 : sunset ? 0.32 : 1
      }
      snowfall.value = winter ? 1 : condition.name === 'Snowstorm' ? 0.55 + 0.4 * (condition.depth ?? 1) : 0
      windScale.value = 0.58 + condition.wind * 0.063
      if (water) water.uniforms.chopScale.value = 0.82 + condition.wind * 0.037
      wetness.value = condition.wet || 0
      poolFill.value = standing ? standing.fill(wetness.value) : 0
      const cloud = cloudOf(condition), cover = new T.Color(condition.sky ?? 0xffffff)
      const by = (clear, dull) => clear + (dull - clear) * cloud
      const tinted = color => color.lerp(cover, condition.sky ? cloud : 0)
      skyPower.value = dark ? 0 : sunset ? 1.05 : by(1.85, 1.35)
      solar.value.copy(sunDirection)
      dusk.value = sunset ? by(1, 0.65) : 0
      haze.uniforms.density.value = dark ? 0 : by(daylightHaze, 0)
      tinted(backdrop.material.color.set(0xffffff))
      skyTint.value.set(dark ? 0x05070b : sunset ? 0xff9962 : 0xffffff)
      if (!dark && !sunset) tinted(skyTint.value)
      if (water) {
        water.uniforms.tint.value.copy(skyTint.value)
        water.uniforms.sun.value.copy(sunDirection)
      }
      scene.fog.near = by(daylightFog.near, 5)
      scene.fog.far = by(daylightFog.far, condition.fog ?? daylightFog.far)
      tinted(scene.fog.color.copy(daylightFog.color))
      if (sunset) scene.fog.color.lerp(new T.Color(0xed8758), 0.78)
      if (dark) scene.fog.color.set(0x000000)
    },
    center,
    height,
    elevation,
    jumps,
    shadowStrength,
    snowAt: (s) => winter ? 1 : max(snowfall.value, snowBand.value ? T.MathUtils.smoothstep(sin(s * 0.012 - 2), 0.69, 1) : 0),
    brakeGlow,
    surface: free ? fieldHeight : surface,
    contactShadow,
    slope,
    ground,
    chunks,
    fans,
    puddles: standing,
    update(s, x = 0) {
      time.value = performance.now() * 0.001
      fans?.update(s, x)
      standing?.fillUniform(pools.value, s)
      if (hills) {
        backdrop.position.set(x, 0, -s)
        skyline.position.set(x, 0, -s)
        hills.update(s, x)
        return
      }
      if (water) water.uniforms.time.value = time.value
      const start = Math.floor((s - 20) / 100) * 100
      for (const k of chunks.keys()) if (k < start || k > start + 300) remove(k)
      for (let k = start; k <= start + 300; k += 100) if (!chunks.has(k)) chunk(k)
    },
    dispose() {
      hills?.dispose()
      fans?.dispose()
      litter?.dispose()
      if (skyline) {
        scene.remove(skyline)
        skyline.geometry.dispose()
      }
      cliffs?.material.dispose()
      for (const k of chunks.keys()) remove(k)
      scene.remove(backdrop)
      water?.dispose()
      streets?.dispose()
      crown?.dispose()
      for (const m of [
        panorama,
        backdrop.material,
        road,
        field,
        stone,
        gravel,
        pebble,
        shrub,
        leafMat,
        ...trees,
        wood,
        white,
        black,
        yellow,
        chevron,
        grassMat,
        bough,
        fir,
        tuft,
        haze,
        leafDepth,
        firDepth,
        plane,
        palm,
        rockGeo,
        trunk,
        signBox,
      ])
        m.dispose()
    },
  }
}
