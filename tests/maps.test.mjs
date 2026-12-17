import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { clamp, dist, angleDiff } from '../src/math.js';
import { barrier } from '../src/contacts.js';
import { standPoint } from '../src/human.js';
import { pathfind, visible } from '../src/navigation.js';
import { kinds } from '../src/rigid.js';
import {
  maps,
  recordKey,
  selectMap,
  track,
  trackLength,
  floorAt,
  touches,
  solids,
  bed,
  desk,
  rooms,
} from '../src/level.js';

const dt = 1 / 90;
const approach = (target) => {
  let best = Infinity,
    at = 0;
  for (let s = 0; s < trackLength; s += 0.04) {
    const d = dist(target, track(s));
    if (d < best) {
      best = d;
      at = s;
    }
  }
  return at;
};

test('The original save key survives the upgrade and every map, level and lap count has its own record', () => {
  const keys = new Set();
  assert.equal(recordKey({ map: 0, level: 1, laps: 1 }), 'record1_1');
  for (let map = 0; map < maps.length; map++)
    for (let level = 0; level < 3; level++)
      for (let laps = 1; laps <= 3; laps++) keys.add(recordKey({ map, level, laps }));
  assert.equal(keys.size, 36);
  const g = new Game();
  g.reset('free', 1, 1, 1, 999);
  assert.equal(g.map, 0);
});

