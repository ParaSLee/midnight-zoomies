import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { FrameBlend } from '../src/interpolate.js';
import { FrameBudget } from '../src/performance.js';
import { bed, track } from '../src/level.js';
import { resolveActors, supportHeight, slideCat, clearReach, palmContact } from '../src/contacts.js';
import { pawCycle, strideLength } from '../src/gait.js';
import { dist, angleDiff } from '../src/math.js';

const dt = 1 / 90;
function setup(map = 0) {
  const events = [];
  const g = new Game((e) => events.push(e), { classic: true });
  g.reset('free', 0, 1, 1, map);
  return { g, c: g.player, events };
}
function place(c, x, z, angle = 0) {
  Object.assign(c, { x, beforeX: x, z, beforeZ: z, speed: 0, y: 0, angle, ground: true });
}

test('Planted paws cancel forward travel at both a walk and a full gallop', () => {
  for (const [speed, fast] of [
    [0.8, 0],
    [1.39, 0],
    [2.62, 1],
    [4.14, 1],
  ]) {
    const length = strideLength(speed);
    for (const hind of [false, true])
      for (const side of [-1, 1]) {
        let count = 0;
        for (let i = 0; i < 160; i++) {
          const p = pawCycle(i / 160, speed, hind, side, fast);
          const q = pawCycle((i + 1) / 160, speed, hind, side, fast);
          if (!p.contact || !q.contact) continue;
          count++;
          assert.equal(p.y, 0);
          assert.ok(Math.abs(q.z - p.z - length / 160) < 1e-9);
        }
        assert.ok(count >= 36);
      }
  }
});

test('A stationary cat can ride a moving vacuum without taking running steps or repeated damage', () => {
  for (let map = 0; map < 4; map++) {
    const { g, c, events } = setup(map);
    const robot = g.robots[0],
      start = { ...robot };
    Object.assign(c, { x: robot.x, z: robot.z, y: 0.297, vy: -1.5, ground: false });
    for (let i = 0; i < 155; i++) {
      g.step(dt);
      if (i > 10) {
        assert.ok(dist(c, robot) < 0.046);
        assert.equal(c.ride, 0);
        assert.equal(c.ground, true);
        assert.ok(c.y >= robot.h - 0.003);
      }
    }
    assert.ok(dist(robot, start) > 0.94);
    assert.ok(c.travel < 0.001);
    assert.equal(events.filter((e) => e.type === 'hit').length, 0);
    g.tap('jump');
    g.step(dt, { z: 1 });
    assert.equal(c.ride, -1);
    assert.ok(c.vy > 3);
  }
});

test('A landing transfers its downward impulse, a jump above a prop leaves it alone', () => {
  const { g, c, events } = setup();
  const mug = g.props.find((p) => p.kind === 'mug' && p.y === 0);
  Object.assign(c, { x: mug.x, z: mug.z, y: 0.492, vy: -3.1, ground: false, speed: 0 });
  g.physics(dt, c);
  assert.equal(mug.broken, false);
  // Cross the floor and the contact plane in the same tick.
  Object.assign(c, { y: 0.038, vy: -4.897 });
  g.physics(dt, c);
  assert.ok(mug.broken && mug.shattered);
  assert.equal(c.vy, 0);
  assert.equal(g.broken, 1);
  assert.equal(events.filter((e) => e.type === 'scatter').length, 1);
  const tin = g.props.find((p) => p.kind === 'tin' && p.y === 0);
  Object.assign(c, { x: tin.x - 0.074, z: tin.z, y: 0.034, vy: -4.9, ground: false });
  g.physics(dt, c);
  const body = g.dynamics.bodies[tin.id];
  assert.ok(body.velocity.x > 1.1 && body.velocity.y < 0);
  assert.ok(!tin.shattered);
  for (let i = 0; i < 54; i++) g.dynamics.step(dt);
  assert.ok(body.position.y > 0.025);
  assert.ok(Number.isFinite(body.quaternion.w));
});

test('Only the moving shoe on the prop side can kick it, without crediting the player', () => {
  const { g } = setup();
  const tin = g.props.find((p) => p.kind === 'tin' && p.y === 0);
  const foot = {
    height: 0.42,
    center: { x: tin.x - 0.079, y: 0.47, z: tin.z },
    previous: { x: tin.x - 0.11, z: tin.z },
  };
  const o = { stand: 1 };
  g.dynamics.feet(o, [foot], dt);
  assert.ok(!tin.broken);
  foot.height = 0.003;
  foot.center.y = 0.057;
  foot.previous.x = foot.center.x + 0.04;
  g.dynamics.feet(o, [foot], dt);
  assert.ok(!tin.broken);
  foot.previous.x = foot.center.x - 0.04;
  g.dynamics.feet(o, [foot], dt);
  assert.ok(tin.broken);
  assert.ok(g.dynamics.bodies[tin.id].velocity.x > 1);
  assert.equal(g.broken, 0);
});

