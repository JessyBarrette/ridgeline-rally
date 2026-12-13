import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'

// The environment supplies diffuse sky light and filtered specular highlights.
// The moving cube probe on the car adds the immediate surroundings.
export function lightProbe(scene) {
  new HDRLoader().load(import.meta.env.BASE_URL + 'kloppenheim_06_1k.hdr', (texture) => {
    texture.mapping = T.EquirectangularReflectionMapping
    scene.environment = texture
  })
}

const vertexShader = `
  varying vec2 st;
  void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`

const common = `
  varying vec2 st;
  uniform sampler2D frame, depths, detail, glow;
  uniform vec2 pixel, clipRange, sunUV;
  uniform float focal, sunlight, strength, exposure;
  uniform vec3 up;
  uniform float wet, quality;
  float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
  float distanceAt(vec2 uv){
    return clipRange.x / (1.-texture2D(depths,uv).x*(1.-clipRange.x/clipRange.y));
  }
  float skyAt(vec2 uv){
    return smoothstep(.99985,.99999,texture2D(depths,uv).x);
  }
  vec2 lens(vec2 p){return p*vec2(pixel.y/pixel.x,1.);}
  float noise(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.00584))));}
`

// Combine the bright pass with ambient occlusion at half resolution. Opposite
// samples cancel the slope of a flat surface; nearby creases retain shadow.
const detailPass = `
  float horizon(vec2 p,float z,float r) {
    float dz=z-distanceAt(p);
    return clamp(dz/max(.005,r),-1.,1.)*(1.-smoothstep(.15,1.55,abs(dz)));
  }
  void main(){
    float z=distanceAt(st);
    float shade=0.;
    if(z<68. && quality>0.){
      float a=noise(gl_FragCoord.xy)*3.14159;
      vec2 dir=vec2(cos(a),sin(a));
      int samples=quality>1.?16:8;
      for(int k=0;k<samples;k++){
        float f=(float(k)+.75)/float(samples);
        float r=.045+.93*f*f;
        vec2 stepUV=pixel*dir*max(1.5,r*focal/z);
        float h=horizon(st+stepUV,z,r)+horizon(st-stepUV,z,r);
        shade+=max(0.,h-.105);
        dir=mat2(.362,.932,-.932,.362)*dir;
      }
      shade=clamp(shade/float(samples),0.,.68)*(1.-smoothstep(28.,68.,z));
    }
    vec3 c=texture2D(frame,st).rgb;
    gl_FragColor=vec4(min(c,vec3(8.))*smoothstep(.46,1.7,max(c.r,max(c.g,c.b))),1.-shade);
  }`

// Scatter only along unoccluded stretches between the pixel and the sun.
const lightPass = `
  void main(){
    vec3 bloom=vec3(0.);
    float w=0.;
    for(int x=-2;x<=2;x++)for(int y=-2;y<=2;y++){
      vec2 d=vec2(float(x),float(y));
      float wt=exp(-dot(d,d)*.38);
      bloom+=texture2D(detail,st+pixel*d*4.).rgb*wt;
      w+=wt;
    }
    float shafts=0.;
    if(sunlight>.0){
      vec2 ray=(sunUV-st)*.024;
      vec2 p=st+ray*noise(gl_FragCoord.xy);
      for(int i=0;i<24;i++){
        shafts+=skyAt(p);
        p+=ray;
      }
      shafts*=sunlight/24.*exp(-length(lens(sunUV-st))*3.);
    }
    gl_FragColor=vec4(bloom/w,shafts);
  }`

