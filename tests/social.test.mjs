import assert from 'node:assert/strict';
import test from 'node:test';
import { Game } from '../src/game.js';
import { coats, lineup } from '../src/coats.js';
import { aimPaw, padHit, openPath, swept, profile } from '../src/impact.js';
import { resolveActors, barrier, slideCat } from '../src/contacts.js';
import { callCompanions, greet, offering } from '../src/social.js';
import { pawAt } from '../src/gait.js';
import { track, solids } from '../src/level.js';

const dt = 1 / 90;
function setup(skin = 0, map = 0, mode = 'free') {
  const events = [];
  const g = new Game((e) => events.push(e), { classic: true });
  g.reset(mode, skin, 1, 1, map);
  function run(seconds, input = {}) {
    for (let n = Math.round(seconds / dt); n > 0; n--) g.step(dt, input);
  }
  const log = (type) => events.filter((e) => e.type === type);
  return { g, p: g.player, run, log };
}

test('The two photo cats share the start with any selected coat, without duplicating a runner', () => {
  assert.equal(coats.length, 6);
  for (let map = 0; map < 4; map++)
    for (let id = 0; id < coats.length; id++) {
      const ids = lineup(id, map, 'free');
      assert.equal(ids.length, 4);
      assert.equal(new Set(ids).size, 4);
      assert.equal(ids[0], id);
      assert.ok(ids.includes(4) && ids.includes(5));
      assert.equal(new Set(lineup(id, map, 'race')).size, 4);
    }
});

test('A swipe near spawn can strike once and the calico can chase and return the hit on every map', () => {
  for (let map = 0; map < 4; map++) {
    const { g, p, run, log } = setup(4, map);
    const q = g.cats[2];
    assert.equal(q.id, 5);
    g.tap('paw');
    run(0.035);
    assert.equal(log('slap').length, 0);
    run(0.189);
    assert.ok(q.daze > 0 && q.act.flinch > 0 && q.y > 0);
    assert.equal(log('slap').length, 1);
    assert.equal(p.claws, 1);
    assert.equal(g.score, 55);
    assert.equal(g.tasks.smash, 0);
    run(0.652);
    assert.equal(log('slap').length, 2);
    assert.equal(log('slap')[1].p, p);
    assert.ok(p.guard > 0 && p.act.flinch > 0);
    run(2);
    assert.equal(log('slap').length, 2, 'no endless counter chain');
  }
});

test('Reach chooses the near paw, tracks a crossing, and cannot hit a cat behind or a floor above', () => {
  const { g, p } = setup();
  g.cats.length = 2;
  const q = g.cats[1];
  for (const side of [-1, 1]) {
    Object.assign(q, { x: p.x + 0.32 * side, z: p.z - 0.21, angle: 0 });
    assert.equal(aimPaw(g, p).leg, side > 0 ? 1 : 0);
  }
  q.z = p.z + 0.397;
  assert.equal(aimPaw(g, p), null);
  q.z = p.z - 0.37;
  q.y = 0.74;
  assert.equal(aimPaw(g, p), null);
  const pad = { x: q.x, y: 0.217, z: q.z };
  assert.equal(padHit(p, q, pad, pad), false);
  const prev = { x: -0.27, y: 0.179, z: 0.127 },
    next = { ...prev, x: 0.26 };
  assert.ok(swept(prev, next, { x: 0, y: 0.179, z: 0.127 }) < 1e-7);
  assert.ok(swept(prev, next, { x: 0, y: 0.592, z: 0.127 }) > 0.1);
});

test('A jump or a timely sprint evades a counter. An inert black cat stops to wash its paw', () => {
  for (const move of ['jump', 'sprint', 'wash']) {
    const { g, p, run, log } = setup(move === 'wash' ? 5 : 4);
    g.tap('paw');
    run(0.421);
    if (move === 'jump') g.tap('jump');
    run(1, move === 'sprint' ? { x: 1, boost: true } : {});
    assert.equal(log('slap').length, 1, move);
    assert.equal(p.claws, 1);
    if (move === 'wash') assert.equal(log('groom').length, 1);
  }
});

