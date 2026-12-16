import { Box3, Matrix4, Frustum, BufferAttribute, Vector3 } from 'three';

// Static batches never need transformed normals on the CPU after export.
// Keep precise positions and UVs. Unit normals and vertex tints fit in bytes.
function compact(geometry) {
  for (const name of ['normal', 'color']) {
    const attr = geometry.attributes[name];
    if (!attr || attr.normalized) continue;
    const a = attr.array;
    const normal = name === 'normal',
      scale = normal ? 127 : 255;
    const output = normal ? new Int8Array(a.length) : new Uint8Array(a.length);
    for (let i = 0; i < a.length; i++)
      output[i] = Math.min(scale, Math.max(normal ? -127 : 0, Math.round(a[i] * scale)));
    geometry.setAttribute(name, new BufferAttribute(output, 3, true));
  }
}

// Project all four corners onto an *opaque* full-height partition. Unless
// their entire span lies inside one wall, leave the batch visible. Doorways,
// window frames, props and animated geometry never act as occluders.
export function behindWall(eye, b, w) {
  const u = w.horiz ? 'x' : 'z',
    v = w.horiz ? 'z' : 'x';
  const h = (w.horiz ? w.w : w.d) * 0.5 - 0.012;
  const z = w[v] - eye[v];
  if (Math.abs(z) < 0.117) return false;
  if (z > 0 ? b.min[v] <= w[v] + 0.01 : b.max[v] >= w[v] - 0.01) return false;
  const far = z / (b.max[v] - eye[v]),
    near = z / (b.min[v] - eye[v]);
  const a = b.min[u] - eye[u],
    d = b.max[u] - eye[u],
    x = eye[u] - w[u];
  return x + Math.min(near * a, far * a) > -h && x + Math.max(near * d, far * d) < h;
}

const centre = new Vector3();
function adaptIndex(_renderer, _scene, cam, geo) {
  const { range } = geo.userData;
  const graphics = this.detailGraphics;
  // Prefer the original detail on a posed portrait. For a broad batch,
  // measure to the near side of its bounding sphere, not its centre.
  const eye = graphics.camera;
  if (cam !== eye && cam !== graphics.sun) {
    geo.setDrawRange(0, range.full);
    return;
  }
  const sphere = geo.boundingSphere;
  const radius = sphere.radius * this.matrixWorld.getMaxScaleOnAxis();
  centre.copy(sphere.center).applyMatrix4(this.matrixWorld);
  const screen = graphics.target.height * Math.abs(eye.projectionMatrix.elements[5]);
  const pixels = graphics.tier === 0 ? 137 : graphics.tier === 1 ? 96 : 58;
  const near = (screen * Math.min(0.764, radius)) / pixels + radius * 0.764;
  if (eye.position.distanceToSquared(centre) > near * near) geo.setDrawRange(range.full, range.far);
  else geo.setDrawRange(0, range.full);
}

export function installDetail(g, root) {
  root.traverse((o) => {
    const geo = o.geometry;
    if (!geo) return;
    const far = geo.userData.far;
    if (far) {
      const src = geo.index.array;
      const output = new src.constructor(src.length + far.length);
      output.set(src);
      output.set(far, src.length);
      geo.setIndex(new BufferAttribute(output, 1));
      if (!geo.boundingSphere) geo.computeBoundingSphere();
      geo.userData.range = { full: src.length, far: far.length };
      delete geo.userData.far;
      geo.setDrawRange(0, src.length);
    }
    if (geo.userData.range) {
      o.detailGraphics = g;
      o.onBeforeRender = adaptIndex;
    }
  });
}

export class Visibility {
  constructor(home, walls) {
    this.walls = walls.filter((w) => w.base === 0 && w.h >= 2.99 && !w.name.includes('窗'));
    this.list = [];
    this.scratch = new Box3();
    this.clip = new Matrix4();
    this.frustum = new Frustum();
    home.root.updateWorldMatrix(true, true);
    const add = (o) => {
      if (home.vacuumModels.includes(o)) return;
      if (o.userData.merged) {
        const g = o.geometry;
        compact(g);
        if (!g.boundingBox) g.computeBoundingBox();
        const box = g.boundingBox.clone().applyMatrix4(o.matrixWorld);
        if (o.material.defines?.BEDDING) box.expandByScalar(0.107);
        this.list.push({ o, box, walls: box.max.y < 2.984 && box.min.y > -0.012 });
      }
      for (const child of o.children) add(child);
    };
    add(home.root);
  }
  // Dynamic objects can be skipped only when their entire swept silhouette
  // fits behind an opaque partition. Keep nearby shadows and ceiling jumps.
  hidden(eye, x, z, r, top) {
    const dx = x - eye.x,
      dz = z - eye.z;
    if (dx * dx + dz * dz < 8.41 || top >= 2.982 || eye.y >= 2.982 || eye.y < 0.01) return false;
    const box = this.scratch;
    box.min.set(x - r, 0, z - r);
    box.max.set(x + r, top, z + r);
    for (const w of this.walls) if (behindWall(eye, box, w)) return true;
    return false;
  }
  all() {
    for (const item of this.list) item.o.visible = true;
  }
  update(camera) {
    camera.updateMatrixWorld();
    this.clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.clip);
    const eye = camera.position,
      inside = eye.y > 0 && eye.y < 2.981;
    for (const item of this.list) {
      const { o, box } = item;
      o.visible = this.frustum.intersectsBox(box);
      if (!o.visible || !inside || !item.walls) continue;
      for (const w of this.walls) {
        if (behindWall(eye, box, w)) {
          o.visible = false;
          break;
        }
      }
    }
  }
}