const finishPass = `
  // Trace the reflected view ray through the current depth buffer. Fade
  // misses into the sky reflection already supplied by the road material.
  vec3 reflections(vec3 color) {
    float z=distanceAt(st);
    vec3 ray=vec3((st-.5)/(pixel*focal),-1.);
    vec3 p=ray*z;
    vec3 n=normalize(cross(dFdx(p),dFdy(p)));
    float level=dot(n,up);
    if(level<.8 || z>65. || dot(p,up)>-.75) return color;
    vec3 bounce=reflect(normalize(ray),normalize(mix(up,n,.37)));
    if(bounce.z>-.02) return color;
    float stride=.16+z*.015;
    float travel=stride*(1.+noise(gl_FragCoord.xy)*.5);
    vec2 hit=st;
    float visibility=0.;
    for(int i=0;i<23;i++){
      vec3 q=p+bounce*travel;
      vec2 uv=.5-q.xy/q.z*pixel*focal;
      if(any(greaterThan(abs(uv-.5),vec2(.5)))) break;
      float behind=-q.z-distanceAt(uv);
      if(behind>0. && behind<stride*1.65){
        float lo=travel-stride, hi=travel;
        for(int j=0;j<4;j++){
          float mid=(lo+hi)*.5;
          q=p+bounce*mid;
          hit=.5-q.xy/q.z*pixel*focal;
          if(-q.z>distanceAt(hit)) hi=mid;
          else lo=mid;
        }
        visibility=1.-smoothstep(.39,.5,max(abs(hit.x-.5),abs(hit.y-.5)));
        break;
      }
      stride*=1.16;
      travel+=stride;
    }
    vec3 sampleColor=texture2D(frame,hit).rgb;
    sampleColor+=texture2D(glow,hit).rgb*.36;
    float fresnel=pow(1.-abs(dot(up,normalize(ray))),2.);
    visibility*=1.-smoothstep(21.,48.,z);
    return mix(color,sampleColor,visibility*wet*fresnel*.67*smoothstep(.8,.98,level));
  }
  void main(){
    vec2 dir=st-vec2(.5,.55);
    float blur=smoothstep(.16,.51,length(dir*vec2(1.,.55)))*strength;
    vec3 color=texture2D(frame,st).rgb;
    if(wet>0. && quality>0.) color=reflections(color);
    if(blur>.0003){
      for(int i=1;i<8;i++) color+=texture2D(frame,st-dir*blur*(float(i)/7.)).rgb;
      color*=.125;
    }
    vec4 local=texture2D(detail,st);
    float ao=local.a*2.;
    vec4 scatter=texture2D(glow,st);
    vec3 halo=scatter.rgb;
    for(int i=0;i<4;i++){
      vec2 d=vec2(i<2?-1.:1.,i%2==0?-1.:1.);
      ao+=texture2D(detail,st+pixel*d*1.45).a;
      halo+=texture2D(glow,st+pixel*d*10.).rgb;
    }
    color*=mix(1.,ao/6.,.92);
    color+=.044*local.rgb+.07*scatter.rgb+.018*halo;
    vec3 solar=vec3(1.,.69,.34);
    if(sunlight>0.){
      float r=length(lens(st-sunUV));
      float disc=1.-smoothstep(.013,.018,r);
      float corona=.85*exp(-r*13.)+.16*exp(-r*3.5);
      color+=sunlight*skyAt(st)*(disc*vec3(12.,10.,7.)+corona*solar);
      color+=solar*scatter.a*.38;
    }
    // A soft highlight shoulder preserves cloud and paint detail above white.
    color=max(vec3(0.),color*exposure);
    float y=luma(color);
    color=mix(vec3(y),color,1.07-.22*smoothstep(.72,3.,y));
    color*=mix(vec3(.91,.98,1.08),vec3(1.04,1.01,.96),smoothstep(.03,.65,y));
    color=max(color,vec3(0.));
    vec3 mapped=color*(2.2*color+.12)/(color*(2.15*color+.78)+.13);
    color=mix(color/(1.+color),mapped,.78);
    color*=.9+.1*smoothstep(.05,.45,y);
    color*=1.-.14*smoothstep(.26,.77,length(st-.5));
    gl_FragColor=vec4(color,1.);
    #include <colorspace_fragment>
    gl_FragColor.rgb+=(noise(gl_FragCoord.xy)-.5)/210.;
  }`

export function cinema(renderer, cam) {
  const hdr = renderer.extensions.has('EXT_color_buffer_float')
  const type = hdr ? T.HalfFloatType : T.UnsignedByteType
  const frame = new T.WebGLRenderTarget(1, 1, {
    type, samples: 4, depthTexture: new T.DepthTexture(1, 1),
  })
  const detail = new T.WebGLRenderTarget(1, 1, { type, depthBuffer: false })
  const glow = new T.WebGLRenderTarget(1, 1, { type, depthBuffer: false })
  const uniforms = {
    frame: { value: frame.texture }, depths: { value: frame.depthTexture },
    detail: { value: detail.texture }, glow: { value: glow.texture },
    clipRange: { value: new T.Vector2(cam.near, cam.far) },
    pixel: { value: new T.Vector2() }, sunUV: { value: new T.Vector2() },
    up: { value: new T.Vector3() }, wet: { value: 0 },
    quality: { value: 1 },
    focal: { value: 1 }, sunlight: { value: 0 }, strength: { value: 0 }, exposure: { value: 1 },
  }
  const passes = [detailPass, lightPass, finishPass].map((fragment) =>
    new FullScreenQuad(new T.ShaderMaterial({
      uniforms, vertexShader, fragmentShader: common + fragment, depthTest: false, depthWrite: false,
    })),
  )
  const destinations = [detail, glow, null]
  return (scene, speed, sun, exposure, wet, quality) => {
    const { width, height } = renderer.domElement
    const samples = quality === 'Performance' ? 0 : 4
    if (samples !== frame.samples) {
      frame.dispose()
      frame.samples = samples
    }
    uniforms.quality.value = quality === 'Ultra' ? 2 : quality === 'Auto' ? 1 : 0
    frame.setSize(width, height)
    detail.setSize(Math.ceil(width / 2), Math.ceil(height / 2))
    glow.setSize(Math.ceil(width / 4), Math.ceil(height / 4))
    uniforms.pixel.value.set(1 / width, 1 / height)
    uniforms.focal.value = height * cam.projectionMatrix.elements[5] * 0.5
    uniforms.strength.value = 0.045 * T.MathUtils.smoothstep(speed, 16, 85)
    uniforms.exposure.value = exposure
    uniforms.up.value.set(0, 1, 0).transformDirection(cam.matrixWorldInverse)
    uniforms.wet.value = wet
    uniforms.sunlight.value = sun && sun.z < 1
      ? 1 - T.MathUtils.smoothstep(Math.max(Math.abs(sun.x), Math.abs(sun.y)), 1, 1.48) : 0
    if (sun) uniforms.sunUV.value.set(sun.x * 0.5 + 0.5, sun.y * 0.5 + 0.5)
    renderer.setRenderTarget(frame)
    renderer.render(scene, cam)
    for (let i = 0; i < passes.length; i++) {
      renderer.setRenderTarget(destinations[i])
      passes[i].render(renderer)
    }
  }
}
