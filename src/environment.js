import * as T from 'three';
import { probeShader } from './reflection.js';
import { texture } from './rig.js';
import { mapId, bounds } from './level.js';
import oak from './assets/oak.webp';
import oakNormal from './assets/oakNormal.webp';
import parquet from './assets/parquet.webp';
import parquetNormal from './assets/parquetNormal.webp';
import tatami from './assets/tatami.webp';
import tatamiNormal from './assets/tatamiNormal.webp';
import stone from './assets/stone.webp';
import bund from './assets/bund.webp';
import garden from './assets/garden.webp';
import backyard from './assets/backyard.webp';
import campus from './assets/campus.webp';

const profiles = [
  {
    sky: bund,
    angle: 0.634,
    direction: [0.159, 0.176, -1],
    sun: [0.734, 1.221, 3.381],
    haze: [0.143, 0.203, 0.357],
    ambient: [0.087, 0.129, 0.278],
  },
  {
    sky: garden,
    angle: 0.462,
    direction: [0.517, 0.31, -1],
    sun: [4.117, 2.319, 0.857],
    haze: [0.655, 0.568, 0.465],
    ambient: [0.416, 0.409, 0.378],
  },
  {
    sky: backyard,
    angle: 0.717,
    direction: [-0.827, 0.527, 1],
    sun: [3.54, 2.913, 2.154],
    haze: [0.448, 0.507, 0.598],
    ambient: [0.43, 0.464, 0.533],
  },
  {
    sky: campus,
    angle: 0.328,
    direction: [-0.916, 0.293, 0.685],
    sun: [4.417, 2.222, 0.851],
    haze: [0.623, 0.558, 0.531],
    ambient: [0.335, 0.384, 0.471],
  },
];
const surfaces = {
  oak: { src: oak, normal: oakNormal, gloss: 0.416, size: 4.24, color: 0xffe6cf },
  parquet: { src: parquet, normal: parquetNormal, gloss: 0.475, size: 3.11, color: 0xffefdc },
  tatami: { src: tatami, normal: tatamiNormal, gloss: 0.036, size: 1.12, color: 0xfff0c5 },
  stone: { src: stone, normal: null, gloss: 0.361, size: 3.4, color: 0xdce0e8 },
};
export function setEnvironment(g) {
  const u = g.uniforms,
    p = profiles[mapId];
  u.skyTex.value = texture(p.sky, true);
  u.skyTurn.value = p.angle;
  u.skyStyle.value = mapId;
  u.ambient.value.set(...p.ambient);
  u.sunRGB.value.set(...p.sun);
  u.hazeRGB.value.set(...p.haze);
  u.sunDir.value.set(...p.direction).normalize();
  u.atlas.value.set(
    -bounds.xmin + 0.28,
    -bounds.zmin + 0.28,
    1 / (bounds.xmax - bounds.xmin + 0.56),
    1 / (bounds.zmax - bounds.zmin + 0.56)
  );
}
export function floorMaterial(d, kind = ['oak', 'oak', 'parquet', 'stone'][mapId], tint, gloss) {
  d.floors ??= {};
  const k = kind + '-' + tint + '-' + gloss;
  if (d.floors[k]) return d.floors[k];
  const s = surfaces[kind];
  return (d.floors[k] = d.g.material({
    tex: texture(s.src, true),
    color: tint ?? s.color,
    type: 'FLOOR GROUND ' + (s.normal ? 'NORMAL_MAP' : 'POLISHED') + (kind === 'tatami' ? ' MAT' : ''),
    gloss: gloss ?? s.gloss,
    rep: [1 / s.size, 1 / s.size],
    uniforms: { floorShadow: d.shading, relief: { value: s.normal ? texture(s.normal, true) : null } },
  }));
}

const skyVertex = `
varying vec3 wp;
varying vec2 pane;
varying vec3 N;
void main(){
  wp=(modelMatrix*vec4(position,1.)).xyz;
  pane=uv;
  N=normalize(mat3(modelMatrix)*normal);
  gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`;
