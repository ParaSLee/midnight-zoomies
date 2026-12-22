import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { BOX, REACH, POUNCE, GRIP, PINNED, tryMove, paired, motionFields } from '../src/moves.js';
import { hit, roundTick } from '../src/battle.js';
import { solids } from '../src/level.js';
import { snapshot, restore } from '../src/net/state.js';
import { coats } from '../src/coats.js';
import { Replay } from '../src/replay.js';

const dt = 1 / 90;
const attack = { pawHeld: true };
const forward = { ...attack, x: 1, z: 0.35 };
function duel(skin = 0, map = 0, gap = 0, seat = 0, brawl = false) {
  const log = [],
    tape = new Replay();
  const g = new Game();
  g.onEvent = (e) => {
    if (e.p) log.push({ ...e, t: g.time });
    tape.contact(g, e);
  };
  const seats = [skin, (skin + 1) % coats.length];
  if (brawl) seats.push((skin + 2) % coats.length, (skin + 3) % coats.length);
  g.reset(brawl ? 'battle' : 'duel', skin, 1, 1, map, seats, seat);
  const [c, q] = g.cats;
  if (gap) {
    const dx = (Math.sin(c.angle) * gap) / 2,
      dz = (Math.cos(c.angle) * gap) / 2;
    Object.assign(c, { x: g.field.x + dx, z: g.field.z + dz });
    Object.assign(q, { x: g.field.x - dx, z: g.field.z - dz });
  }
  return { g, c, q, log, tape };
}
function run(g, n, a = {}, b = {}) {
  for (let i = 0; i < n; i++) g.step(dt, a, [{}, b]);
}
const damage = (log) => log.filter((e) => e.type === 'damage');
const count = (log, type) => log.filter((e) => e.type === type).length;
const checkFree = (c, q) => {
  assert.equal(paired(c, q), false);
  for (const who of [c, q]) {
    assert.equal(who.grip, null);
    assert.equal(who.partner, -1);
    assert.equal(who.move, 0);
  }
};

test('Tap at arm’s length is a swipe. Neutral hold then stands and connects with alternating paws on all builds', () => {
  for (let i = 0; i < coats.length; i++) {
    const { g, c, q, log, tape } = duel(i);
    g.tap('paw');
    run(g, 17);
    assert.deepEqual(
      damage(log).map((e) => e.kind),
      ['paw']
    );
    assert.equal(q.hp, 83);
    run(g, 58, attack);
    assert.equal(c.move, BOX);
    assert.ok(c.act.stand > 0.9);
    assert.ok(c.act.left > c.act.right);
    run(g, 13, attack);
    assert.ok(c.act.right > c.act.left);
    run(g, 28);
    assert.deepEqual(
      damage(log).map((e) => e.kind),
      ['paw', 'box', 'box']
    );
    assert.equal(count(log, 'technique'), 1);
    assert.ok(tape.events.some((e) => e.type === 'damage'));
    assert.ok(c.moveCD > 0);
    assert.ok(c.stamina < 100);
    checkFree(c, q);
  }
});

test('Close the gap in one committed pounce. One charge, one actual hit and a landing', () => {
  for (let i = 0; i < coats.length; i++) {
    for (const gap of [1, 1.35, 1.75, 2.22]) {
      const { g, c, q, log, tape } = duel(i, i % 2, gap);
      g.tap('paw');
      run(g, 7);
      assert.equal(c.move, POUNCE);
      assert.ok(c.act.tuck > 0.65);
      assert.equal(c.stamina, 79);
      run(g, 20);
      assert.ok(!c.ground && c.y > 0.08 && c.act.reach > 0.56);
      assert.equal(q.hp, 100);
      run(g, 39);
      assert.deepEqual(
        damage(log).map((e) => e.kind),
        ['pounce']
      );
      assert.equal(q.hp, 72);
      assert.equal(count(log, 'spring'), 1);
      assert.equal(tape.events.length, 1);
      assert.ok(c.ground && c.moveCD > 0);
      checkFree(c, q);
    }
  }
});

test('Equal head-on pounces clash once before scoring regardless of seat, target size or approach speed', () => {
  for (let i = 0; i < coats.length; i++)
    for (const gap of [1.04, 1.38, 1.75, 2.23]) {
      const { g, c, q, log } = duel(i, i % 2, gap);
      g.tap('paw');
      g.step(dt, {}, [{}, { paw: true }]);
      run(g, 43);
      assert.equal(count(log, 'clash'), 1);
      assert.equal(c.hp, 100);
      assert.equal(q.hp, 100);
      assert.equal(c.strikeLock, q.strikeLock);
      assert.equal(c.attackCD, q.attackCD);
      checkFree(c, q);
    }
});

