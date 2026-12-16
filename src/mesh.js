import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rgb, V } from './graphics.js';
import { TAU } from './math.js';

export function group(parent, x = 0, y = 0, z = 0, rotY = 0) {
  const o = new T.Group();
  parent?.add(o);
  o.position.set(x, y, z);
  o.rotation.y = rotY;
  return o;
}
export function mesh(parent, geo, mat, x = 0, y = 0, z = 0) {
  const o = new T.Mesh(geo, mat);
  o.position.set(x, y, z);
  parent?.add(o);
  return o;
}
// RoundedBoxGeometry expands its six independent face grids to triangle
// lists. Restore the grids' shared indices before batching. Adjacent faces
// retain separate UVs and the corner normals computed by Three.
const grids = new Map();
function rounded(w, h, d, r, seg) {
  const shape = new RoundedBoxGeometry(w, h, d, seg, r);
  if (shape.index) return shape;
  let grid = grids.get(seg);
  if (!grid) {
    const n = seg * 2 + 1;
    const ref = new T.BoxGeometry(1, 1, 1, n, n, n);
    const index = ref.index;
    const first = new Uint32Array(ref.attributes.position.count);
    for (let i = 0; i < index.count; i++) first[index.array[i]] = i;
    grids.set(seg, (grid = { index, first }));
  }
  const geo = new T.BufferGeometry();
  geo.setIndex(grid.index);
  for (const [name, { array, itemSize }] of Object.entries(shape.attributes)) {
    const a = new Float32Array(grid.first.length * itemSize);
    for (let i = 0; i < grid.first.length; i++) {
      const first = grid.first[i] * itemSize;
      for (let k = 0; k < itemSize; k++) a[i * itemSize + k] = array[first + k];
    }
    geo.setAttribute(name, new T.BufferAttribute(a, itemSize));
  }
  return geo;
}
export function box(parent, mat, x, y, z, w, h, d, r = 0, seg = 2) {
  return mesh(parent, r > 0 ? rounded(w, h, d, r, seg) : new T.BoxGeometry(w, h, d), mat, x, y, z);
}
export function oval(parent, mat, x, y, z, w, h, d, segments = 20) {
  const o = mesh(
    parent,
    new T.SphereGeometry(1, segments, Math.max(6, Math.round(segments * 0.68))),
    mat,
    x,
    y,
    z
  );
  o.scale.set(w, h, d);
  return o;
}
export function cyl(parent, mat, x, y, z, top, base, h, s = 24, open = false) {
  return mesh(parent, new T.CylinderGeometry(top, base, h, s, 1, open), mat, x, y, z);
}
export function lathe(parent, mat, x, y, z, points, seg = 28) {
  return mesh(
    parent,
    new T.LatheGeometry(
      points.map((p) => new T.Vector2(...p)),
      seg
    ),
    mat,
    x,
    y,
    z
  );
}
export function tube(parent, mat, points, r, s = 6, steps = 10) {
  const path = new T.CatmullRomCurve3(points.map((p) => V(...p)));
  return mesh(parent, new T.TubeGeometry(path, steps, r, s, false), mat);
}
export function rod(parent, mat, p, q, r, r2 = r, seg = 12) {
  const a = V(...p),
    b = V(...q),
    dir = b.clone().sub(a),
    mid = a.add(b).multiplyScalar(0.5);
  const o = cyl(parent, mat, mid.x, mid.y, mid.z, r2, r, dir.length(), seg);
  o.quaternion.setFromUnitVectors(V(0, 1, 0), dir.normalize());
  return o;
}
export function plane(parent, mat, x, y, z, w, h, rx = 0, ry = 0, rz = 0) {
  const ob = mesh(parent, new T.PlaneGeometry(w, h), mat, x, y, z);
  ob.rotation.set(rx, ry, rz, 'YXZ');
  return ob;
}
// Split only large, spread-out groups. A single material may be used in
// many disjoint rooms. Grouping those together defeats visibility tests.
function packets(items, output = []) {
  const n = items.reduce((sum, [, g]) => sum + g.index.count, 0);
  if (items.length >= 2 && n >= 9600) {
    const bounds = new T.Box3();
    for (const [, g] of items) {
      if (!g.boundingBox) g.computeBoundingBox();
      bounds.union(g.boundingBox);
    }
    const axis = bounds.max.x - bounds.min.x > bounds.max.z - bounds.min.z ? 'x' : 'z';
    const span = bounds.max[axis] - bounds.min[axis];
    if (span > (n > 22800 ? 6.47 : 10.6)) {
      const centre = bounds.max[axis] + bounds.min[axis];
      const sides = [[], []];
      for (const item of items) {
        const { min, max } = item[1].boundingBox;
        sides[+(min[axis] + max[axis] > centre)].push(item);
      }
      if (sides[0].length && sides[1].length) {
        for (const half of sides) packets(half, output);
        return output;
      }
    }
  }
  output.push(items);
  return output;
}
// Concatenate the matching low-detail index for each mesh in the batch.
// Both ranges address exactly the same transformed vertex attributes.
function distanceIndex(geo, items) {
  const count = items.reduce((n, [, g]) => n + (g.userData.far?.length || g.index.count), 0);
  if (count >= geo.index.count * 0.87) return;
  const far = new geo.index.array.constructor(count);
  let base = 0,
    k = 0;
  for (const [, g] of items) {
    const indices = g.userData.far || g.index.array;
    for (const id of indices) far[k++] = base + id;
    base += g.attributes.position.count;
  }
  geo.userData.far = far;
}