test('Nose and flank contacts separate runners while an airborne cat can pass clear', () => {
  const { g, c } = setup();
  g.cats.length = 2;
  const rival = g.cats[1];
  rival.s = 0;
  rival.lane = 0;
  const pos = track(0);
  place(rival, pos.x, pos.z);
  place(c, pos.x, pos.z + 0.451);
  c.speed = 3.2;
  resolveActors(g, dt);
  assert.ok(dist(c, rival) > 0.473);
  assert.ok(c.speed < 3.2 && rival.speed > 0);
  assert.ok(c.contact > 0);
  place(c, rival.x + 0.118, rival.z);
  resolveActors(g, dt);
  assert.ok(dist(c, rival) > 0.21);
  place(c, rival.x, rival.z);
  c.y = 0.741;
  c.ground = false;
  resolveActors(g, dt);
  assert.ok(dist(c, rival) < 1e-6);
});

test('Standing legs deflect the cat, a sleeping torso supports it, and a wall stops the head', () => {
  const { g, c } = setup();
  const hip = g.person.joints[0];
  Object.assign(c, { x: hip.x, z: hip.z, y: bed.h + 0.35 });
  const height = supportHeight(g, c, bed.h);
  assert.ok(height > bed.h + 0.08 && c.onOwner);
  g.cats.length = 1;
  Object.assign(g.owner, { mode: 'chase', x: 0, z: 4, sit: 1, stand: 1, yaw: 0 });
  place(c, 0.156, 4.268);
  c.speed = 3.2;
  g.solvePerson(dt);
  assert.equal(supportHeight(g, c, 0), 0);
  assert.ok(!c.onOwner);
  const before = dist(c, g.owner);
  resolveActors(g, dt);
  assert.ok(dist(c, g.owner) > before + 0.01);
  assert.ok(g.owner.recoil > 0);
  const wall = g.opaque.find((o) => o.wall && o.z === -10.4 && o.horiz && o.x > 4);
  place(c, wall.x, wall.z + 0.213);
  const q = { x: c.x, z: c.z };
  assert.ok(slideCat(q, c));
  assert.ok(q.z > wall.z + 0.382);
});

test('Render sampling wraps turns and strides without changing physics or contact poses', () => {
  const { g, c } = setup();
  const blend = new FrameBlend();
  blend.reset(g);
  c.angle = Math.PI - 0.041;
  c.phase = 0.978;
  c.x = 0;
  const bone = g.person.bones[4];
  const prior = bone.elements[13];
  blend.capture(g);
  c.angle = -Math.PI + 0.041;
  c.phase = 0.022;
  c.x = 0.048;
  bone.elements[13] += 0.034;
  const pose = blend.sample(g, 0.5);
  assert.equal(pose.player, pose.cats[0]);
  assert.ok(Math.abs(angleDiff(pose.player.angle, Math.PI)) < 1e-7);
  assert.ok(Math.abs(pose.player.phase) < 1e-6);
  assert.ok(Math.abs(pose.person.bones[4].elements[13] - prior - 0.017) < 1e-8);
  assert.equal(pose.player.x, 0.024);
  assert.equal(c.x, 0.048);
  assert.equal(c.phase, 0.022);
  assert.ok(Math.abs(bone.elements[13] - prior - 0.034) < 1e-8);
  g.staged = true;
  assert.equal(blend.sample(g, 0.5), g);
});

test('Variable frame rates sample a constant-speed run at equal distances', () => {
  for (const fps of [30, 60, 90, 120, 144]) {
    const { g, c } = setup();
    const f = new FrameBlend();
    f.reset(g);
    let acc = 0,
      prev;
    for (let i = 0; i < fps; i++) {
      acc += 1 / fps;
      while (acc >= dt - 1e-10) {
        f.capture(g);
        c.z -= 4 * dt;
        acc -= dt;
      }
      const p = f.sample(g, acc / dt).player;
      if (i > 2) assert.ok(Math.abs(prev - p.z - 4 / fps) < 1e-8);
      prev = p.z;
    }
  }
});

test('Frame budget ignores isolated spikes, backs off on sustained load and respects the chosen preset', () => {
  for (const mobile of [false, true]) {
    const b = new FrameBudget(mobile ? 1 : 2, mobile);
    const run = (fps, seconds) => {
      for (let j = 0; j < fps * seconds; j++) b.sample(1 / fps);
    };
    const original = b.scale;
    run(60, 2);
    b.sample(2);
    b.sample(0.19);
    run(60, 1);
    assert.equal(b.penalty, 0);
    run(17, 10);
    assert.equal(b.tier, 0);
    assert.ok(b.scale < 0.69 * original);
    assert.ok(!b.set(b.preset));
    assert.ok(b.scale < 0.69 * original);
    run(60, 73);
    assert.equal(b.scale, original);
    const [w, h] = b.size(2304, 4096, 4, mobile);
    assert.ok(w * h <= (mobile ? 775000 : 2262400));
    b.set(0);
    run(120, 60);
    assert.equal(b.tier, 0);
    for (const k of b.size(0, 0, 0, true)) assert.ok(k >= 1);
  }
});