test('Directional hold hooks both forelimbs and kicks in three distinct beats. The guest sees the same rig', () => {
  for (let i = 0; i < coats.length; i++) {
    const { g, c, q, log, tape } = duel(i);
    run(g, 62, forward);
    assert.equal(c.move, REACH);
    assert.ok(c.act.reach > 0.4);
    run(g, 25, forward);
    assert.equal(c.move, GRIP);
    assert.equal(q.move, PINNED);
    assert.ok(Math.abs(c.act.roll) > 0.95);
    assert.ok(q.act.held > 0.96);
    assert.ok(paired(c, q));
    assert.ok(c.act.kickL > c.act.kickR);
    const guest = duel(i, 0, 0, 1).g;
    restore(guest, JSON.parse(JSON.stringify(snapshot(g))));
    assert.equal(guest.player.move, PINNED);
    assert.ok(paired(...guest.cats));
    for (const who of g.cats)
      for (const key of motionFields)
        assert.ok(Math.abs(who.act[key] - guest.cats[who.i].act[key]) < 0.0001, key);
    run(g, 14);
    assert.ok(c.act.kickR > c.act.kickL);
    run(g, 36);
    assert.deepEqual(
      damage(log).map((e) => e.kind),
      ['paw', 'kick', 'kick', 'kick']
    );
    const hits = damage(log).slice(1);
    for (let j = 1; j < hits.length; j++) assert.ok(hits[j].t - hits[j - 1].t > 0.14);
    assert.ok(q.hp < 56 && q.hp >= 46);
    assert.equal(tape.events.length, 1);
    checkFree(c, q);
  }
});

test('A pinned guest can break out at a stamina cost. An exhausted one cannot', () => {
  for (const energy of [10, 15, 98]) {
    const { g, c, q, log } = duel();
    run(g, 78, forward);
    q.stamina = energy;
    g.step(dt, {}, [{}, { dodge: true }]);
    if (energy < 15) {
      assert.ok(paired(c, q));
      assert.equal(count(log, 'sidestep'), 0);
    } else {
      assert.equal(q.stamina, energy - 15);
      assert.ok(q.evadeCD > 0 && q.guard > 0);
      assert.ok(log.some((e) => e.type === 'sidestep' && e.kind === 'escape'));
      checkFree(c, q);
      run(g, 64);
      assert.equal(damage(log).length, 1);
    }
  }
});

test('A third cat, knockout or end of round promptly releases both sides of a hold', () => {
  for (const interrupt of ['victim', 'attacker', 'ko', 'time']) {
    const { g, c, q, log } = duel(0, 0, 0, 0, true);
    run(g, 77, forward);
    assert.ok(paired(c, q));
    if (interrupt === 'ko') {
      q.hp = 2;
      run(g, 18);
      assert.ok(q.out > 0);
      assert.equal(c.kos, 1);
    } else if (interrupt === 'time') {
      g.elapsed = g.field.limit;
      roundTick(g, dt);
      assert.equal(g.phase, 'result');
    } else hit(g, g.cats[2], interrupt === 'attacker' ? c : q);
    checkFree(c, q);
    run(g, 8);
    assert.equal(count(log, 'knockout'), interrupt === 'ko' ? 1 : 0);
  }
});

test('Range, facing, groundedness, stamina, invulnerability and furniture stop an invalid grab or leap', () => {
  for (const gap of [0, 1.5]) {
    const { g, c, q } = duel(0, 0, gap);
    const attempt = () => tryMove(g, c, q, 1, -0.35, attack);
    c.holdTime = 0.6;
    c.stamina = 24;
    assert.equal(attempt(), false);
    c.stamina = 100;
    c.ground = false;
    assert.equal(attempt(), false);
    c.ground = true;
    q.guard = 0.48;
    assert.equal(attempt(), false);
    q.guard = 0;
    c.moveCD = 0.42;
    assert.equal(attempt(), false);
    c.moveCD = 0;
    c.angle += Math.PI;
    assert.equal(attempt(), false);
    c.angle -= Math.PI;
    solids.push({ x: (c.x + q.x) * 0.5, z: (c.z + q.z) * 0.5, w: 0.08, d: 0.72, h: 1.2 });
    try {
      assert.equal(attempt(), false);
    } finally {
      solids.pop();
    }
    assert.equal(attempt(), true);
  }
  const { g, c, q } = duel(0, 0, 2.63);
  assert.equal(tryMove(g, c, q, 1, -0.35, attack), false);
});

test('Sidestepping, jumping, guarding or leaving the target line after takeoff avoids a pounce', () => {
  for (const escape of [
    { dodge: true, x: 0.35, z: -1 },
    { jump: true },
    { guard: true },
    { x: 0.35, z: -1, boost: true },
  ]) {
    const { g, c, q, log } = duel(0, 0, 1.68);
    g.tap('paw');
    run(g, 13);
    assert.equal(c.move, POUNCE);
    if (escape.guard) q.guard = 0.61;
    g.step(dt, {}, [{}, escape]);
    run(g, 47, {}, escape.jump || escape.dodge ? {} : escape);
    assert.equal(q.hp, 100, JSON.stringify(escape));
    assert.ok(c.tired > 0);
    assert.equal(damage(log).length, 0);
  }
});
