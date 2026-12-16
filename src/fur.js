import * as T from 'three';
import { litCode } from './graphics.js';

export const coats = [
  {
    name: '汤圆',
    breed: '奶牛猫',
    color: 0xf85745,
    ink: '#ff705e',
    eyes: '#b7cb66',
    base: '#fff5de',
    fur: '#282734',
  },
  {
    name: '年糕',
    breed: '橘猫',
    color: 0x4dd3bf,
    ink: '#54dfcc',
    eyes: '#9dd3a7',
    base: '#fff1d1',
    fur: '#e69146',
  },
  {
    name: '芝麻',
    breed: '狸花猫',
    color: 0xffbb3d,
    ink: '#ffbf46',
    eyes: '#e7bd54',
    base: '#e4d4b9',
    fur: '#716154',
  },
  {
    name: '煤球',
    breed: '燕尾服猫',
    color: 0x9570fa,
    ink: '#ac8aff',
    eyes: '#f2cb55',
    base: '#fff5de',
    fur: '#242635',
  },
];
const vary = `
varying vec3 vRest;
varying vec3 vNormalW;
varying vec3 vPos;
varying float shell;
varying vec2 st;
flat varying int bodyPart;
`;
const vertex =
  vary +
  `
attribute vec3 rest;
attribute float part;
uniform float shellCount;
void main(){
  shell=float(gl_InstanceID)/shellCount;
  vec3 norm=normalize(normal);
  bodyPart=int(part+.1);
  float len=part==0.||part==5.? .009:.005;
  if(part==1.&&rest.z<-.06)len=.0023;
  if(part==6.)len=.002;
  vec3 f=part==1.?normalize(vec3(rest.xy,.045)+vec3(.0,.001,.0)):part==0.?vec3(0.,-.12,1.):vec3(0.,-1.,0.);
  vec3 growDir=normalize(norm+.48*(f-norm*dot(f,norm)));
  vec4 wp=modelMatrix*vec4(position+growDir*shell*len,1.);
  vNormalW=(vec4(normalMatrix*normal,0.)*viewMatrix).xyz;
  vPos=wp.xyz;
  vRest=rest;
  st=uv;
  gl_Position=projectionMatrix*viewMatrix*wp;
}`;
const fragment =
  vary +
  litCode +
  `
uniform int coat;
uniform float shellCount;
float edge(float d){return smoothstep(-.0022,.0022,d);}
float oval(vec3 q,vec3 c,vec3 size){
  return (1.-length((q-c)/size))*.09;
}
void main(){
  vec3 p=vRest;
  int part=bodyPart;
  vec3 n=normalize(vNormalW);
  vec3 grain=texture2D(randomTex,(p.xy+p.z*vec2(.387,.716))*2.6).rgb;
  float fiber=grain.r;
  if(shell>0. && fiber<.08+shell*.87)discard;
  vec3 q=p+(n3(p*87.)-.47)*.008+(grain.b-.5)*.0032;
  float mask=1.;
  vec3 milk=vec3(.993,.955,.895);
  vec3 black=vec3(.119,.118,.153);
  vec3 dark=black;
  vec3 base=milk;
  float stripe=0.;
  if(part==1){
    // Forehead, blaze and cheeks.
    float side=abs(q.x+.004);
    float arch=side-.037+q.y*.52+.006*sin(q.y*51.);
    float earCap=max(arch,(q.z+.03)*.81);
    mask=edge(min(earCap,q.y+.014+q.x*.08+side*.1));
    if(coat==0){
      mask=max(mask,edge(min(q.x+.02,q.y-.047)));
      mask=max(mask,edge(oval(q,vec3(.093,.012,-.075),vec3(.065,.05,.049))));
    }
    if(coat==3)mask=edge(min(max(side-.021+q.y*.38,q.z+.055),q.y+.055));
    if(coat==1||coat==2){
      mask=edge(min(side-.019+q.y*.52+max(0.,q.z+.065),q.y+.05));
      if(coat==2)mask=max(mask,edge(q.y+.025));
      float w=side+q.y*.16+sin(q.z*70.)*.003;
      stripe=smoothstep(.2,.88,cos(218.*w))*smoothstep(.016,.07,q.y);
      stripe+=smoothstep(.38,.9,cos((q.y-q.z*.3)*238.))*smoothstep(.06,.11,side);
      stripe+=smoothstep(.7,1.,cos((q.y+q.z*.48)*135.))*smoothstep(.02,.092,q.z);
    }
  }else if(part==0){
    mask=edge(max(
      oval(q,vec3(-.013,.299,-.092),vec3(.159,.088,.083)),
      max(oval(q,vec3(.018,.274,.154),vec3(.103,.102,.086)),oval(q,vec3(-.104,.208,.005),vec3(.033,.038,.042)))));
    mask=max(mask,edge(oval(q,vec3(.093,.183,-.14),vec3(.024,.037,.052))));
    if(coat!=0)mask=edge(q.y-.108-(max(-.057-q.z,0.))*.58);
    float bend=q.z+.04*sin(q.y*14.+q.z*21.)+.016*cos(37.*q.z);
    stripe=smoothstep(.25,.98,cos(bend*102.))*smoothstep(.155,.252,q.y);
    stripe=max(stripe,smoothstep(.29,.31,q.y)*.8);
  }else if(part==5){
    mask=1.;
    stripe=.85*smoothstep(-.35,.41,cos(st.y*37.));
    stripe=max(stripe,smoothstep(.86,.94,st.y));
  }else if(part==6){
    mask=1.;
    if(coat==0&&q.x<0.)mask=smoothstep(.081,.112,q.y);
  }else if(part==7){
    mask=0.;
  }else{
    mask=coat==0?0.:smoothstep(.21,.29,1.-st.y);
    if(part==2&&coat==0)mask=max(mask,edge(oval(q,vec3(-.08,.184,.19),vec3(.047,.064,.081))));
    if(part==2&&coat==0)mask=max(mask,edge(oval(q,vec3(.08,.154,.197),vec3(.039,.037,.043))));
    if(part==8)mask=0.;
    stripe=smoothstep(-.03,.78,cos(st.y*28.+q.x*16.))*.78;
  }
  if(coat==1){
    dark=mix(vec3(.993,.62,.235),vec3(.733,.283,.063),sat(stripe));
    base=vec3(1.,.917,.767);
  }else if(coat==2){
    dark=mix(vec3(.575,.50,.423),vec3(.155,.131,.12),sat(stripe));
    base=vec3(.863,.79,.67);
  }else if(coat==3)dark=vec3(.127,.14,.182);
  vec3 coatColor=mix(base,dark,mask);
  float fibres=mix(grain.g,n3(p*vec3(412.,418.,210.)),.32);
  coatColor*=.89+.19*fibres+.045*shell;
  coatColor+=.018*grain.g;
  vec3 nn=normalize(n+(grain-.5)*.105);
  float cavity=part==0?.78+.22*smoothstep(.108,.216,p.y):1.;
  vec3 finalCol=lightSurface(coatColor,nn,vPos,.038,cavity,.82);
  gl_FragColor=vec4(film(finalCol),1.);
}`;

export function furMaterial(g, coat) {
  return g.material({
    vertex,
    fragment,
    type: 'ACTOR',
    uniforms: { coat: { value: coat }, shellCount: { value: 5 } },
  });
}
export function furMesh(parent, geo, mat, part, shift) {
  if (!geo.getAttribute('part')) {
    geo.setAttribute(
      'part',
      new T.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(part), 1)
    );
    const p = geo.attributes.position.clone();
    if (shift)
      for (let i = 0; i < p.count; i++)
        p.setXYZ(i, p.getX(i) + shift.x, p.getY(i) + shift.y, p.getZ(i) + shift.z);
    geo.setAttribute('rest', p);
  }
  const o = new T.InstancedMesh(geo, mat, 7);
  o.frustumCulled = false;
  o.count = 5;
  parent.add(o);
  return o;
}
