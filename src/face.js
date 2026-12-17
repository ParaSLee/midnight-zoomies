import * as T from 'three';
import { group, mesh } from './mesh.js';
import { V } from './graphics.js';
import { rng } from './math.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Screen-space coverage keeps sub-pixel whiskers thin and continuous when
// view distance, device scale or the adaptive render target changes.
const vertex = `
attribute vec3 along;
uniform float pixelSize;
uniform float sweep;
varying vec2 band;
varying float strength;
void main(){
  vec3 p=position;
  vec3 d=along;
  float u=uv.x;
  float motion=sweep*(p.y>.407?.28:1.);
  p.z+=motion*u*u;
  d.z+=motion*u*2.;
  vec4 eye=modelViewMatrix*vec4(p,1.);
  vec3 tangent=mat3(modelViewMatrix)*d;
  vec2 a=normalize(tangent.xy-tangent.z*eye.xy/min(-.0001,eye.z)+vec2(.0000001));
  float pixel=max(.00001,-eye.z*pixelSize);
  float width=mix(.000206,.000029,u)/pixel;
  float span=(width+.58)*uv.y;
  eye.xy+=vec2(-a.y,a.x)*span*pixel;
  band=vec2(span,width);
  strength=(.84-.21*u)*smoothstep(.009,.117,u)*(1.-smoothstep(.88,1.,u));
  gl_Position=projectionMatrix*eye;
}`;
const fragment = `
uniform float mood;
uniform float lightLevel;
uniform float darkWhiskers;
varying vec2 band;
varying float strength;
void main(){
  float coverage=1.-smoothstep(max(0.,band.y-.55),band.y+.55,abs(band.x));
  float alpha=coverage*min(1.,2.14*band.y)*strength;
  if(alpha<.022)discard;
  vec3 color=mix(vec3(.75,.779,.819),vec3(.99,.936,.843),clamp(.24+.7*mood+.16*lightLevel,0.,1.));
  gl_FragColor=vec4(mix(color,vec3(.132,.114,.119),darkWhiskers),alpha);
}`;

// Raycast the muzzle in bind space once. The lip pad is strongly convex,
// so guesses from a single plane leave floating or submerged whisker roots.
function muzzle({ index, pos }) {
  const faces = [];
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * 3,
      b = index[i + 1] * 3,
      c = index[i + 2] * 3;
    if (pos[a + 2] > -0.22 || pos[a + 1] < 0.33) continue;
    const ex = pos[b] - pos[a],
      ey = pos[b + 1] - pos[a + 1],
      fx = pos[c] - pos[a],
      fy = pos[c + 1] - pos[a + 1];
    const det = ex * fy - ey * fx;
    if (Math.abs(det) > 1e-11)
      faces.push({ a, b, c, ex: ex / det, ey: ey / det, fx: fx / det, fy: fy / det });
  }
  return (x, y) => {
    let z = 0;
    for (const { a, b, c, ex, ey, fx, fy } of faces) {
      const ax = x - pos[a],
        ay = y - pos[a + 1];
      const u = ax * fy - ay * fx,
        v = ay * ex - ax * ey;
      if (u < 0 || v < 0 || u + v > 1) continue;
      z = Math.min(z, pos[a + 2] * (1 - u - v) + pos[b + 2] * u + pos[c + 2] * v);
    }
    return z;
  };
}
let depth;

function strand(path, positions, tangents, uv, index) {
  const points = path.getPoints(16);
  for (let i = 0; i <= 16; i++) {
    const v = points[i],
      n = positions.length / 3;
    if (i < 16) index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    const start = Math.max(i - 1, 0),
      end = Math.min(i + 1, 16);
    const d = V()
      .subVectors(points[end], points[start])
      .multiplyScalar(16 / (end - start));
    for (const side of [-1, 1]) {
      positions.push(v.x, v.y, v.z);
      tangents.push(d.x, d.y, d.z);
      uv.push(i / 16, side);
    }
  }
}
export function buildHead(cat) {
  const random = rng(471 + cat.id);
  const g = cat.g;
  const groupHead = (cat.head = group(cat.root));
  groupHead.matrixAutoUpdate = false;
  if (cat.id === 2) {
    cat.sweep = { value: 0 };
    return;
  }
  const curly = cat.id === 3;
  depth ??= muzzle(cat.rig.data);
  const geometry = new T.BufferGeometry();
  const positions = [],
    tangents = [],
    uv = [],
    index = [];
  const follicles = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 19; i++) {
      const brow = i >= 15;
      const row = Math.floor(i / 5),
        col = i % 5;
      const y = brow ? random(0.42, 0.43) : 0.3617 + row * 0.0042 + col * 0.00051 + random(-0.00075, 0.00075);
      const x =
        side *
        (brow
          ? 0.016 + (i - 15) * 0.008 + random(-0.002, 0.002)
          : 0.0136 + col * 0.00387 + row * 0.00085 + random(-0.0007, 0.0007));
      const z = depth(x, y);
      const len = (brow ? random(0.026, 0.052) : random(0.066, 0.094) + col * 0.0041) * (curly ? 0.496 : 1);
      const dy = brow ? random(0.029, 0.055) : -0.027 + row * 0.018 + col * 0.0025 + random(-0.007, 0.007);
      const dz = brow ? random(0.002, 0.025) : -0.031 + col * 0.014 + random(-0.012, 0.014);
      const arc = brow ? 0.004 : random(0.004, 0.013);
      const path = new T.CatmullRomCurve3([
        V(x, y, z + 0.00058),
        V(x + side * len * 0.217, y + dy * 0.319 + arc * 0.55, z - 0.0062 + dz * 0.137),
        V(x + side * len * 0.612, y + dy * 0.716 + arc, z - 0.0092 + dz * 0.489),
        V(x + side * len, y + dy, z + dz),
        ...(curly
          ? [
              V(x + side * len * 1.071, y + dy - 0.007, z + dz - 0.003),
              V(x + side * len * 0.948, y + dy - 0.011, z + dz - 0.006),
            ]
          : []),
      ]);
      strand(path, positions, tangents, uv, index);
      if (!brow) follicles.push(new T.SphereGeometry(0.000555, 6, 4).translate(x, y, z - 0.00095));
    }
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('along', new T.Float32BufferAttribute(tangents, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  const mat = g.material({
    vertex,
    fragment,
    type: 'ACTOR',
    transparent: true,
    side: T.DoubleSide,
    uniforms: {
      darkWhiskers: { value: cat.id === 4 ? 0.916 : 0 },
      pixelSize: { value: 0.001 },
      sweep: (cat.sweep = { value: 0 }),
    },
  });
  mat.forceSinglePass = true;
  const hairs = mesh(groupHead, geometry, mat);
  hairs.renderOrder = 2;
  hairs.onBeforeRender = () => {
    mat.uniforms.pixelSize.value = (2 * Math.tan(g.camera.fov * 0.00872664626)) / g.target.height;
  };
  mesh(groupHead, mergeGeometries(follicles), g.material({ color: 0x493936, opacity: 0.714, type: 'ACTOR' }));
}