test('A severely overloaded device can recover even when every frame takes half a second', () => {
  const b = new FrameBudget(2, true);
  assert.equal(b.sample(0.7), false);
  assert.equal(b.sample(0.012), false);
  assert.equal(b.sample(1.2), false);
  assert.equal(b.sample(0.61), false);
  assert.equal(b.penalty, 0);
  assert.equal(b.sample(0.73), true);
  for (let i = 0; i < 18; i++) b.sample(0.533);
  assert.equal(b.tier, 0);
  assert.ok(b.scale < 0.6);
  assert.ok(b.size(390, 844, 3, true).every((n) => n >= 1));
});

test('A companion can knock over an object in free play without taking a player objective', () => {
  const { g, events } = setup();
  const cat = g.cats[2],
    p = g.props.find((p) => p.kind === 'tin' && p.y === 0);
  place(cat, p.x, p.z + 0.262);
  cat.speed = cat.travel = 1.63;
  g.physics(dt, cat);
  assert.ok(p.broken);
  assert.equal(p.owner, cat.i);
  g.dynamics.step(dt);
  assert.ok(g.dynamics.bodies[p.id].velocity.z < -0.42);
  assert.equal(events.find((e) => e.type === 'break' && e.prop.id === p.id).me, false);
  assert.equal(g.broken, 0);
  assert.equal(g.tasks.smash, 0);
  assert.equal(g.score, 0);
});

test('The closest cat in view stops, turns to the player, answers once, then moves again', () => {
  const { g, c, events } = setup();
  const friend = g.cats[1];
  place(c, -1.01, -4.84, 2.86);
  const start = friend.s;
  g.tap('meow');
  for (let i = 0; i < 95; i++) g.step(dt);
  const answer = events.filter((e) => e.type === 'answer');
  assert.equal(answer.length, 1);
  assert.equal(answer[0].p, friend);
  assert.ok(friend.speak > 0 && friend.listen > 0);
  // Head and shoulders now turn together. Verify the world-space gaze,
  // including the full body turn and approach to the speaker.
  const aim = Math.atan2(friend.x - c.x, friend.z - c.z);
  assert.ok(Math.abs(angleDiff(friend.angle + friend.attention, aim)) < 0.112);
  assert.ok(dist(c, friend) < 0.88);
  assert.ok(friend.s < start + 0.11);
  for (let i = 0; i < 171; i++) g.step(dt);
  assert.ok(friend.speed > 0.4 && friend.s > start + 0.4);
  assert.equal(g.owner.mode, 'asleep');
});

// The same approach plays out until the hand leaves the knee. Change only
// the player's input and check the resulting contact at simulation cadence.
test('A reaching resident tags the cat only on palm contact. The cat can still bolt, meow or nap', () => {
  for (const response of ['wait', 'run', 'meow', 'nap']) {
    const { g, c, events } = setup();
    const o = g.owner;
    g.cats.length = 1;
    place(c, 13.54, 1.82);
    g.tap('meow');
    for (let i = 0; i < 440 && o.gesture < 0.43; i++) g.step(dt);
    assert.ok(dist(c, o) < 0.69 && o.gesture > 0.4);
    assert.equal(o.mode, 'chase');
    assert.equal(palmContact(g.person, o.arm, c), false);
    assert.ok(c.lift > 0.25 && Math.abs(c.attention) > 0.43);
    let contact = false;
    g.onEvent = (e) => {
      events.push(e);
      if (e.type === 'caught') {
        contact = palmContact(g.person, o.arm, c);
        const tip = g.person.joints[o.arm === 1 ? 25 : 26];
        assert.ok(tip.y < c.y + 0.405);
        assert.ok(o.gesture > 0.61);
      }
    };
    if (response === 'meow') g.tap('meow');
    for (let i = 0; i < (response === 'nap' ? 144 : 76); i++) {
      g.step(dt, response === 'run' ? { x: -1, boost: true } : { nap: response === 'nap' });
    }
    assert.equal(events.filter((e) => e.type === 'caught').length, response === 'wait' ? 1 : 0);
    assert.equal(contact, response === 'wait');
    if (response === 'nap') assert.equal(g.evaded, 1);
    if (response === 'run') assert.ok(dist(c, o) > 1.65);
  }
});

test('A raised surface blocks the forearm but leaves the cat on top within reach', () => {
  const { g, c } = setup();
  const o = g.owner;
  g.cats.length = 1;
  place(c, 13.54, 1.82);
  g.tap('meow');
  let checked = false;
  g.onEvent = (e) => {
    if (e.type !== 'caught') return;
    const fence = { x: (o.x + c.x) / 2, z: (o.z + c.z) / 2, w: 0.13, d: 0.72, h: 1.09 };
    const partition = { ...fence, x: c.x + 0.127, w: 0.058 };
    assert.ok(clearReach(o, c, []));
    assert.ok(!clearReach(o, c, [fence]));
    assert.ok(!palmContact(g.person, o.arm, c, [partition]));
    assert.ok(palmContact(g.person, o.arm, c, []));
    assert.ok(clearReach(o, { ...c, y: 0.59 }, [{ ...fence, h: 0.59 }]));
    checked = true;
  };
  for (let i = 0; i < 490 && !checked; i++) g.step(dt);
  assert.ok(checked);
});