test('Nearby cats turn, offer a paw and stamp at different times without answering a call', () => {
  const { g, p, run, log } = setup();
  g.tap('meow');
  run(0.55);
  assert.equal(log('meow').length, 1);
  const listening = g.cats.filter((c) => c.response?.kind === 'alert');
  assert.equal(listening.length, 2);
  assert.notEqual(listening[0].response.age, listening[1].response.age);
  assert.ok(g.cats[2].act.arch > 0.745);
  run(0.36);
  assert.equal(g.cats[1].listen, 0);
  assert.equal(g.cats[2].act.jaw, 0);
  run(0.88);
  assert.equal(log('stamp').length, 2);
  assert.equal(callCompanions(g, p), 0);
  assert.equal(log('voice').length, 0);
  run(3);
  assert.equal(log('meow').length, 1);
  assert.equal(g.owner.mode, 'asleep');
});

test('The same wall blocks hearing, aim and a swept pad, even when both cats touch it', () => {
  const { g, p } = setup();
  const q = g.cats[1];
  g.cats.length = 2;
  Object.assign(p, { x: -4.298, z: 8.5, angle: Math.PI / 2 });
  Object.assign(q, { x: -4.89, z: 8.5, angle: -Math.PI / 2 });
  const t = { x: q.x + 0.21, y: 0.327, z: q.z };
  assert.equal(callCompanions(g, p), 0);
  assert.equal(aimPaw(g, p), null);
  assert.equal(padHit(p, q, t, t), false);
  assert.equal(openPath({ ...p, y: 0.21 }, t), false);
  p.z = q.z = 4.16;
  assert.equal(callCompanions(g, p), 1);
  assert.equal(aimPaw(g, p).target, q.i);
});

test('A walking human startles a stationary cat once per encounter. Resting against a leg is gentle', () => {
  for (const nap of [0, 1]) {
    const { g, p, log } = setup();
    g.cats.length = 1;
    Object.assign(g.owner, { mode: 'home', x: 0, z: 3, sit: 1, stand: 1, yaw: 0, speed: 1.53, motion: 1.53 });
    Object.assign(p, { x: 0.13, z: 4, speed: 0, nap, napTime: nap });
    for (let i = 0; i < 44; i++) {
      g.time += dt;
      g.owner.z += 0.017;
      g.solvePerson(dt);
      p.beforeX = p.x;
      p.beforeZ = p.z;
      resolveActors(g, dt);
      g.advance(dt, p);
    }
    assert.equal(log('touch').length, 1);
    const event = log('touch')[0];
    assert.equal(event.soft, !!nap);
    assert.ok(g.owner.surprise > 0 || g.owner.recoil > 0 || nap);
    if (nap) assert.ok(p.brushTime > 0 && p.ground);
    else assert.ok(!p.ground && p.vy > 1);
  }
});

test('A fast hit beside a wall cannot push a cat through it or award the same strike twice', () => {
  const { g, p, run, log } = setup();
  g.cats.length = 2;
  const q = g.cats[1];
  Object.assign(p, { x: -3.745, z: 8.5, angle: Math.PI / 2 });
  Object.assign(q, { x: -4.275, z: 8.5, angle: -Math.PI / 2 });
  greet(q, p, 2);
  g.tap('paw');
  for (let i = 0; i < 36; i++) {
    run(dt);
    assert.ok(q.x > -4.44);
    assert.equal(barrier(q, q, solids), undefined);
  }
  assert.equal(log('slap').length, 1);
});

test('A trapped secondary probe recovers on the same side of the partition. Large steps stop at a thin wall', () => {
  const { p } = setup();
  Object.assign(p, { x: -4.275, z: 0, angle: -Math.PI / 2 });
  const q = { x: p.x, z: p.z };
  assert.equal(barrier(p, p, solids).name, '五斗柜');
  assert.ok(slideCat(q, p));
  assert.ok(q.x > -4.47);
  assert.equal(barrier(p, q, solids), undefined);
  Object.assign(p, { x: -3.66, z: 8.5, angle: Math.PI / 2 });
  const goal = { x: -5.92, z: 8.39 };
  assert.ok(slideCat(goal, p));
  assert.ok(goal.x > -4.31);
});

