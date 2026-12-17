import { step } from './math.js';

// Work on a separate bind shape for the two fine-boned cats. The paw
// anchors, lip pivot, eye coordinates and rig weights stay in common space.
// A deformation is continuous through the UV seams and applies to all LODs.
export function buildBreed(original, id) {
  if (id !== 2 && id !== 3) return original;
  const bare = id === 2;
  const { pos: rest, normals: n } = original;
  const pos = rest.slice(),
    normals = n.slice();
  for (let i = 0; i < rest.length; i += 3) {
    const x = rest[i],
      y = rest[i + 1],
      z = rest[i + 2],
      a = Math.abs(x);
    const cheek = step(0.317, 0.365, y) * step(0.413, 0.37, y) * step(-0.147, -0.199, z);
    const temple = step(0.285, 0.361, y) * step(0.455, 0.418, y) * step(-0.134, -0.216, z);
    const throat = step(0.349, 0.292, y) * step(0.193, 0.255, y) * step(-0.085, -0.178, z);
    const leg = step(0.224, 0.139, y) * step(0.012, 0.072, y);
    const chin = cheek * step(0.042, 0.066, a);
    const stop =
      step(0.019, 0.005, a) * step(-0.24, -0.281, z) * step(0.375, 0.391, y) * step(0.414, 0.399, y);
    const taper = bare ? 0.169 * chin + 0.119 * throat + 0.07 * temple : 0.17 * chin + 0.149 * throat;
    const rib = step(0.181, 0.234, y) * step(0.36, 0.289, y) * step(0.131, 0.043, Math.abs(z));
    pos[i] =
      x * (1 - taper) +
      leg * (Math.sign(x) * 0.052 - x) * (bare ? 0.349 : 0.189) +
      x * rib * (bare ? 0.058 : -0.194);
    pos[i + 1] = y + (bare ? 0.0023 : 0.0044) * chin - 0.0063 * rib;
    pos[i + 2] = z + n[i + 2] * leg * (bare ? -0.0042 : -0.0026) + 0.0042 * stop + 0.0077 * throat;
    normals[i] = n[i] * (1 + taper);
    normals[i + 1] = n[i + 1] - 0.33 * chin;
    normals[i + 2] = n[i + 2] + 64 * stop * (y - 0.394);
  }
  return { ...original, pos, normals, rest };
}

// Height and pigment are evaluated in the undeformed coat. In particular
// the forehead folds stay between the eyes when the cat turns or emotes.
export const breedSurface = `
vec3 microNormal(vec3 normal,vec3 wp,float h){
  vec3 dx=dFdx(wp), dy=dFdy(wp);
  vec3 sx=cross(dy,normal),sy=cross(normal,dx);
  float d=dot(dx,sx);
  vec3 grad=(sx*dFdx(h)+sy*dFdy(h))*sign(d);
  return normalize(max(abs(d),.000000017)*normal-grad);
}

float folds(vec3 p,float face,float leg,float tension,float m) {
  float a=abs(p.x);
  float z=-p.z;
  float y=p.y;
  float forehead=smoothstep(.404,.422,y)*(1.-smoothstep(.438,.459,y))
      *smoothstep(.207,.25,z)*(1.-smoothstep(.023,.058,a));
  float f=(y-.408)*609.+9.76*pow(a/.067,1.64)+.62*sin(147.*p.x+y*85.)+.828*m;
  f+=.837*sin(p.x*61.+p.y*163.)+.931*sin(a*206.+y*177.);
  float brow=pow(.5+.5*cos(f),3.46)*forehead*(.837+.182*sin(y*265.+p.x*73.));
  float center=smoothstep(.377,.403,y)*(1.-smoothstep(.42,.426,y))*
      (1.-smoothstep(.009,.019,a))*smoothstep(.268,.277,z);
  float nose=pow(.5+.5*sin((a+(y-.392)*.43)*839.+m*.72),4.47)*center;
  float collar=(1.-smoothstep(.31,.349,y))*smoothstep(.201,.279,y)*smoothstep(.082,.168,z);
  float nape=(y+.27*p.z-.43*a)*423.+1.42*sin(56.*a+y*38.)+.57*sin(137.*p.z)+m*.88;
  float neck=pow(.5+.5*sin(nape),4.46)*collar;
  float side=(1.-smoothstep(.076,.149,z))*smoothstep(.19,.312,y)*
      (1.-smoothstep(.106,.176,p.z));
  float ribs=pow(.5+.5*sin(p.z*215.+y*66.+sin(p.z*49.)*.95+m),6.)*side;
  float limb=leg*pow(.5+.5*sin(651.*y+78.*p.z+m*1.6),5.);
  float creases=(brow*.889+nose*.339+neck*.791)*(.927+.51*tension)+.31*ribs+.25*limb;
  return creases;
}

float waves(vec3 p,float detail){
  float a=p.z*263.+p.y*117.+2.16*sin(p.x*97.+p.z*33.)+.631*sin(p.y*189.);
  a+=.888*sin(p.z*72.+p.x*171.+p.y*81.);
  float v=sin(a+2.17*n3(p*82.))*.5+.5;
  float w=sin(a*1.81+sin(a)*1.21+1.19*n3(p*227.))*.5+.5;
  return v*.84+w*.252*detail;
}
`;