const skyFragment =
  probeShader +
  `
varying vec3 wp;
varying vec2 pane;
varying vec3 N;
uniform float frameTime,skyTurn,mood;
uniform int skyStyle;
uniform sampler2D skyTex,randomTex;
// Defocused lights below the windows at night. Use a world-space grid so
// parallax follows the street while the camera tracks the subject.
vec3 points(vec2 uv,float s,float limit){
  vec2 p=uv*vec2(128.,64.)*s;
  vec2 cell=floor(p);
  vec3 dice=texture2D(randomTex,(cell+.5)/256.).rgb;
  vec2 r=fract(p)-.5+.563*(dice.xy-.5);
  float rad=length(r)/(.1+.127*dice.z);
  vec3 tone=mix(vec3(.073,.394,.811),vec3(1.,.598,.212),smoothstep(.46,.661,dice.y));
  tone=mix(tone,vec3(1.,.208,.143),smoothstep(.819,.93,dice.x));
  float light=1.-smoothstep(.74,1.156,rad);
  light+=.152*exp(-rad*1.243);
  return tone*light*step(limit,dice.z)*(.869+.131*sin(frameTime*.93+cell.x));
}
float rain(vec2 p,float speed){
  p.y+=frameTime*speed;
  vec2 cell=floor(p);
  vec3 key=texture2D(randomTex,(cell+.5)/256.).rgb;
  vec2 uv=fract(p)-.5;
  uv-=.47*(key.xy-.5);
  uv.x+=.072*sin(uv.y*6.27+key.y*6.283);
  return (1.-smoothstep(.016,.063,length(uv*vec2(1.,.123))))*step(.69,key.z);
}
// Raindrops are laid out in metres on the glass, not on the camera.
// RG bends the skyline, B is a narrow highlight and A is the wet trail.
vec4 beads(vec2 glass,vec2 density,float pace){
  vec2 p=glass*density;
  p.x+=.044*sin(glass.y*41.);
  float col=texture2D(randomTex,vec2((floor(p.x)+.5)/256.,.379)).b;
  p.y+=col*4.74+pace*frameTime*(.22+col*col*1.47);
  vec3 key=texture2D(randomTex,(floor(p)+.5)/256.).rgb;
  vec2 q=fract(p)-.5;
  q-=vec2(.587,.391)*(key.xy-.5);
  q.x+=.014*sin(14.*q.y+col*21.);
  float radius=.03+.125*key.z*key.z;
  vec2 n=q/radius*vec2(1.+max(.0,q.y)*2.,density.x/density.y*.784);
  float d=length(n);
  float bead=(1.-smoothstep(.55,1.,d))*smoothstep(.46,.78,key.x);
  float line=(1.-smoothstep(.003,.019,abs(q.x)))*smoothstep(.01,.124,q.y)*
    (1.-smoothstep(.12,.332,q.y))*step(.63,key.x)*step(.1,pace);
  vec2 k=normalize(n+vec2(.01,.0));
  float glint=smoothstep(.65,.997,dot(k,vec2(.447,.894)))*smoothstep(.171,.748,d);
  glint+=.357*smoothstep(.63,.994,dot(k,vec2(-.41,-.912)));
  return vec4(n*bead,bead*glint,.714*bead+line);
}
void main(){
  vec3 dir=normalize(wp-cameraPosition);
  vec2 pos=vec2(atan(dir.x,-dir.z)*.1591549,asin(clamp(dir.y,-1.,1.))*.3183099);
  vec2 screen=vec2(wp.x+wp.z,wp.y);
  vec2 uv=vec2(pos.x+skyTurn,.5-pos.y);
  vec3 tint;
  vec4 water=vec4(0.);
  if(skyStyle==0){
    float streak=rain(screen*vec2(52.,4.),2.46)+.52*rain(screen*vec2(23.,2.),1.74);
    vec2 grit=texture2D(randomTex,screen*.324).rg-.5;
    float parallax=dir.x*.033+dir.z*.054;
    uv.x=.631+(pane.x-.5)*.221+parallax;
    uv.y=.509-pane.y*.148-dir.y*.016;
    uv.y=min(.501,uv.y);
    float near=1.-smoothstep(2.67,8.65,distance(wp,cameraPosition));
    if(near>.01&&mood<.57){
      water=beads(screen,vec2(16.,7.31),.883);
      water+=beads(screen,vec2(41.,39.),.0)*.734;
      water*=near;
    }
    vec2 bend=grit*.00051+streak*.00174+water.xy*vec2(.038,.072);
    vec3 city=textureGrad(skyTex,uv+bend,dFdx(uv),dFdy(uv)).rgb;
    tint=city*city*vec3(.617,.884,.996)+vec3(.013,.031,.087);
    tint+=pow(max(city-vec3(.652),vec3(0.)),vec3(1.71))*.959;
    tint+=vec3(.091,.109,.151)*streak;
    tint+=vec3(.477,.616,.742)*water.b+.071*water.a;
    tint+=.084*points(uv,.92,.69);
    tint+=vec3(.011,.018,.033);
    vec3 night=pow(city,vec3(2.454))*vec3(.34,.728,.954)+vec3(.019,.041,.092);
    night+=pow(max(city-vec3(.567),vec3(0.)),vec3(2.37))*1.791;
    night+=.513*points(uv,1.179,.732)+.539*points(uv,.617,.813);
    night+=vec3(.091,.12,.189)*streak;
    tint=mix(tint*.861,night,mood);
  }else{
    uv.y=.572-pane.y*.176-dir.y*.051;
    uv.x+=.129*(pane.x-.5);
    vec3 c=texture2D(skyTex,uv).rgb;
    vec3 wb=skyStyle==2?vec3(1.2,1.142,1.05):vec3(1.38,1.09,.847);
    tint=pow(c,vec3(.918))*wb+.077;
    tint+=vec3(.271,.162,.066)*smoothstep(.49,.96,c.r);
  }
  vec3 ray=reflect(dir,N)+vec3(water.x,water.y,water.x)*.247;
  float fresnel=pow(1.-abs(dot(dir,N)),4.);
  vec3 room=localReflection(wp,ray,.73+1.483*fresnel);
  float shine=(skyStyle==0?.196:.089)*(1.-.67*mood);
  tint+=room*(.573+room)*shine*(1.+1.54*fresnel);
  float frame=min(min(pane.x,pane.y),min(1.-pane.x,1.-pane.y));
  tint*=.68+.32*smoothstep(0.,.09,frame);
  tint=min(tint,vec3(.72))+.261*(1.-exp(-max(vec3(0.),(tint-.72)*4.17)));
  gl_FragColor=vec4(tint,1.);
}`;
export function windowMaterial(g) {
  return g.material({ vertex: skyVertex, fragment: skyFragment, type: 'EXTERIOR', side: T.DoubleSide });
}