test('Race paw and call work in motion. Finished runners no longer react', () => {
  const { g, p, run, log } = setup(5, 0, 'race');
  run(2.74);
  const q = g.cats[1];
  q.lane = p.lane + 0.308;
  const t = track(p.s + 0.092, q.lane);
  Object.assign(q, { s: p.s + 0.092, x: t.x, z: t.z });
  g.tap('paw');
  run(0.215);
  assert.equal(log('slap').length, 1);
  assert.equal(log('slap')[0].p, q);
  q.finish = g.elapsed;
  q.guard = 0;
  g.tap('meow');
  run(1.1);
  assert.equal(log('meow').length, 1);
  assert.ok(g.cats.some((c) => c !== p && c !== q && c.response?.kind === 'alert'));
  assert.notEqual(q.response?.kind, 'alert');
});

test('A cat that raises a paw when listening can high-five once, on every map and coat', () => {
  for (let map = 0; map < 4; map++)
    for (let id = 0; id < coats.length; id++) {
      const { g, p, run, log } = setup(id, map);
      const q = g.cats[2];
      g.tap('meow');
      run(0.9);
      g.tap('paw');
      run(0.067);
      assert.equal(log('clap').length, 0);
      assert.ok(p.aim.clap && q.aim.clap);
      run(0.167);
      assert.equal(log('clap').length, 1);
      assert.equal(log('clap')[0].other, q.i);
      assert.ok(p.guard > 0 && q.guard > 0);
      assert.equal(g.score, 86);
      assert.equal(log('slap').length, 0);
      run(0.43);
      assert.equal(log('clap').length, 1);
      assert.equal(g.tasks.smash, 0);
    }
});

test('A raised paw stays reachable after a delayed touch during an outing, even while catching a laser', () => {
  for (const map of [0, 1, 2, 3]) {
    const events = [];
    const g = new Game((e) => events.push(e.type));
    g.reset('free', 5, 1, 1, map);
    const q = g.cats[2];
    g.tap('meow');
    for (let i = 0; i < 90 && !offering(q); i++) g.step(dt);
    assert.equal(offering(q), true);
    assert.ok(pawAt(q, 0).y - q.y > 0.18);
    // Wait almost a second before reacting, just as the visible cue fades.
    for (let i = 0; i < 88; i++) g.step(dt);
    assert.equal(offering(q), false);
    assert.equal(offering(q, true), true);
    g.tap('paw');
    for (let i = 0; i < 26; i++) g.step(dt);
    assert.equal(events.filter((s) => s === 'clap').length, 1);
    assert.equal(events.includes('slap'), false);
    assert.equal(q.hp, 100);
    if (map === 1) assert.equal(g.tasks.clap, 1);
  }
});

test('Snouts separate when two resting cats meet. Corrections do not create a new running stride', () => {
  const { g, p, run } = setup(4),
    q = g.cats[2];
  p.angle = 0;
  Object.assign(q, { x: p.x, z: p.z - 0.593, angle: Math.PI });
  run(0.41);
  const a = profile(p, 0, {}),
    b = profile(q, 0, {});
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= a.r + b.r);
  assert.ok(p.travel < 0.06 && q.travel < 0.06);
  assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 0.7);
});

test('A single call can produce a backwards hop, crab walk, paw wash or a flying slap', () => {
  for (const skin of [1, 3, 4, 5]) {
    const { g, p, run, log } = setup(skin === 4 ? 5 : 4);
    const q = g.cats[2];
    q.id = skin;
    const x = q.x,
      z = q.z;
    g.tap('meow');
    run(1.96);
    if (skin === 1) assert.ok(q.y > 0 && q.z < z - 0.09);
    if (skin === 3) assert.ok(q.y > 0 && q.response.kind === 'crab' && Math.abs(q.x - x) > 0.09);
    run(0.53);
    if (skin === 4) assert.ok(q.act.groom > 0.95 && log('groom').some((e) => e.p === q));
    if (skin === 5) assert.ok(log('slap').some((e) => e.p === p && e.attacker === q.i));
  }
});
