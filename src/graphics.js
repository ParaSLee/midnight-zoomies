import { ContactShadows } from './contactShadows.js';
import * as T from 'three';
import { bakeReflection, probeShader, probeUniforms } from './reflection.js';
import { muscle, complexion } from './expression.js';
import { pressVertex, quiltFragment } from './bedding.js';
import { atmosphere } from './atmosphere.js';
import { limitTextures, releaseTextures } from './rig.js';
import { FrameBudget } from './performance.js';
import { rng } from './math.js';

export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const rgb = (c) => new T.Color(c).convertLinearToSRGB();
let canvasLimit = 3072;
export function canvasTex(w, h, paint, repeat = false) {
  const el = document.createElement('canvas');
  const scale = Math.min(1, canvasLimit / Math.max(w, h));
  el.width = Math.max(1, Math.round(scale * w));
  el.height = Math.max(1, Math.round(scale * h));
  const ctx = el.getContext('2d');
  ctx.scale(el.width / w, el.height / h);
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
// Match interpolators to each variant. In particular planar projections
// have no UV input and unlit screens need no lighting data.
#if !defined(FLAT) || defined(PARCHMENT) || defined(OPAL)
  #define SURFACE_BASIS
  varying vec3 vPos;
  varying vec3 vNormalW;
#endif
#if defined(QUILT) || defined(PARCHMENT) || (defined(MAP_TEX) && !defined(FLOOR) && !defined(PLASTER) && !defined(TIMBER) && !defined(CLOTH))
  #define MESH_UV
  varying vec2 vUv;
#endif
#ifndef OPAL
  varying vec3 vTint;
#endif
#ifdef PERSON
 varying vec3 vRest;
#endif
`;
const basicVertex =
  varying +
  `
uniform vec3 tint;
#ifdef BEDDING
 uniform vec4 pressure[8];
#endif
#ifdef PERSON
 uniform vec4 features;
 uniform mat3 skull;
 attribute vec3 rest;
#endif
void main(){
  #ifdef PERSON
    vRest=rest;
  #endif
  mat4 mdl=modelMatrix;
  #ifdef USE_INSTANCING
    mdl=modelMatrix*instanceMatrix;
  #endif
  vec4 world=mdl*vec4(position,1.);
  #ifdef PERSON
    ${muscle}
  #endif
  #ifdef SURFACE_BASIS
  mat3 m=mat3(mdl);
  vNormalW=normalize(m*(normal/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]))));
  #ifdef BEDDING
  ${pressVertex}
  #endif
  vPos=world.xyz;
  #endif
  #ifdef MESH_UV
    vUv=uv;
  #endif
  #ifndef OPAL
  vTint=tint;
  #ifdef BEDDING
    vTint*=1.-min(.429,depth*13.6);
  #endif
  #ifdef USE_COLOR
    vTint*=color;
  #endif
  #endif
  gl_Position=projectionMatrix*viewMatrix*world;
}
`;
export const litCode = `
uniform vec4 lights[NUM_LIGHTS];
uniform vec3 lightColors[NUM_LIGHTS];
uniform int count;
uniform highp sampler3D irradiance;
uniform vec4 field;
uniform vec2 movingLights;
uniform float cellHeight;
uniform sampler2D randomTex;
uniform float mood;
uniform float lightLevel;
uniform vec3 focus;
uniform float frameTime;
uniform sampler2D castMap;
uniform mat4 castMatrix;
uniform vec3 castDir;
uniform float castStrength;
uniform vec3 sunDir,sunRGB,hazeRGB,ambient;
uniform vec4 atlas;
uniform mat4 sunMatrix;
uniform sampler2D sunDepth;
uniform float shadowTexel;
uniform int skyStyle;
float sunAt(vec3 p, vec3 n){
  vec3 uv=(sunMatrix*vec4(p+n*.031,1.)).xyz*.5+.5;
  float f=shadowTexel*1.47;
  float z=uv.z-.00023;
  float a=0.;
  a+=step(z,texture2D(sunDepth,uv.xy+f*vec2(.343,.771)).r);
  a+=step(z,texture2D(sunDepth,uv.xy+f*vec2(-.964,.328)).r);
  a+=step(z,texture2D(sunDepth,uv.xy+f*vec2(-.37,-.767)).r);
  a+=step(z,texture2D(sunDepth,uv.xy+f*vec2(.96,-.315)).r);
  return a*.25;
}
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
  // A continuous, gentle shoulder on highlights preserves painted plaster and white fur.
  return min(col,vec3(.56))+.413*(1.-exp(-max(vec3(0.),(col-.56)*2.33)));
}
vec3 lightSurface(vec3 col, vec3 n, vec3 p, float gloss, float ao, float fluff){
  vec3 v=normalize(cameraPosition-p);
  float dark=skyStyle==0?1.:0.;
  float night=(1.-lightLevel)*(1.-mood)*dark;
  vec3 floorFill=ambient*vec3(.473,.435,.43);
  vec3 ilum=mix(floorFill,ambient,n.y*.5+.5);
  ilum*=mix(.687+lightLevel*.39,.54,night);
  // Trilinear irradiance probes. Offset to the visible side of thin walls.
  vec3 samplePos=p+n*.083;
  vec3 uvw=vec3(samplePos.xz*field.zw+field.xy,clamp(samplePos.y/3.,cellHeight,1.-cellHeight)*.25);
  vec3 base=texture(irradiance,uvw).rgb*(255./132.);
  base*=base;
  vec3 Lx=(texture(irradiance,uvw+vec3(0.,0.,.25)).rgb*255.-128.)/59.;
  vec3 Ly=(texture(irradiance,uvw+vec3(0.,0.,.5)).rgb*255.-128.)/59.;
  vec3 Lz=(texture(irradiance,uvw+vec3(0.,0.,.75)).rgb*255.-128.)/59.;
  vec3 irradianceLobe=max(.082*base,base+n.x*Lx+n.y*Ly+n.z*Lz);
  ilum+=irradianceLobe*(.83+.17*dark);
  float daylight=sunAt(p,n);
  float lambert=max(dot(sunDir,n),0.);
  ilum+=sunRGB*((.033+.667*lambert)*daylight+.018*lambert);
  vec3 Lsun=normalize(v+sunDir);
  float highlight=pow(sat(dot(n,Lsun)),mix(31.,164.,gloss));
  float fresnel=pow(1.-sat(dot(v,n)),4.);
  vec3 spec=sunRGB*daylight*highlight*gloss*(.236+.472*fresnel);
  float rim=pow(1.-sat(dot(v,n)),3.);
  float aoUp=.66+.34*smoothstep(.0,.413,p.y);
  vec3 dominant=normalize(vec3(Lx.g,Ly.g,Lz.g)+vec3(.0001,.022,.001));
  float spot=pow(sat(dot(n,normalize(dominant+v))),19.+gloss*96.);
  spec+=base*gloss*spot*(.718+.59*fresnel);
  spec+=base*rim*fluff*(.063+.447*sat(.55-dot(v,dominant)));
  for(int k=0;k<2;k++){
    int i=int(movingLights[k]);
    vec3 delta=lights[i].xyz-p;
    float dst2=dot(delta,delta);
    float f=1.-dst2*lights[i].w;
    if(f<=0.) continue;
    vec3 L=delta*inversesqrt(max(dst2,.00001));
    vec3 li=lightColors[i]*(f*f/(1.+dst2*.58));
    ilum+=li*(.074+.926*max(0.,dot(n,L)*.94+.06));
    float hi=pow(sat(dot(n,normalize(L+v))),36.+gloss*62.);
    spec+=li*(hi*gloss*(.557+.81*fresnel) + fluff*rim*(.026+.39*sat(.6-dot(v,L))));
  }
  float dst=length(cameraPosition-p);
  #ifdef ACTOR
    float key=sat(dot(n,normalize(vec3(-.55,.8,.38))));
    ilum+=vec3(.134,.128,.12)*(.65+key*.72);
    spec+=vec3(.08,.123,.18)*rim*fluff;
    spec+=sunRGB*fluff*rim*daylight*.267;
    if(mood>.01){
      vec3 dd=normalize(focus+vec3(1.6,1.5,-.9)-p);
      float side=max(0.,dot(n,dd));
      ilum+=mood*(vec3(.26,.28,.35)*side+vec3(.12,.09,.07));
      spec+=mood*rim*(cWarm*(.13+.48*sat(-n.x))+.28*cCool*(.35+side))*fluff;
    }
  #endif
  vec3 outc=col*sqrt(max(vec3(.004),ilum*aoUp))+spec;
  #ifdef ACTOR
    if(mood>.0){
      vec3 normalLight=normalize(vec3(-.949,.433,.087));
      float key=pow(sat(dot(n,normalLight)*.729+.283),1.44);
      float side=pow(sat(dot(n,vec3(.688,.391,-.609))*.841+.113),2.);
      vec3 mainKey=vec3(1.313,.904,.553);
      vec3 bounceLight=vec3(.133,.368,.671);
      vec3 tint=mix(vec3(.176,.226,.356),vec3(.335,.308,.246),1.-dark);
      vec3 studio=col*(tint+mainKey*key+bounceLight*side*.491);
      float r=pow(1.-sat(dot(v,n)),1.9);
      vec3 edgeColour=mix(vec3(.72,.89,1.23),vec3(1.31,.837,.44),1.-dark);
      studio+=edgeColour*(.036+1.1*side)*(.351+r*2.91)*fluff;
      studio+=vec3(1.301,.646,.279)*r*key*fluff;
      studio+=spec*.167;
      outc=mix(outc,studio,.978*mood);
    }
    outc*=.957;
    outc+=night*rim*vec3(.08,.1,.14)*fluff;
  #else
    outc*=1.-mood*.417;
    outc*=contactShade(p,n);
    outc*=1.-night*.064;
  #endif
  outc*=ao;
  float haze=1.-exp(-.000618*dst*dst);
  return mix(outc,hazeRGB,min(.39,haze));
}
`;
const basicFragment =
  varying +
  litCode +
  probeShader +
  `