// Collapse static objects by material, preserving transforms in the parent's space.
export function batch(parent) {
  parent.updateWorldMatrix(true, true);
  const inv = parent.matrixWorld.clone().invert(),
    groups = new Map();
  parent.traverse((o) => {
    if (!o.isMesh || o.userData.keep || o.isInstancedMesh || o.material.transparent) return;
    let g = o.geometry;
    g = new T.BufferGeometry().copy(g);
    if (!g.index) {
      const seq = Uint32Array.from({ length: g.attributes.position.count }, (_, i) => i);
      g.setIndex(new T.BufferAttribute(seq, 1));
    }
    g.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    const mat = o.material;
    if (mat.vertexColors && !g.getAttribute('color')) {
      const colors = new Float32Array(g.attributes.position.count * 3),
        c = rgb(o.userData.tint ?? 0xffffff);
      for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
      g.setAttribute('color', new T.BufferAttribute(colors, 3));
    }
    for (const name of Object.keys(g.attributes))
      if (!['position', 'normal', 'color', 'uv'].includes(name)) g.deleteAttribute(name);
    if (!groups.has(mat)) groups.set(mat, []);
    groups.get(mat).push([o, g]);
  });
  for (const [mat, items] of groups)
    for (const objs of packets(items)) {
      const geo = mergeGeometries(objs.map((e) => e[1]));
      distanceIndex(geo, objs);
      for (const [o, g] of objs) {
        o.removeFromParent();
        g.dispose();
      }
      mesh(parent, geo, mat).userData.merged = true;
    }
  // Merged decorations no longer need empty transform nodes every frame.
  const empty = [];
  parent.traverse((o) => {
    if (o !== parent && o.isGroup && !o.userData.keep) empty.push(o);
  });
  for (let i = empty.length - 1; i >= 0; --i) if (!empty[i].children.length) empty[i].removeFromParent();
  return parent;
}
export { curve } from './math.js';
import { curve } from './math.js';
export function loft(n, m, part = 0) {
  const geo = new T.BufferGeometry(),
    len = n * (m + 1);
  const p = new Float32Array(len * 3),
    u = new Float32Array(len * 2),
    idx = [];
  for (let j = 0; j <= m; j++)
    for (let i = 0; i < n; i++) {
      let a = j * n + i,
        b = j * n + ((i + 1) % n);
      u[a * 2] = i / n;
      u[a * 2 + 1] = j / m;
      if (j < m) idx.push(a, b, a + n, b, b + n, a + n);
    }
  geo.setIndex(idx);
  geo.setAttribute('position', new T.BufferAttribute(p, 3));
  geo.setAttribute('uv', new T.BufferAttribute(u, 2));
  geo.setAttribute('part', new T.BufferAttribute(new Float32Array(len).fill(part), 1));
  geo.setAttribute('rest', new T.BufferAttribute(p.slice(), 3));
  const cs = Array.from({ length: n }, (_, i) => [Math.cos((i / n) * TAU), Math.sin((i / n) * TAU)]);
  function update(points, fn, save = false) {
    const pt = [];
    for (let j = 0; j <= m; j++) {
      const t = j / m;
      curve(points, t, pt);
      for (let i = 0; i < n; i++) {
        const k = (j * n + i) * 3;
        fn(p, k, pt, cs[i][0], cs[i][1], t, i);
      }
    }
    if (save) {
      geo.attributes.rest.array.set(p);
      geo.attributes.rest.needsUpdate = true;
    }
    geo.attributes.position.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }
  return { geo, update };
}
