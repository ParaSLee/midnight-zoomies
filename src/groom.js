import * as T from 'three';
import { rng, step } from './math.js';

// Sample the bind mesh once for all coats. Roots on the face get more density
// per square centimetre. Interpolate bone weights as well as UVs so a tuft
// stays anchored through neck twists, ear flicks and extension of the spine.
const guideCache = new WeakMap();
function roots({ index, pos, normals, weights, joint, uv }, count) {
  const sums = new Float64Array(index.length / 3);
  const random = rng(667823);
  let total = 0;
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * 3,
      b = index[i + 1] * 3,
      c = index[i + 2] * 3;
    const ux = pos[b] - pos[a],
      uy = pos[b + 1] - pos[a + 1],
      uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a],
      vy = pos[c + 1] - pos[a + 1],
      vz = pos[c + 2] - pos[a + 2];
    const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    const face = step(0.246, 0.367, pos[a + 1]) * step(0.128, 0.213, -pos[a + 2]);
    const lower = step(0.076, 0.214, pos[a + 1]);
    total += area * (0.34 + lower * 0.69 + face * 6.81);
    sums[i / 3] = total;
  }
  const location = new Float32Array(count * 3),
    normal = new Int8Array(count * 3);
  const idx = new Uint8Array(count * 4),
    blend = new Uint8Array(count * 4);
  const texture = new Uint16Array(count * 2);
  const seed = new Uint8Array(count * 4);
  const w = new Float32Array(24);
  let n = 0,
    tries = 0;
  while (n < count && tries++ < count * 3) {
    let lo = 0,
      hi = sums.length - 1;
    const r = random() * total;
    while (lo < hi) {
      const k = (lo + hi) >> 1;
      if (r < sums[k]) hi = k;
      else lo = k + 1;
    }
    const a = index[lo * 3],
      b = index[lo * 3 + 1],
      c = index[lo * 3 + 2];
    const root = Math.sqrt(random()),
      u = 1 - root,
      v = root * random(),
      f = root - v;
    const i = n * 3;
    for (let j = 0; j < 3; j++) {
      location[i + j] = u * pos[3 * a + j] + v * pos[3 * b + j] + f * pos[3 * c + j];
      normal[i + j] = 127 * (u * normals[3 * a + j] + v * normals[3 * b + j] + f * normals[3 * c + j]);
    }
    const ax = Math.abs(location[i]),
      y = location[i + 1],
      z = location[i + 2];
    if (y < 0.012) continue;
    if (z < -0.235 && ((ax - 0.034) / 0.021) ** 2 + ((y - 0.403) / 0.015) ** 2 < 1.025) continue;
    if (z < -0.28 && ax < 0.016 && y < 0.392) continue;
    for (let j = 0; j < 2; j++)
      texture[n * 2 + j] = u * uv[2 * a + j] + v * uv[2 * b + j] + f * uv[2 * c + j];
    w.fill(0);
    for (let j = 0; j < 4; j++) {
      w[joint[a * 4 + j]] += weights[a * 4 + j] * u;
      w[joint[b * 4 + j]] += weights[b * 4 + j] * v;
      w[joint[c * 4 + j]] += weights[c * 4 + j] * f;
    }
    for (let j = 0; j < 4; j++) {
      const k = n * 4 + j;
      seed[k] = random(0, 256);
      let dominant = 0;
      for (let l = 1; l < 24; l++) if (w[l] > w[dominant]) dominant = l;
      idx[k] = dominant;
      blend[k] = Math.round(w[dominant] * 255);
      w[dominant] = 0;
    }
    n++;
  }
  const geo = new T.InstancedBufferGeometry();
  const attribute = (name, array, size, clamp = false) =>
    geo.setAttribute(name, new T.InstancedBufferAttribute(array, size, clamp));
  // The spine of the tapered ribbon bows slightly as an outer hair would.
  geo.setAttribute(
    'position',
    new T.Float32BufferAttribute([-0.98, 0, 0, 0.98, 0, 0, -0.649, 0.577, 0, 0.649, 0.577, 0, 0, 1, 0], 3)
  );
  geo.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
  attribute('root', location, 3);
  attribute('axis', normal, 3, true);
  attribute('locationUV', texture, 2, true);
  attribute('boneIndex', idx, 4);
  attribute('weight', blend, 4, true);
  attribute('seed', seed, 4, true);
  geo.instanceCount = n;
  return geo;
}

