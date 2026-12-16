import * as T from 'three';
import { rng } from './math.js';

export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const rgb = (c) => new T.Color(c).convertLinearToSRGB();
export function canvasTex(w, h, paint, repeat = false) {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  const ctx = el.getContext('2d');
  paint(ctx, w, h, el);
  const t = new T.CanvasTexture(el);
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
  return t;
}
function noiseTexture() {
  const s = 256,
    data = new Uint8Array(s * s * 4),
    r = rng(734);
  for (let i = 0; i < data.length; i++) data[i] = r(0, 256);
  const t = new T.DataTexture(data, s, s);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.minFilter = t.magFilter = T.LinearFilter;
  t.needsUpdate = true;
  return t;
}
const varying = `
varying vec3 vPos;
varying vec3 vNormalW;
varying vec2 vUv;
varying vec3 vTint;
`;
const basicVertex =
  varying +
  `
uniform vec3 tint;
void main(){
  mat4 mdl=modelMatrix;
  #ifdef USE_INSTANCING
    mdl=modelMatrix*instanceMatrix;
  #endif
  vec4 world=mdl*vec4(position,1.);
  vPos=world.xyz;
  mat3 m=mat3(mdl);
  vNormalW=normalize(m*(normal/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]))));
  vUv=uv;
  vTint=tint;
  #ifdef USE_COLOR
    vTint*=color;
  #endif
  gl_Position=projectionMatrix*viewMatrix*world;
}
`;
export const litCode = `
uniform vec4 lights[NUM_LIGHTS];
uniform vec3 lightColors[NUM_LIGHTS];
uniform int count;
uniform sampler2D randomTex;
uniform float mood;
uniform float lightLevel;
uniform vec3 focus;
uniform float frameTime;
uniform sampler2D castMap;
uniform mat4 castMatrix;
uniform vec3 castDir;
uniform float castStrength;
float contactShade(vec3 p,vec3 n) {
  if(castStrength==0.)return 1.;
  vec3 coord=(castMatrix*vec4(p+n*.005,1.)).xyz;
  float edge=max(abs(coord.x),abs(coord.y));
  if(edge>=.995||coord.z< -1.||coord.z>1.)return 1.;
  coord=coord*.5+.5;
  float z=coord.z-.00068;
  float dz=z-texture2D(castMap,coord.xy).r;
  float radius=.0019+.008*smoothstep(.003,.066,dz);
  float occluded=0.;
  vec2 dir=vec2(.175,.372);
  for(int i=0;i<9;i++){
    vec2 v=coord.xy+dir*(1.+.22*float(i))*radius;
    float s=texture2D(castMap,v).r;
    occluded+=smoothstep(.0001,.0014,z-s);
    dir=mat2(-.737,.676,-.676,-.737)*dir;
  }
  return 1.-(1.-smoothstep(.72,.99,edge))*(occluded/9.)*castStrength;
}
const vec3 cWarm=vec3(1.,.75,.46);
const vec3 cCool=vec3(.45,.64,1.);
float sat(float v){ return clamp(v,0.,1.); }
float square(float x){return x*x;}
float n2(vec2 xy){return texture2D(randomTex,(xy+.5)/256.).r;}
float n3(vec3 p){
  vec3 ip=floor(p),fp=fract(p);
  fp=fp*fp*(3.-2.*fp);
  vec2 uv=ip.xy+vec2(37.,17.)*ip.z+fp.xy;
  vec2 c=texture2D(randomTex,(uv+.5)/256.).rg;
  return mix(c.r,c.g,fp.z);
}
vec3 film(vec3 col){
  return min(col,vec3(.78))+max(vec3(0.),.22*(1.-exp(-max(vec3(0.),(col-.78)*4.55))));
}
vec3 lightSurface(vec3 col, vec3 n, vec3 p, float gloss, float ao, float fluff){
  vec3 v=normalize(cameraPosition-p);
  vec3 ilum=mix(vec3(.096,.069,.087),vec3(.127,.181,.368),n.y*.5+.5);
  // Moonlight and warm bounce on the underside.
  vec3 moon=normalize(vec3(.58,.78,-.55));
  ilum+=vec3(.027,.053,.149)*max(0.,dot(n,moon));
  // In night mode keep the cool edges while concentrating warm light under each lamp.
  float night=(1.-lightLevel)*(1.-mood);
  ilum*=mix(vec3(1.),vec3(.49,.44,.39),night);
  vec3 spec=vec3(0.);
  float rim=pow(1.-sat(dot(v,n)),3.);
  float aoUp=.74+.26*smoothstep(.0,.40,p.y);
  for(int i=0;i<NUM_LIGHTS;i++){
    if(i>=count) break;
    vec3 delta=lights[i].xyz-p;
    float dst2=dot(delta,delta);
    float f=1.-dst2*lights[i].w;
    if(f<=0.) continue;
    vec3 L=delta*inversesqrt(max(dst2,.00001));
    vec3 li=lightColors[i]*(f*f/(1.+dst2*.58));
    float cone=smoothstep(.69,.949,L.y);
    float pendant=smoothstep(1.87,2.04,lights[i].y);
    float falloff=mix(.54+.37*max(0.,L.y),.185+1.23*cone,pendant);
    li*=mix(1.,falloff,night);
    float ndl=dot(n,L);
    ilum+=li*(.074+.926*max(0.,ndl*.94+.06));
    float halfDot=max(0.,dot(n,normalize(L+v)));
    float hi=pow(halfDot,36.+gloss*62.);
    spec+=li*(hi*gloss*.85 + fluff*rim*(.06+.58*sat(.6-dot(v,L))));
  }
  float dst=length(cameraPosition-p);
  #ifdef ACTOR
    float key=sat(dot(n,normalize(vec3(-.55,.8,.38))));
    ilum+=vec3(.19,.18,.17)*(.65+key*.7);
    spec+=vec3(.11,.16,.23)*rim*fluff;
    if(mood>.01){
      vec3 dd=normalize(focus+vec3(1.6,1.5,-.9)-p);
      float side=max(0.,dot(n,dd));
      ilum+=mood*(vec3(.26,.28,.35)*side+vec3(.12,.09,.07));
      spec+=mood*rim*(cWarm*(.13+.48*sat(-n.x))+.28*cCool*(.35+side))*fluff;
    }
  #endif
  vec3 outc=col*sqrt(max(vec3(.004),ilum*aoUp))+spec;
  #ifdef ACTOR
    outc*=.963;
    outc+=night*rim*vec3(.08,.1,.14)*fluff;
  #else
    outc*=contactShade(p,n);
    outc*=1.-night*.064;
  #endif
  outc*=ao;
  float haze=1.-exp(-.00085*dst*dst);
  return mix(outc,vec3(.175,.191,.30),min(.36,haze));
}
`;
const basicFragment =
  varying +
  litCode +
  `
uniform sampler2D surfaceTex;
uniform sampler2D floorShadow;
uniform float gloss;
uniform float emission;
uniform float opacity;
uniform vec2 rep;
void main(){
  vec3 n=normalize(vNormalW);
  #ifdef DOUBLE_SIDED
    if(!gl_FrontFacing) n=-n;
  #endif
  vec3 col=vTint;
  float g=gloss;
  float ao=1.;
  float a=opacity;
  #ifdef MAP_TEX
    vec2 coord=vUv*rep;
    #ifdef FLOOR
      coord=vPos.xz*rep;
    #endif
    #ifdef PLASTER
      coord=vec2(abs(n.x)>.5?vPos.z:vPos.x,abs(n.y)>.5?vPos.z:vPos.y)*rep;
    #endif
    vec4 texel=texture2D(surfaceTex,coord);
    col*=texel.rgb;
    a*=texel.a;
    #ifdef FLOOR
      g*=.55+texel.r*.62;
      float nx=n2(vPos.xz*vec2(85.,12.))-.5;
      float nz=n2(vPos.zx*31.)-.5;
      n=normalize(n+vec3(nx*.085,0.,nz*.025));
    #endif
  #endif
  #ifdef GROUND
    ao=texture2D(floorShadow,vec2((vPos.x+4.9)/22.,1.-(vPos.z+10.7)/22.)).r;
  #endif
  #ifdef WALL
    ao=.74+.26*smoothstep(0.,.54,min(vPos.y,3.0-vPos.y));
  #endif
  #ifdef CLOTH
    col*=.88+.18*n2((vPos.xy+vPos.z*vec2(.32,1.))*620.);
    float edge=1.-abs(dot(n,normalize(cameraPosition-vPos)));
    col+=edge*edge*.068;
  #endif
  #ifdef BRUSHED
    float facing=1.-abs(dot(n,normalize(cameraPosition-vPos)));
    col*=.63+facing*facing+.32*sin(n.y*7.);
  #endif
  #ifdef FLAT
    vec3 pixel=col*emission;
  #else
    vec3 pixel=lightSurface(col,n,vPos,g,ao,0.)+col*emission;
  #endif
  #ifdef CUTOUT
    if(a<.4)discard;
  #endif
  gl_FragColor=vec4(film(pixel),a);
}`;
const fullscreen = `
varying vec2 tc;
void main(){ tc=uv;gl_Position=vec4(position.xy,0.,1.); }
`;
const depthShader = `
uniform sampler2D zMap;
uniform sampler2D sceneMap;
uniform vec2 invSize;
uniform float nearZ,farZ;
varying vec2 tc;
float depthAt(vec2 st){
  float d=texture2D(zMap,st).r;
  return (nearZ*farZ)/max(.0001,farZ-(farZ-nearZ)*d);
}
`;
const occlusion =
  depthShader +
  `
// Small-scale, depth-aware contact shadow and a downsampled glow pass.
void main(){
  float z=depthAt(tc);
  vec3 glow=vec3(0.);
  float occ=0.;
  float radius=min(45.,max(3.,.14/(z*invSize.y)));
  vec2 dir=vec2(.866,.5);
  for(int i=0;i<6;i++){
    float ring=(.28+.14*float(i));
    vec2 d=dir*invSize*radius*ring;
    float a=(z-depthAt(tc+d))/.16;
    float b=(z-depthAt(tc-d))/.16;
    float scale=ring*.78;
    vec2 slope=clamp(vec2(a,b)/scale,-1.,1.);
    occ+=max(0.,slope.x+slope.y-.046)*(1.-smoothstep(1.,3.,max(abs(a),abs(b))));
    vec3 c=texture2D(sceneMap,tc+dir*invSize*(2.+ring*6.)).rgb;
    glow+=max(c-.74,vec3(0.));
    dir=mat2(.373,.928,-.928,.373)*dir;
  }
  gl_FragColor=vec4(glow*.51,1.-min(.58,occ*.067));
}`;
const composite =
  depthShader +
  `
uniform sampler2D halfMap;
uniform vec3 fx;
uniform float lens;
uniform float sharpness;
uniform float quality;
float luma(vec3 c){return dot(c,vec3(.299,.587,.114));}
vec3 aa(vec2 uv){
  vec3 c=texture2D(sceneMap,uv).rgb;
  vec2 off=invSize*.65;
  vec3 a=texture2D(sceneMap,uv+off).rgb,b=texture2D(sceneMap,uv-off).rgb;
  vec3 d=texture2D(sceneMap,uv+off*vec2(1.,-1.)).rgb,e=texture2D(sceneMap,uv+off*vec2(-1.,1.)).rgb;
  float m=luma(c);
  float edge=max(abs(luma(a+b)*.5-m),abs(luma(d+e)*.5-m));
  return mix(c,.25*(a+b+d+e),.44*smoothstep(.05,.20,edge));
}
void main(){
  vec2 uv=tc;
  vec2 centered=uv-.5;
  float r=length(centered*vec2(.92,1.03));
  float z=depthAt(uv);
  float blur=abs(z-lens)/max(.1,z);
  float rad=smoothstep(.08,.89,blur)*sharpness;
  vec3 col;
  vec2 motion=(uv-vec2(.5,.51))*pow(r,3.)*fx.x*.1;
  if (rad>.4||length(motion)>.00055){
    vec3 acc=texture2D(sceneMap,uv).rgb;
    float weight=1.;
    vec2 p=vec2(.98,.22);
    for(int i=0;i<14;i++){
      float f=float(i+1)/14.;
      vec2 tap=uv+invSize*p*sqrt(f)*rad+motion*f;
      float dz=depthAt(tap);
      float w=(z>lens&&dz<lens*1.15)?.05:1.;
      acc+=texture2D(sceneMap,tap).rgb*w; weight+=w;
      p=mat2(-.737,.676,-.676,-.737)*p;
    }
    col=acc/weight;
  } else col=aa(uv);
  vec4 aux=texture2D(halfMap,uv);
  vec2 u=invSize*1.4;
  vec4 nearby=(texture2D(halfMap,uv+u)+texture2D(halfMap,uv-u)+texture2D(halfMap,uv+u*vec2(-1.,1.))+texture2D(halfMap,uv+u*vec2(-1.,1.)))*.25;
  vec3 bloom=nearby.rgb*.55+aux.rgb*.45;
  col*=mix(1.,mix(aux.a,nearby.a,.65),quality*.92);
  col+=bloom*.22;
  col=(col-.36)*1.065+.36;
  col=mix(vec3(luma(col)),col,1.09);
  col+=vec3(.007,.011,.032)*(1.-smoothstep(.0,.4,col.r));
  float shade=smoothstep(.26,.78,r);
  col*=1.-shade*.38;
  col+=vec3(.82,.11,.056)*pow(shade,1.6)*fx.y;
  col+=vec3(1.,.63,.15)*fx.z*.33;
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
  col+=(grain-.5)*.012;
  gl_FragColor=vec4(col,1.);
}`;
const MAX = 32;
const uni = (value) => ({ value });
export class Graphics {
  constructor(canvas) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      powerPreference: 'high-performance',
      alpha: false,
      antialias: false,
    });
    const r = this.renderer;
    r.autoClear = true;
    r.info.autoReset = false;
    this.scene = new T.Scene();
    this.scene.background = new T.Color(0x182546);
    this.camera = new T.PerspectiveCamera(56, 1, 0.025, 75);
    this.camera.rotation.order = 'YXZ';
    this.uniforms = {
      lights: uni(Array.from({ length: MAX }, () => new T.Vector4())),
      lightColors: uni(Array.from({ length: MAX }, () => V())),
      count: uni(0),
      randomTex: uni(noiseTexture()),
      mood: uni(0),
      focus: uni(V()),
      frameTime: uni(0),
      lightLevel: uni(1),
      castMap: uni(null),
      castMatrix: uni(new T.Matrix4()),
      castDir: uni(V(-0.65, 1, -0.78)),
      castStrength: uni(0.49),
    };
    this.sun = new T.OrthographicCamera(-3.46, 3.46, 3.46, -3.46, 0.5, 12.5);
    this.sun.layers.set(1);
    this.shadowFocus = V();
    this.occluders = new T.ShaderMaterial({
      vertexShader: `void main(){
        if (gl_InstanceID>0){gl_Position=vec4(2.,2.,2.,1.);return;}
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `void main(){gl_FragColor=vec4(1.);}`,
      colorWrite: false,
      side: T.DoubleSide,
    });
    this.castTarget = new T.WebGLRenderTarget(1024, 1024, {
      depthTexture: new T.DepthTexture(1024, 1024),
      depthBuffer: true,
    });
    this.uniforms.castMap.value = this.castTarget.depthTexture;
    this.glowTexture = canvasTex(256, 256, (c) => {
      const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
      [
        [0, 1],
        [0.07, 0.7],
        [0.2, 0.32],
        [0.41, 0.124],
        [0.74, 0.03],
        [1, 0],
      ].forEach(([t, a]) => g.addColorStop(t, 'rgba(255,255,255,' + a + ')'));
      c.fillStyle = g;
      c.fillRect(0, 0, 256, 256);
    });
    this.circle = canvasTex(128, 128, (c) => {
      const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      [
        [0, 0.95],
        [0.3, 0.78],
        [0.57, 0.44],
        [0.8, 0.12],
        [1, 0],
      ].forEach(([t, a]) => g.addColorStop(t, 'rgba(0,0,0,' + a + ')'));
      c.fillStyle = g;
      c.fillRect(0, 0, 128, 128);
    });
    this.shadowMat = new T.MeshBasicMaterial({
      map: this.circle,
      color: 0x000000,
      transparent: true,
      depthWrite: false,
      opacity: 0.62,
    });
    this.target = new T.WebGLRenderTarget(16, 16, {
      depthTexture: new T.DepthTexture(16, 16),
      depthBuffer: true,
    });
    this.target.depthTexture.type = T.UnsignedIntType;
    this.half = new T.WebGLRenderTarget(8, 8, { depthBuffer: false });
    const post = (this.post = {
      sceneMap: uni(this.target.texture),
      zMap: uni(this.target.depthTexture),
      halfMap: uni(this.half.texture),
      invSize: uni(new T.Vector2()),
      nearZ: uni(this.camera.near),
      farZ: uni(this.camera.far),
      fx: uni(V()),
      lens: uni(1),
      sharpness: uni(0),
      quality: uni(1),
    });
    const pass = (frag) =>
      new T.Mesh(
        new T.PlaneGeometry(2, 2),
        new T.ShaderMaterial({
          vertexShader: fullscreen,
          fragmentShader: frag,
          uniforms: post,
          depthTest: false,
          depthWrite: false,
        })
      );
    this.ao = pass(occlusion);
    this.final = pass(composite);
    this.ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.scale = 1;
    this.resize();
  }
  resize() {
    const w = innerWidth,
      h = innerHeight;
    const dpr = Math.min(1.75, devicePixelRatio || 1, Math.sqrt(2260000 / (w * h))) * this.scale;
    const width = Math.round(w * dpr),
      height = Math.round(h * dpr);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.target.setSize(width, height);
    this.half.setSize(Math.ceil(width * 0.5), Math.ceil(height * 0.5));
    this.post.invSize.value.set(1 / width, 1 / height);
  }
  light(x, y, z, color, power = 1, radius = 5) {
    const idx = this.uniforms.count.value++;
    if (idx >= MAX) throw Error('Too many lights');
    this.uniforms.lights.value[idx].set(x, y, z, 1 / (radius * radius));
    const c = rgb(color);
    this.uniforms.lightColors.value[idx].set(c.r, c.g, c.b).multiplyScalar(power);
    return idx;
  }
  material(o = {}) {
    const defines = { NUM_LIGHTS: MAX, ...o.defines };
    if (o.tex) defines.MAP_TEX = 1;
    if (o.type) for (const t of o.type.split(' ')) defines[t] = 1;
    const rep = o.rep ?? [1, 1];
    const opts = {
      uniforms: {
        ...this.uniforms,
        tint: uni(rgb(o.color ?? 0xffffff)),
        emission: uni(o.emission ?? 0),
        surfaceTex: uni(o.tex || null),
        rep: uni(new T.Vector2(...rep)),
        gloss: uni(o.gloss ?? 0.06),
        opacity: uni(o.opacity ?? 1),
        ...o.uniforms,
      },
      defines,
      vertexShader: o.vertex ?? basicVertex,
      fragmentShader: o.fragment ?? basicFragment,
      vertexColors: !!o.vertexColors,
      side: o.side ?? T.FrontSide,
      transparent: o.transparent ?? o.opacity < 1,
      depthWrite: o.depthWrite ?? true,
    };
    return new T.ShaderMaterial(opts);
  }
  glow(group, color, x, y, z, size, opacity = 0.42) {
    const m = new T.SpriteMaterial({
      map: this.glowTexture,
      color,
      opacity,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    });
    const sp = new T.Sprite(m);
    sp.position.set(x, y, z);
    sp.scale.set(size, size, 1);
    group.add(sp);
    return sp;
  }
  shadow(group, x, z, w, d, y = 0.01, opacity = 0.62) {
    let mat = this.shadowMat;
    if (opacity !== 0.62) {
      mat = mat.clone();
      mat.opacity = opacity;
    }
    const o = new T.Mesh(new T.PlaneGeometry(w, d), mat);
    o.rotation.x = -Math.PI / 2;
    o.position.set(x, y, z);
    group.add(o);
    return o;
  }
  render(time) {
    const r = this.renderer;
    this.uniforms.frameTime.value = time;
    r.info.reset();
    if (this.uniforms.castStrength.value > 0) {
      this.sun.position.copy(this.uniforms.castDir.value).normalize().multiplyScalar(6.5).add(this.shadowFocus);
      this.sun.lookAt(this.shadowFocus);
      this.sun.updateMatrixWorld();
      this.uniforms.castMatrix.value.multiplyMatrices(this.sun.projectionMatrix, this.sun.matrixWorldInverse);
      this.scene.overrideMaterial = this.occluders;
      r.setRenderTarget(this.castTarget);
      r.render(this.scene, this.sun);
      this.scene.overrideMaterial = null;
    }
    r.setRenderTarget(this.target);
    r.render(this.scene, this.camera);
    r.setRenderTarget(this.half);
    r.render(this.ao, this.ortho);
    r.setRenderTarget(null);
    r.render(this.final, this.ortho);
  }
  stats() {
    const { calls, triangles } = this.renderer.info.render;
    return {
      calls,
      triangles,
      lights: this.uniforms.count.value,
      resolution: [this.target.width, this.target.height],
    };
  }
}