for (const [id, profile] of maps.entries()) {
  test(profile.key + ' has continuous lanes, grounded props and a connected navigation mesh', () => {
    selectMap(id);
    const g = new Game();
    g.reset('free', 0, 1, 1, id);
    assert.equal(Math.round(trackLength), profile.metres);
    assert.ok(dist(track(0), track(trackLength)) < 1e-7);
    const high = solids.filter((o) => o.h > 0.953);
    for (const lane of [-1.126, -0.636, 0, 0.636, 1.126]) {
      let prior = track(0, lane);
      for (let s = 0; s < trackLength; s += 0.041) {
        const p = track(s, lane);
        assert.ok(dist(prior, p) < 0.128);
        for (const yaw of [-0.42, 0.42]) {
          const hit = barrier({ y: 0, nap: 0, speed: 4.5 }, p, high, p.yaw + yaw, 0.028);
          if (hit) assert.fail('Cat clips ' + hit.name + ' at ' + s);
        }
        prior = p;
      }
    }
    for (const p of g.props) {
      const r = kinds[p.kind].r;
      assert.equal(floorAt(p, 3, 0), p.y, p.kind + ' has no support');
      assert.ok(!solids.some((o) => o.h > p.y + 0.01 && touches(p, o, r - 0.001)), p.kind + ' in furniture');
      for (const q of g.props) {
        if (q.id <= p.id || Math.abs(q.y - p.y) > 0.035) continue;
        assert.ok(dist(p, q) + 0.002 >= r + kinds[q.kind].r, p.kind + ' overlaps ' + q.kind);
      }
      assert.ok(
        Math.abs(p.x - desk.x - 0.02) >= 0.355 + r || Math.abs(p.z - desk.z - 0.016) >= 0.134 + r,
        'keyboard blocked'
      );
    }
    for (const fish of g.fish) assert.ok(floorAt(fish, 3, 0.019) + 0.041 <= fish.y, 'unreachable fish');
    const start = standPoint(bed);
    for (const [x0, x1, z0, z1, name] of rooms) {
      const end = { x: (x0 + x1) * 0.5, z: (z0 + z1) * 0.5 };
      const route = pathfind(start, end);
      assert.ok(route.length, name);
      let last = start;
      for (const p of route) {
        assert.ok(visible(last, p, 0.186), 'no route to ' + name);
        last = p;
      }
      assert.ok(dist(last, end) < 3, name + ' inaccessible');
    }
  });

  test(
    profile.key + ' can be won with timed jumps and recovers from missed obstacles at both boundaries',
    () => {
      const g = new Game(undefined, { classic: true });
      for (const steering of [-1, 1, null]) {
        g.reset('race', 0, 1, 1, id);
        const c = g.player,
          clean = steering === null;
        let stuck = 0,
          best = 0;
        for (let tick = 0; tick < 90 * 70 && g.phase !== 'result'; tick++) {
          if (clean && c.ground && g.hint?.near < 0.377) g.tap('jump');
          const x = clean ? clamp((0.1 - c.lane - c.side * 0.06) * 5.9, -1, 1) : steering;
          g.step(dt, { x, boost: clean, nap: g.phase === 'inspect' });
          if (c.s > best + 0.21) {
            stuck = 0;
            best = c.s;
          }
          if (g.phase === 'playing' && ++stuck > 360) assert.fail('stalled at ' + c.s);
        }
        assert.equal(g.phase, 'result');
        assert.equal(g.sleepWin, true);
        assert.ok(g.wakeCount > 0);
        if (clean) {
          assert.equal(g.crashes, 0);
          assert.equal(g.finalRank, 1);
          assert.ok(g.jumps > 2);
        } else assert.ok(g.crashes > 0);
      }
    }
  );

  test(profile.key + ' free-roam objectives are reachable by stick and button input alone', () => {
    const events = [];
    const g = new Game((e) => events.push(e.type), { classic: true });
    g.reset('free', 0, 1, 1, id);
    const c = g.player;
    const tick = (input = {}) => g.step(dt, input);
    const wait = (seconds) => {
      for (let j = 0; j < 90 * seconds; j++) tick();
    };
    const walk = (goal, margin = 0.164) => {
      for (let i = 0; i < 375; i++) {
        const d = dist(c, goal);
        if (d < margin) return;
        if (c.ground && g.hint) g.tap('jump');
        if (c.swipe <= 0 && g.props.some((p) => !p.broken && p.y < 0.12 && dist(c, p) < 0.67)) g.tap('paw');
        tick({ x: (goal.x - c.x) / d, z: (c.z - goal.z) / d });
      }
      assert.fail('Could not reach ' + goal.x + ', ' + goal.z);
    };
    const nap = (seconds) => {
      for (let i = 0; i < seconds * 90 && !g.evaded; i++) tick({ nap: true });
    };
    const bedside = approach(bed) - 2.114,
      keyboard = approach(desk);
    let lane = 0;
    // Head toward loose objects on the way to the owner. Only the controller
    // knows about the course here. The cat stays in full free-movement mode.
    for (let s = 0.5; s < bedside; s += 0.5) {
      const q = track(s);
      const p = g.props
        .filter((b) => !b.broken && b.y < 0.1 && dist(q, b) < 0.91)
        .sort((a, b) => dist(q, a) - dist(q, b))[0];
      const offset = p ? -(p.x - q.x) * q.dz + (p.z - q.z) * q.dx : 0;
      lane += clamp(offset - lane, -0.39, 0.39);
      walk(track(s, lane), 0.228);
      if (g.owner.mode === 'chase' && dist(c, g.owner) < 4.811) nap(5);
    }
    walk(track(bedside));
    wait(0.278);
    g.tap('meow');
    wait(0.365);
    nap(16);
    for (let s = bedside + 0.29; s < keyboard; s += 0.405) walk(track(s), 0.251);
    walk(desk, 0.08);
    wait(0.7);
    assert.deepEqual(g.tasks, { smash: 5, keys: 1, wake: 1, hide: 1 });
    assert.equal(g.allDone, true);
    assert.equal(g.display, 'cat');
    assert.equal(events.filter((t) => t === 'all').length, 1);
    assert.equal(events.filter((t) => t === 'caught').length, 0);
  });

  test(
    profile.key + ' owner follows the cat out and returns to bed without sliding or turning instantly',
    () => {
      const g = new Game(undefined, { classic: true });
      g.reset('free', 0, 1, 1, id);
      const destinations = rooms.map(([a, b, c, d]) => ({ x: (a + b) / 2, z: (c + d) / 2 }));
      const start = standPoint(bed);
      const goal = destinations.sort((a, b) => dist(start, b) - dist(start, a))[0];
      const path = pathfind(start, goal);
      Object.assign(g.player, path.at(-1));
      g.cats.length = 1;
      g.wake(true);
      const o = g.owner;
      let last = { ...o },
        soles = [null, null],
        travel = 0,
        count = 0;
      for (let i = 0; i < 90 * 60 && o.mode !== 'asleep'; i++) {
        g.step(dt, { nap: true });
        if (o.stand > 0.992) {
          assert.ok(dist(last, o) / dt < 2.5);
          assert.ok(Math.abs(angleDiff(last.yaw, o.yaw)) / dt < 4.4);
          assert.ok(!solids.some((b) => b.h > 0.27 && touches(o, b, 0.163)));
          const [left, right] = g.person.feet;
          assert.ok(dist(left.center, right.center) > 0.135);
          for (const [n, f] of g.person.feet.entries()) {
            const prior = soles[n];
            if (prior && o.stand > 0.999) {
              const d = dist(f.center, prior);
              assert.ok(d < 0.126, 'Foot jumped ' + d);
              if (f.height < 0.006 && prior.h < 0.006) {
                travel += d;
                count++;
              }
            }
            soles[n] = { x: f.center.x, z: f.center.z, h: f.height };
          }
        }
        last = { x: o.x, z: o.z, yaw: o.yaw };
      }
      assert.ok(count > 500);
      assert.ok(travel / count < 0.0035, 'foot drifted while planted');
      assert.equal(g.evaded, 1);
      assert.equal(o.mode, 'asleep');
    }
  );
}