uniform sampler2D surfaceTex;
uniform sampler2D floorShadow;
#ifdef NORMAL_MAP
 uniform sampler2D relief;
#endif
#ifdef PERSON
  uniform vec4 features;
  uniform vec2 gaze;
  uniform float outfit;
#endif
uniform float gloss;
uniform float emission;
uniform float opacity;
uniform vec2 rep;
void main(){
  #ifdef SURFACE_BASIS
    vec3 n=normalize(vNormalW);
    #ifdef DOUBLE_SIDED
      if(!gl_FrontFacing) n=-n;
    #endif
  #endif
  #ifdef OPAL
    vec3 col=vec3(1.);
  #else
    vec3 col=vTint;
  #endif
  float g=gloss;
  float ao=1.;
  float a=opacity;
  #ifdef MAP_TEX
    vec2 coord;
    #ifdef MESH_UV
      coord=vUv*rep;
    #endif
    #ifdef FLOOR
      coord=vPos.zx*rep;
    #endif
    #ifdef PLASTER
      coord=vec2(abs(n.x)>.5?vPos.z:vPos.x,abs(n.y)>.5?vPos.z:vPos.y)*rep;
    #endif
    #if defined(TIMBER) || defined(CLOTH)
      vec3 major=abs(n);
      coord=(major.y>max(major.x,major.z)?vPos.xz:(major.x>major.z?vPos.zy:vPos.xy))*rep;
    #endif
    vec4 texel=texture2D(surfaceTex,coord);
    #ifdef TIMBER
      col*=mix(vec3(.825),texel.rgb*vec3(1.52,1.94,2.66),.837);
    #elif defined(CLOTH)
      col*=mix(vec3(.914),texel.rgb*vec3(2.341,2.358,2.39),.57);
    #else
      col*=texel.rgb;
    #endif
    a*=texel.a;
    #ifdef FLOOR
      float nx=n2(vPos.xz*vec2(121.,11.))-.5;
      float nz=n2(vPos.zx*43.)-.5;
      #ifdef NORMAL_MAP
        vec3 surface=texture2D(relief,coord).rgb;
        vec2 bump=(surface.rg-.502)*4.42;
        n=normalize(n+vec3(bump.y+.037*nx,0.,bump.x+.029*nz));
        g*=.993-.534*surface.b;
        #ifdef MAT
          col*=.942+.074*smoothstep(-.51,.74,sin(vPos.z*352.));
        #endif
      #else
        float seam=min(abs(fract(vPos.x*1.31)-.5),abs(fract(vPos.z*1.31)-.5));
        col*=.52+.48*smoothstep(.0,.004+fwidth(seam)*.5,seam);
        n=normalize(n+vec3(nx*.052,0.,nz*.025));
      #endif
    #endif
  #endif
  #ifdef PERSON
    vec3 p=vRest;
    float pants=(1.-smoothstep(.808,.936,p.y))*smoothstep(.01,.035,col.b-col.r);
    vec3 cotton=dot(col,vec3(.31,.46,.23))*vec3(1.07,1.113,1.182);
    col=mix(col,cotton,pants*.822);
    // The T-shirt shares an atlas with the actor. Isolate its neutral dye
    // and print in bind coordinates so the stripes follow the shoulder rig.
    if(outfit>.5){
      float cloth=smoothstep(.852,.939,p.y)*(1.-smoothstep(1.493,1.527,p.y));
      cloth*=1.-smoothstep(.035,.098,abs(col.r-col.b));
      float edge=clamp(fwidth(p.y),.001,.021);
      float y=p.y+.08*abs(p.x);
      vec3 dye;
      if(outfit<1.5){
        float band=abs(fract((y-1.05)/.078)-.5)*.078;
        float stripe=1.-smoothstep(.009-edge,.009+edge,band);
        dye=mix(vec3(2.28,2.17,1.89),vec3(.48,.78,1.07),stripe*smoothstep(.967,1.052,p.y));
      }else if(outfit<2.5){
        float cuff=1.-smoothstep(.012-edge,.012+edge,abs(p.y-1.262));
        dye=mix(vec3(2.26,1.22,.469),vec3(.38,.679,.571),cuff);
      }else{
        float border=abs(y-1.32-.39*abs(p.x));
        float piping=1.-smoothstep(.009-edge,.009+edge,abs(border-.022));
        dye=mix(vec3(.245,1.169,1.332),vec3(2.46,2.52,2.49),piping);
      }
      col=mix(col,dye*dot(col,vec3(.317,.482,.201)),cloth);
    }
    // Marled house socks with contrasting panels around the toe and heel.
    if(p.y<.133){
      float knit=.852+.161*n2((p.xz+p.y)*301.);
      knit*=.958+.043*cos(782.*p.z+194.*p.x)*(.5+.5*abs(n.y));
      float yarn=max(1.-smoothstep(-.066,-.034,p.z),smoothstep(.107,.136,p.z));
      vec3 sock=mix(vec3(.684,.655,.598),vec3(.369,.348,.338),yarn)*knit;
      col=mix(sock,col,smoothstep(.082,.121,p.y));
    }
    ${complexion}
  #endif
  #ifdef GROUND
    vec2 at=(vPos.xz+atlas.xy)*atlas.zw;
    ao=texture2D(floorShadow,vec2(at.x,1.-at.y)).r;
  #endif
  #ifdef WALL
    ao=.74+.26*smoothstep(0.,.54,min(vPos.y,3.0-vPos.y));
  #endif
  #ifdef RUG
    col*=.882+.149*n2(vPos.xz*566.);
    col+=vec3(.009,.008,.005);
  #endif
  #ifdef CLOTH
    col*=.954+.087*n2((vPos.xy+vPos.z*vec2(.32,1.))*620.);
    float edge=1.-abs(dot(n,normalize(cameraPosition-vPos)));
    col+=edge*edge*.068;
  #endif
  #ifdef QUILT
  ${quiltFragment}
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
  #ifdef PARCHMENT
    float edge=abs(vUv.y-.5)*2.;
    float silk=n2(vec2(vUv.x*341.,vUv.y*73.))-.5;
    float heat=(1.-smoothstep(.0,.961,edge))*(.61+.39*pow(abs(dot(n,normalize(cameraPosition-vPos))),2.));
    pixel*=vec3(.977,.843,.691)*(.843+.057*silk+.031*sin(vUv.x*503.));
    pixel+=vec3(.54,.502,.482)*heat;
    pixel*=1.-.118*smoothstep(.913,.999,edge);
  #endif
  #ifdef OPAL
    float centre=abs(dot(n,normalize(cameraPosition-vPos)));
    pixel=mix(vec3(.846,.562,.281),vec3(1.57,1.326,1.18),smoothstep(.03,.96,centre));
  #endif
  #if (defined(FLOOR) && !defined(MAT)) || defined(BRUSHED) || defined(TIMBER)
    vec3 view=normalize(cameraPosition-vPos);
    vec3 reflected=reflect(-view,n);
    float grazing=1.-sat(dot(view,n));
    #ifdef FLOOR
      reflected=normalize(mix(reflected,view*vec3(-1.,1.,-1.),.586));
      float polish=.104+.337*grazing*grazing;
      float mip=4.427-2.106*grazing;
    #elif defined(TIMBER)
      float polish=.063+.104*grazing*grazing;
      float mip=3.38;
    #else
      float polish=.221+.255*grazing;
      float mip=2.114;
    #endif
    vec3 gleam=localReflection(vPos,reflected,mip);
    pixel+=max(gleam-.115,vec3(0.))*gleam*polish;
  #endif
  #ifdef CUTOUT
    if(a<.4)discard;
    // The alpha channel holds post-process material tags, never transparency
    // on a depth-writing cutout.
    a=1.;
    pixel+=col*.128;
  #endif
  #if defined(FLOOR) && !defined(MAT)
    a=clamp(.58-g,.117,.568);
  #endif
  #ifdef PERSON
    pixel+=vec3(.95,.906,.801)*glint;
    a=.824;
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
  atmosphere +
  `
// Small-scale, depth-aware contact shadow and a downsampled glow pass.
void main(){
  float z=depthAt(tc);
  vec3 glow=vec3(0.);
  float occ=0.;
  float radius=min(45.,max(3.,.14/(z*invSize.y)));
  vec2 dir=vec2(.866,.5);
  int taps=quality>.89?6:quality>.64?5:3;
  for(int i=0;i<6;i++){
    if(i>=taps)break;
    float ring=.28+.84*float(i)/float(taps);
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
  float norm=6./float(taps);
  gl_FragColor=vec4(glow*(norm*.51)+airLight(z),1.-min(.58,occ*.067*norm));
}`;
const composite =
  depthShader +
  `
uniform sampler2D halfMap;
uniform vec3 fx;
uniform float lens;
uniform float sharpness,fade,shutter;
uniform mat4 reproject;
uniform float quality;
float luma(vec3 c){return dot(c,vec3(.299,.587,.114));}
// Use the local luma gradient to find the tangent, then filter along the
// contour. A bounded luma interval prevents blurring through thin details.
vec3 aa(vec2 uv,vec3 c){
  vec2 d=invSize*.827;
  vec3 nw=texture2D(sceneMap,uv+vec2(-d.x,d.y)).rgb;
  vec3 ne=texture2D(sceneMap,uv+d).rgb;
  vec3 se=texture2D(sceneMap,uv+vec2(d.x,-d.y)).rgb;
  vec3 sw=texture2D(sceneMap,uv-d).rgb;
  vec4 q=vec4(luma(nw),luma(ne),luma(se),luma(sw));
  float m=luma(c),lo=min(min(q.x,q.y),min(q.z,q.w)),hi=max(max(q.x,q.y),max(q.z,q.w));
  float delta=max(hi,m)-min(lo,m);
  if(delta<max(.035,hi*.104))return c;
  vec2 tangent=vec2(q.x+q.y-q.z-q.w,q.x+q.w-q.y-q.z);
  float div=min(abs(tangent.x),abs(tangent.y))+.051+.054*(hi+lo);
  vec2 edge=invSize*clamp(tangent/div,vec2(-4.6),vec2(4.6));
  vec3 along=(texture2D(sceneMap,uv+edge*.163).rgb+texture2D(sceneMap,uv-edge*.163).rgb)*.5;
  vec3 wide=along*.5+.25*(texture2D(sceneMap,uv+edge*.485).rgb+texture2D(sceneMap,uv-edge*.485).rgb);
  float y=luma(wide);
  vec3 filtered=y<lo||y>hi?along:wide;
  vec3 avg=(nw+ne+se+sw)*.25;
  float point=smoothstep(.149,.91,abs(m-luma(avg))/delta);
  return mix(c,mix(filtered,avg,point*.49),.856*smoothstep(.04,.158,delta));
}
// Map the current depth sample to the previous film gate. Scale displacement
// by shutter time instead of frame count so 30 and 120 Hz agree in motion.
vec2 trail(vec2 uv,float depth,float a){
  if(shutter<=.0)return vec2(0.);
  vec4 prev=reproject*vec4(vec3(uv,depth)*2.-1.,1.);
  if(prev.w<.01)return vec2(0.);
  vec2 delta=prev.xy*(.5/prev.w)+.5-uv;
  float actor=smoothstep(.72,.806,a)*(1.-smoothstep(.912,.979,a));
  float edge=smoothstep(.075,.443,length((uv-vec2(.5,.425))*vec2(1.24,.863)));
  vec2 pixels=shutter*delta/invSize;
  float cap=quality>.94?11.6:6.8;
  float atten=cap*inversesqrt(cap*cap+dot(pixels,pixels));
  return invSize*pixels*(.11+.89*edge)*atten*(1.-actor*.93);
}
void main(){
  vec2 uv=tc;
  vec2 centered=uv-.5;
  float r=length(centered*vec2(.92,1.03));
  float raw=texture2D(zMap,uv).r;
  float z=(nearZ*farZ)/max(.0001,farZ-(farZ-nearZ)*raw);
  float blur=abs(z-lens)/max(.1,z);
  float rad=smoothstep(.08,.89,blur)*sharpness;
  vec4 center=texture2D(sceneMap,uv);
  vec2 motion=trail(uv,raw,center.a);
  float lengthPx=length(motion/invSize);
  vec3 col;
  if(rad>.44||lengthPx>.879){
    vec3 acc=center.rgb;
    float weight=1.;
    vec2 p=vec2(.98,.22);
    int taps=rad>1.52?(quality>.89?14:quality>.61?9:5):(quality>.89?7:4);
    for(int i=0;i<14;i++){
      if(i>=taps)break;
      float f=float(i+1)/float(taps);
      vec2 tap=uv+invSize*p*sqrt(f)*rad+motion*(f-.397);
      float dz=depthAt(tap);
      float w=(z>lens&&dz<min(lens*1.134,z*.847))?.057:1.;
      if(lengthPx>.72)w*=1.-.879*smoothstep(.187,.584,abs(dz-z)/z);
      acc+=texture2D(sceneMap,tap).rgb*w; weight+=w;
      p=mat2(-.737,.676,-.676,-.737)*p;
    }
    col=acc/weight;
  }else col=quality<.61?center.rgb:aa(uv,center.rgb);
  vec4 aux=texture2D(halfMap,uv);
  vec2 u=invSize*1.4;
  vec4 nearby=(texture2D(halfMap,uv+u)+texture2D(halfMap,uv-u)+texture2D(halfMap,uv+u*vec2(-1.,1.))+texture2D(halfMap,uv+u*vec2(-1.,1.)))*.25;
  vec3 bloom=nearby.rgb*.55+aux.rgb*.45;
  col*=mix(1.,mix(aux.a,nearby.a,.65),quality*.92);
  col+=bloom*.134*(1.-.81*smoothstep(.52,.96,col));
  col=(col-.36)*1.065+.36;
  col=mix(vec3(luma(col)),col,1.038);
  col+=vec3(.007,.011,.032)*(1.-smoothstep(.0,.4,col.r));
  float shade=smoothstep(.26,.78,r);
  col*=1.-shade*.38;
  col+=vec3(.82,.11,.056)*pow(shade,1.6)*fx.y;
  col+=vec3(1.,.63,.15)*fx.z*.33;
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
  col+=(grain-.5)*.012;
  gl_FragColor=vec4(mix(col,vec3(.013,.019,.041),fade),1.);
}`;
const MAX = 32;
const uni = (value) => ({ value });
export class Graphics {
  constructor(canvas, preset) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      powerPreference: 'high-performance',
      alpha: false,
      antialias: false,
    });
    const r = this.renderer;
    // Three normally logs a rejected shader and leaves an empty surface.
    // Let startup select the other renderer before exposing a blank menu.
    r.debug.onShaderError = (gl, program, vs, fs) => {
      const reason = [gl.getProgramInfoLog(program), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)]
        .filter(Boolean)
        .join('\n');
      throw new Error('WebGL program unavailable. ' + (reason || 'Link failed'));
    };
    r.autoClear = true;
    r.info.autoReset = false;
    this.scene = new T.Scene();
    this.scene.background = new T.Color(0x182546);
    this.camera = new T.PerspectiveCamera(56, 1, 0.025, 75);
    this.camera.rotation.order = 'YXZ';
    this.uniforms = {
      ...probeUniforms(),
      lights: uni(Array.from({ length: MAX }, () => new T.Vector4())),
      lightColors: uni(Array.from({ length: MAX }, () => V())),
      count: uni(0),
      irradiance: uni(null),
      field: uni(new T.Vector4()),
      cellHeight: uni(0.05),
      movingLights: uni(new T.Vector2()),
      atlas: uni(new T.Vector4()),
      skyTex: uni(null),
      skyTurn: uni(0),
      skyStyle: uni(0),
      ambient: uni(V()),
      sunDir: uni(V()),
      sunRGB: uni(V()),
      hazeRGB: uni(V()),
      sunMatrix: uni(new T.Matrix4()),
      sunDepth: uni(null),
      shadowTexel: uni(0),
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
    this.staticDepth = new T.ShaderMaterial({
      vertexShader: `varying float height; void main(){
        vec4 wp=modelMatrix*vec4(position,1.);
        height=wp.y;
        gl_Position=projectionMatrix*viewMatrix*wp;
      }`,
      fragmentShader: `varying float height; void main(){
        if(height<.017)discard;
        gl_FragColor=vec4(1.);
      }`,
      colorWrite: false,
      side: T.DoubleSide,
    });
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
    this.contactShadows = new ContactShadows(this.scene, this.circle);
    this.scene.onBeforeRender = (_r, _scene, cam) => {
      if (cam.layers.mask === 1) this.contactShadows.update();
    };
    this.target = new T.WebGLRenderTarget(16, 16, {
      depthTexture: new T.DepthTexture(16, 16),
      depthBuffer: true,
    });
    this.target.depthTexture.type = T.UnsignedIntType;
    this.half = new T.WebGLRenderTarget(8, 8, { depthBuffer: false });
    this.lastEye = V();
    this.lastDirection = new T.Quaternion();
    this.previousTime = -1;
    const post = (this.post = {
      reproject: uni(new T.Matrix4()),
      shutter: uni(0),
      sceneMap: uni(this.target.texture),
      fade: uni(0),
      rayMatrix: uni(new T.Matrix4()),
      projectWorld: uni(new T.Matrix4()),
      eye: uni(this.camera.position),
      skyStyle: this.uniforms.skyStyle,
      sunRGB: this.uniforms.sunRGB,
      sunDir: this.uniforms.sunDir,
      sunDepth: this.uniforms.sunDepth,
      sunMatrix: this.uniforms.sunMatrix,
      mood: this.uniforms.mood,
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
    this.compact = matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 0;
    const limited =
      (navigator.deviceMemory || 8) < 4 ||
      (navigator.hardwareConcurrency || 8) < 4 ||
      r.capabilities.maxTextureSize < 4096;
    // Budget the first upload too. A low-quality retry must not allocate
    // the high-resolution maps before the first measured animation frame.
    this.lightweight = limited || preset === 0;
    canvasLimit = Math.min(
      r.capabilities.maxTextureSize,
      this.lightweight ? 816 : this.compact ? 1136 : 3072
    );
    limitTextures(
      Math.min(r.capabilities.maxTextureSize, this.lightweight ? 832 : this.compact ? 1264 : 3072)
    );
    this.budget = new FrameBudget(preset ?? (this.compact ? 1 : 2), limited);
    this.resize();
  }
  get tier() {
    return this.budget.tier;
  }
  get scale() {
    return this.budget.scale;
  }
  resize() {
    const w = Math.max(1, innerWidth),
      h = Math.max(1, innerHeight);
    const [width, height] = this.budget.size(w, h, devicePixelRatio, this.compact);
    const atlas = this.tier === 0 ? 256 : this.tier === 1 ? 640 : 1024;
    this.castTarget.setSize(atlas, atlas);
    this.uniforms.castMap.value = this.tier === 0 ? null : this.castTarget.depthTexture;
    this.post.quality.value = [0.488, 0.78, 1][this.tier];
    this.renderer.setSize(width, height, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.target.setSize(width, height);
    this.half.setSize(Math.ceil(width * 0.5), Math.ceil(height * 0.5));
    this.post.invSize.value.set(1 / width, 1 / height);
    this.previousTime = -1;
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
    if (o.type) for (const t of o.type.trim().split(/\s+/)) defines[t] = 1;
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
    return this.contactShadows.add(group, x, z, w, d, y, opacity);
  }
  bake(root, bounds) {
    this.visibility.all();
    const r = this.renderer;
    const u = this.uniforms;
    const size = this.lightweight ? 832 : this.compact ? 1280 : 2304;
    this.baked ??= new T.WebGLRenderTarget(size, size, {
      depthTexture: new T.DepthTexture(size, size, T.UnsignedIntType),
      depthBuffer: true,
    });
    const center = V((bounds.xmin + bounds.xmax) * 0.5, 1.25, (bounds.zmin + bounds.zmax) * 0.5);
    const extent = Math.hypot(bounds.xmax - bounds.xmin, bounds.zmax - bounds.zmin) * 0.51;
    const cam = new T.OrthographicCamera(-extent, extent, extent * 0.611, -extent * 0.611, 0.1, extent * 3);
    cam.position.copy(center).addScaledVector(u.sunDir.value, extent * 1.42);
    cam.lookAt(center);
    cam.updateMatrixWorld();
    cam.layers.set(2);
    u.sunMatrix.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    u.shadowTexel.value = 1 / size;
    u.sunDepth.value = this.baked.depthTexture;
    root.traverse((o) => {
      const m = o.material;
      if (o.isMesh && !m.transparent) o.layers.enable(3);
      if (o.isMesh && !m.transparent && !m.defines?.EXTERIOR && !m.defines?.FLAT && !m.defines?.FOLIAGE)
        o.layers.enable(2);
    });
    this.scene.overrideMaterial = this.staticDepth;
    r.setRenderTarget(this.baked);
    r.render(this.scene, cam);
    r.setRenderTarget(null);
    this.scene.overrideMaterial = null;
  }
  warm() {
    this.contactShadows.collect();
    const r = this.renderer;
    // Use the actual offscreen target so the cached colour-space variant
    // matches the race. Include the owner and props that start out of view.
    r.setRenderTarget(this.target);
    const textures = new Set();
    try {
      const materials = r.compile(this.scene, this.camera);
      for (const m of materials) {
        if (m.map) textures.add(m.map);
        for (const u of Object.values(m.uniforms || {})) {
          const t = u.value;
          if (t?.isTexture && !t.isDepthTexture && !t.isRenderTargetTexture) textures.add(t);
        }
      }
      releaseTextures(textures);
      for (const t of textures) r.initTexture(t);
      bakeReflection(this, this.map);
    } finally {
      r.setRenderTarget(null);
    }
  }
  checkDevice() {
    // Synchronizing with the driver in the animation loop is expensive.
    // Only check after the first full frame, map changes and recovery.
    const gl = this.renderer.getContext();
    const error = gl.getError();
    if (gl.isContextLost() || !gl.drawingBufferWidth || !gl.drawingBufferHeight || error !== gl.NO_ERROR)
      throw new Error('WebGL frame unavailable (' + error + ')');
  }
  loseDevice() {
    // Drop the obsolete GL handles while their context is still marked as
    // lost. Keep CPU geometry, decoded images and the simulation intact.
    const geometries = new Set(),
      materials = new Set([this.occluders, this.staticDepth]);
    const textures = new Set([this.glowTexture, this.circle]);
    for (const root of [this.scene, this.ao, this.final])
      root.traverse((o) => {
        if (o.material) materials.add(o.material);
        if (o.geometry) geometries.add(o.geometry);
      });
    this.contactShadows.mesh?.dispose();
    for (const m of materials) {
      if (m.map) textures.add(m.map);
      for (const u of Object.values(m.uniforms || {})) {
        const t = u.value;
        if (t?.isTexture && !t.isDepthTexture && !t.isRenderTargetTexture) textures.add(t);
      }
      m.dispose();
    }
    for (const geometry of geometries) geometry.dispose();
    for (const t of textures) t.dispose();
    for (const target of [this.target, this.half, this.castTarget, this.baked, this.reflection])
      target?.dispose();
    this.renderer.renderLists.dispose();
  }
  render(time) {
    const r = this.renderer;
    this.uniforms.frameTime.value = time;
    r.info.reset();
    if (this.uniforms.castStrength.value > 0) {
      this.sun.position
        .copy(this.uniforms.castDir.value)
        .normalize()
        .multiplyScalar(6.5)
        .add(this.shadowFocus);
      this.sun.lookAt(this.shadowFocus);
      this.sun.updateMatrixWorld();
      this.uniforms.castMatrix.value.multiplyMatrices(this.sun.projectionMatrix, this.sun.matrixWorldInverse);
      this.scene.overrideMaterial = this.occluders;
      r.setRenderTarget(this.castTarget);
      r.render(this.scene, this.sun);
      this.scene.overrideMaterial = null;
    }
    this.visibility.update(this.camera);
    r.setRenderTarget(this.target);
    r.render(this.scene, this.camera);
    const cam = this.camera,
      post = this.post;
    post.rayMatrix.value.copy(cam.matrixWorld).setPosition(0, 0, 0).multiply(cam.projectionMatrixInverse);
    const elapsed = time - this.previousTime;
    const smooth =
      elapsed > 0.002 &&
      elapsed < 0.087 &&
      cam.position.distanceToSquared(this.lastEye) < 0.283 &&
      Math.abs(this.lastDirection.dot(cam.quaternion)) > 0.994;
    post.shutter.value = 0;
    if (this.tier > 0 && post.fx.value.x > 0.01 && smooth) {
      post.reproject.value
        .multiplyMatrices(post.projectWorld.value, cam.matrixWorld)
        .multiply(cam.projectionMatrixInverse);
      post.shutter.value = post.fx.value.x * Math.min(1.24, 0.00852 / elapsed);
    }
    this.previousTime = time;
    this.lastEye.copy(cam.position);
    this.lastDirection.copy(cam.quaternion);
    post.projectWorld.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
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
