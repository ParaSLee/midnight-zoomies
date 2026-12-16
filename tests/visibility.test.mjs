import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { behindWall } from '../src/visibility.js';
import { clearBoom, framePhoto, inPortrait, portraitVolumes } from '../src/camera.js';
import { blocked } from '../src/occlusion.js';
import { floorAt, maps, selectMap, solids, track, trackLength } from '../src/level.js';
import { expression, faceUniforms } from '../src/expression.js';
import { Matrix4 } from 'three';
import { rng } from '../src/math.js';

test('The culler never removes geometry peeking past an edge or straddling a wall', () => {
  const w = { x: 0, z: 0, horiz: true, w: 2, d: 0.18 };
  const box = (a, b, c, d) => new Box3(new Vector3(a, 0, b), new Vector3(c, 1, d));
  const cam = { x: 0, z: 2 };
  assert.ok(behindWall(cam, box(-1, -2, 1, -1), w));
  assert.ok(!behindWall(cam, box(-1, -2, 2, -1), w));
  assert.ok(!behindWall(cam, box(-1, -2, 1, 0.1), w));
  assert.ok(!behindWall(cam, box(-1, 0.16, 1, 0.42), w));
  assert.ok(!behindWall({ x: 0, z: 0.033 }, box(-1, -2, 1, -1), w));
});

test('Every culled corner projects inside the occluder from either side of either wall axis', () => {
  const random = rng(741);
  let checked = 0;
  for (let i = 0; i < 10000; i++) {
    const horiz = i % 2 === 0;
    const w = { x: random(-5, 5), z: random(-6, 6), horiz, w: horiz ? 6 : 0.18, d: horiz ? 0.18 : 6 };
    const eye = { x: random(-8, 8), z: random(-8, 8) };
    const p = new Vector3(random(-8, 8), 0, random(-8, 8));
    const box = new Box3(p, p.clone().add(new Vector3(random(0.03, 5), 1, random(0.03, 5))));
    if (!behindWall(eye, box, w)) continue;
    for (const x of [box.min.x, box.max.x]) {
      for (const z of [box.min.z, box.max.z]) {
        const t = horiz ? (w.z - eye.z) / (z - eye.z) : (w.x - eye.x) / (x - eye.x);
        assert.ok(t > 0 && t < 1);
        const hit = horiz ? eye.x + (x - eye.x) * t - w.x : eye.z + (z - eye.z) * t - w.z;
        assert.ok(Math.abs(hit) < 3);
      }
    }
    checked++;
  }
  assert.ok(checked > 500);
});

test('The camera retracts in front of a shin and leaves the opposite view unobstructed', () => {
  const c = { x: 0, y: 0, z: 0 };
  const shin = { a: { x: 0.05, y: 0.11, z: 0.59 }, b: { x: 0.08, y: 0.52, z: 0.62 }, radius: 0.068 };
  const arm = (sn, cs) => clearBoom([shin], c, sn, cs, 1.56, 0.728, 0.25);
  assert.ok(arm(0, 1) < 0.42);
  assert.equal(arm(0, -1), 1.56);
  assert.equal(arm(1, 0), 1.56);
  c.y = 1.32;
  assert.equal(arm(0, 1), 1.56);
});

test('Gaze follows the head transform, sleeps and blinks without rotating through the socket', () => {
  const u = faceUniforms(),
    head = new Matrix4();
  const actor = { x: 0, z: 0, sit: 0, yaw: 0, recoil: 0, surprise: 0, checking: 0, mode: 'asleep', time: 0 };
  const cat = { x: 1, y: 0.02, z: 1, nap: 0 };
  const update = (t) => expression(u, actor, head, cat, t);
  update(0);
  assert.equal(u.features.value.x, 0);
  actor.sit = 1;
  actor.mode = 'chase';
  update(0.41);
  assert.ok(u.gaze.value.y < 0 && u.gaze.value.x > 0);
  head.makeRotationY(Math.PI / 4);
  update(0.42);
  assert.ok(Math.abs(u.gaze.value.x) < 1e-7);
  update(1.47 - 0.741);
  assert.equal(u.features.value.x, 0);
  head.makeRotationY(Math.PI);
  update(0.91);
  assert.equal(u.gaze.value.length(), 0);
});

test('A portrait turns past an outstretched arm and keeps the focus clear of a wall', () => {
  const cat = { x: 0, y: 0, z: 0, angle: 0 };
  const arm = { a: { x: 0.02, y: 0.1, z: 0.371 }, b: { x: 0.03, y: 0.97, z: 0.397 }, radius: 0.067 };
  const wall = { x: 0, z: -0.38, w: 2, d: 0.201, h: 3.15 };
  const game = { player: cat, owner: { x: 0, z: 0.612 }, person: { capsules: [arm] }, cats: [cat] };
  const samples = portraitVolumes(game);
  const target = { x: 0, y: 0.312, z: -0.268 };
  const q = framePhoto(target, 0, 0, 1.63, [wall], samples, cat);
  assert.ok(q.tz > target.z && q.tz < 0);
  assert.ok(!blocked(q, wall, 0.054));
  assert.ok(!inPortrait(q, samples));
  const into = { x: 0, y: 0.312, z: 1.62, tx: 0, ty: 0.31, tz: 0 };
  assert.ok(inPortrait(into, samples));
  const ray = { x: 1, y: 0.415, z: -1, tx: 1, ty: 0.42, tz: 0.64 };
  assert.equal(blocked(ray, wall, 0), true);
});

test('Photo orbits stay outside the walls and furniture on all four circuits', () => {
  let checks = 0;
  for (let map = 0; map < maps.length; map++) {
    selectMap(map);
    for (let s = 0; s < trackLength; s += 0.417) {
      const p = track(s);
      p.y = floorAt(p, 1.25, 0.117);
      for (let k = 0; k < 9; k++) {
        const angle = p.yaw + (k * Math.PI * 2) / 9;
        const reach = [1.59, 0.677, 2.691][k % 3];
        const target =
          k % 3 === 1
            ? { x: p.x + 0.24 * p.dx, y: p.y + 0.386, z: p.z + 0.24 * p.dz }
            : { ...p, y: p.y + 0.243 };
        const q = framePhoto(target, angle, 0.107, reach, solids, [], p);
        assert.ok(q.y >= 0.05 && q.y <= 2.867);
        const ob = solids.find((b) => blocked(q, b, 0.043));
        assert.ok(!ob, maps[map].name + ' / ' + s + ' / ' + ob?.name);
        checks++;
      }
    }
  }
  assert.ok(checks > 6000);
});