export const strandVertex = `
uniform mat4 pose[24];
uniform float hairScale,wind,arch,liftHair;
uniform int coat;
attribute vec3 root;
attribute vec3 axis;
attribute vec2 locationUV;
attribute vec4 boneIndex;
attribute vec4 weight;
attribute vec4 seed;
varying float shift;
varying float fade;

void main(){
  vec4 w=weight/max(.001,dot(weight,vec4(1.)));
  mat4 skin=pose[int(boneIndex.x)]*w.x+pose[int(boneIndex.y)]*w.y+
            pose[int(boneIndex.z)]*w.z+pose[int(boneIndex.w)]*w.w;
  vec3 start=(modelMatrix*skin*vec4(root,1.)).xyz;
  vec3 normal=normalize(mat3(modelMatrix)*mat3(skin)*axis);
  vec3 view=normalize(cameraPosition-start);
  float facing=dot(normal,view);
  if(facing<-.34){
    gl_Position=vec4(2.,2.,2.,1.);
    return;
  }
  float face=smoothstep(.271,.361,root.y)*smoothstep(.139,.22,-root.z);
  float leg=1.-smoothstep(.04,.193,root.y);
  float cheek=face*(1.-smoothstep(.376,.44,root.y))*smoothstep(.031,.065,abs(root.x));
  float tuft=sin(163.*root.x+137.*root.y+116.*root.z);
  float crown=smoothstep(.41,.454,root.y);
  float length=mix(mix(.0128,.005,leg),.0044+.005*cheek+.001*crown,face);
  float ruff=0.;
  if(coat==5){
    ruff=(1.-smoothstep(.321,.409,root.y))*smoothstep(.06,.237,root.y);
    ruff=max(ruff,cheek*.89);
    length*=1.31+ruff*(2.33+1.021*seed.w);
  }
  if(coat==4)length*=.812;
  if(coat==3)length*=.773+.356*sin(root.z*294.+root.y*92.+.91*tuft);
  length*=1.+arch*.37;
  float back=smoothstep(.18,.347,root.y)*(1.-smoothstep(.129,.216,-root.z));
  float puff=liftHair*max(back,cheek*.51);
  length+=puff*(.022+.022*seed.x+.011*tuft);
  length*=.61+.684*seed.x+.46*pow(seed.y,5.)+.12*tuft;
  vec3 outward=normalize(vec3(root.x,(root.y-.379)*1.09,root.z+.289)+vec3(.0001,0.,0.));
  vec3 guide=mix(vec3(.015,-.378,1.),vec3(0.,-.985,.14),leg);
  guide=mix(guide,outward,face);
  guide+=vec3(.211*tuft,-.886,-.61)*ruff;
  guide+=.431*(seed.xyz-.5)+vec3(.103*tuft,.026*sin(root.y*269.+root.z*419.),wind*.071);
  if(coat==3) guide+=vec3(.89*cos(root.z*243.+seed.x),.53*tuft,.04);
  guide=mix(guide,vec3(.157*tuft,.696,.333)+.531*(seed.xyz-.5),puff);
  vec3 tangent=normalize(mat3(modelMatrix)*mat3(skin)*guide);
  vec3 dir=normalize(normal*(.514+.337*seed.w-.16*position.y)+(tangent-dot(tangent,normal)*normal));
  float a=position.y;
  vec3 p=start+dir*length*a+normal*(.000215+.001*face);
  vec3 across=normalize(cross(dir,view)+vec3(.00001,0.,0.));
  float wd=max(.000107+seed.z*.00012,hairScale*distance(cameraPosition,start)*.671);
  p+=across*wd*position.x*(1.+.381*ruff+1.84*puff);
  if(coat==3)p+=across*(.00269+.0017*tuft)*sin(3.4*a)*sin(root.z*247.);
  p.y-=ruff*.0055*a*a;
  vNormalW=normalize(normal+(seed.xyz-.5)*.109);
  vRest=root;
  vPos=p;
  shell=.23+.741*a;
  shift=seed.y-.5;
  fade=(.526+.253*seed.z)*(1.-smoothstep(.61,1.,a)*.534)*smoothstep(-.35,.044,facing);
  bodyPart=0;
  st=locationUV;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;

// Guides are shared by every skin, with a denser pass for portraits.
// During a race only the player's coat uses the additional guard hairs.
export function groom(cat, fragment, vary) {
  const g = cat.g;
  const data = cat.rig.data;
  if (!guideCache.has(data))
    guideCache.set(data, roots(data, g.lightweight ? 31000 : g.compact ? 54000 : 132000));
  const guides = guideCache.get(data);
  const mat = g.material({
    vertex: vary + strandVertex,
    fragment,
    type: 'ACTOR STRAND',
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: { ...cat.fur.uniforms, pose: { value: cat.rig.bones }, hairScale: { value: 0.00062 } },
  });
  mat.forceSinglePass = true;
  const q = new T.Mesh(guides, mat);
  q.frustumCulled = false;
  q.renderOrder = 1;
  q.onBeforeRender = () => {
    const height = g.target.height;
    mat.uniforms.hairScale.value = (2 * Math.tan(g.camera.fov * 0.00872664626)) / height;
    const count =
      cat.layers < 5
        ? g.tier === 0
          ? 2700
          : g.tier === 1
            ? 6500
            : 12400
        : cat.layers === 5
          ? 28400
          : cat.layers === 6
            ? 54000
            : g.scale < 0.68
              ? 18500
              : g.scale < 0.898
                ? 53000
                : 132000;
    guides.instanceCount = Math.min(guides.attributes.root.count, count);
  };
  cat.root.add(q);
  return q;
}
