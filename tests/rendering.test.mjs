import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { inflateRawSync } from 'node:zlib';
import { cats, items, person, reaching } from '../src/tiles.js';
import assert from 'node:assert/strict';
import {
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  Vector3,
  Matrix4,
} from 'three';
import { ContactShadows } from '../src/contactShadows.js';
import { installDetail } from '../src/visibility.js';

test('The contact pass follows individual paws, excludes hidden parents, and forgets the previous room', () => {
  const scene = new Scene();
  const shadows = new ContactShadows(scene, null);
  const cat = new Group(),
    room = new Group();
  scene.add(cat, room);
  cat.position.set(17.1, 0.016, 3.141);
  cat.scale.setScalar(0.94);
  cat.rotation.y = 1.713;
  const paw = shadows.add(cat, 0.053, -0.154, 0.151, 0.21, 0.006, 0.71);
  const furniture = shadows.add(room, 1, 1, 3, 5, 0.013, 0.58);
  shadows.collect();
  const update = () => {
    scene.updateMatrixWorld();
    shadows.update();
    return shadows.mesh.count;
  };
  assert.equal(update(), 2);
  const m = new Matrix4();
  const p = new Vector3();
  const point = new Vector3();
  for (let i = 0; i < 96; i++) {
    paw.position.z += 0.006;
    cat.position.x += 0.018;
    cat.rotation.y += 0.063;
    paw.opacity = 0.45 + i * 0.003;
    update();
    shadows.mesh.getMatrixAt(0, m);
    p.setFromMatrixPosition(m);
    assert.ok(p.distanceTo(paw.getWorldPosition(point)) < 0.000004);
    assert.ok(Math.abs(shadows.strength.array[0] - paw.opacity) < 1e-6);
  }
  cat.visible = false;
  assert.equal(update(), 1);
  furniture.visible = false;
  assert.equal(update(), 0);
  cat.visible = furniture.visible = true;
  room.removeFromParent();
  shadows.collect();
  assert.equal(update(), 1);
  assert.deepEqual(shadows.targets, [paw]);
});

test('A near and distant copy share geometry, but the distant copy only draws its reduced index set', () => {
  const scene = new Scene();
  const g = { camera: new PerspectiveCamera(56, 1.7, 0.025, 60), target: { height: 610 }, tier: 1 };
  const geometry = new BoxGeometry(0.17, 0.17, 0.17);
  const n = geometry.index.count;
  geometry.userData.far = geometry.index.array.slice(0, 18);
  const mug = new Mesh(geometry, new MeshBasicMaterial());
  const distant = mug.clone();
  mug.position.z = -0.81;
  distant.position.z = -8.03;
  scene.add(mug, distant);
  scene.updateMatrixWorld();
  installDetail(g, scene);
  installDetail(g, scene);
  assert.equal(geometry.index.count, n + 18);
  for (const o of [mug, distant, mug, distant]) {
    o.onBeforeRender(null, scene, g.camera, geometry);
    const near = o === mug;
    assert.equal(geometry.drawRange.start, near ? 0 : n);
    assert.equal(geometry.drawRange.count, near ? n : 18);
  }
  g.camera.position.z = -7.64;
  distant.onBeforeRender(null, scene, g.camera, geometry);
  assert.equal(geometry.drawRange.count, n);
});

test('Each compact furniture index refers to a vertex in its matching original mesh', async () => {
  const far = await inflate('distance');
  let offset = 0,
    faces = 0,
    original = 0;
  for (const library of ['furniture', 'objects']) {
    const body = await inflate(library);
    const size = body.readUInt32LE();
    const header = JSON.parse(body.subarray(4, 4 + size));
    let cursor = 4 + ((size + 3) & ~3);
    for (const [name, , , length] of header) {
      const vertices = body.readUInt32LE(cursor);
      const indices = body.readUInt32LE(cursor + 4);
      const n = far.readUInt16LE(offset);
      offset += 2;
      assert.equal(n % 3, 0);
      assert.ok(n <= indices);
      for (let i = 0; i < n; i++) {
        assert.ok(far.readUInt16LE(offset) < vertices, name + ' index overflow');
        offset += 2;
      }
      faces += (n || indices) / 3;
      original += indices / 3;
      cursor += (length + 3) & ~3;
    }
  }
  assert.equal(offset, far.length);
  assert.ok(faces > 0 && faces < original * 0.62);
});

test('Cat, person and prop frames never overlap or extend beyond the touch atlas', async () => {
  const data = await asset('overhead.webp');
  assert.equal(data.toString('ascii', 12, 16), 'VP8X');
  const w = 1 + data.readUIntLE(24, 3);
  const h = 1 + data.readUIntLE(27, 3);
  const frames = [
    [cats, 28 * 4],
    [person, 24],
    [items, 16],
    [reaching, 8],
  ];
  let previous = 0;
  for (const [region, count] of frames) {
    assert.ok(region.y >= previous);
    assert.ok(region.cols * region.w <= w);
    previous = region.y + Math.ceil(count / region.cols) * region.h;
    assert.ok(previous <= h);
  }
});

function asset(file) {
  return readFile(new URL('../src/assets/' + file, import.meta.url));
}
async function inflate(name) {
  return inflateRawSync(await asset(name + '.bin'));
}
