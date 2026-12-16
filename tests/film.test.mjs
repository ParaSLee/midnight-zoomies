import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { Film } from '../src/film.js';
import { blocked } from '../src/occlusion.js';
import { maps, solids } from '../src/level.js';
import { Replay } from '../src/replay.js';
import { createReplay } from '../tools/replay.mjs';

test('Sightline tests ignore furniture below a camera ray and anything behind the runner', () => {
  const eye = { x: 2, y: 0.85, z: 0, tx: 2, ty: 0.35, tz: -3 };
  const shelf = { x: 2, z: -1, w: 0.32, d: 0.68, h: 1.1 };
  assert.equal(blocked(eye, shelf), true);
  assert.equal(blocked(eye, { ...shelf, h: 0.316 }), false);
  assert.equal(blocked(eye, { ...shelf, x: 3 }), false);
  assert.equal(blocked(eye, { ...shelf, z: -5 }), false);
  const still = new Film([]);
  assert.equal(still.at(0, {}), null);
  assert.equal(still.rate(0), 1);
});

for (const [id, map] of maps.entries())
  test(map.name + ' keeps the film camera clear at full physics cadence', () => {
    const g = new Game(),
      tape = new Replay(),
      drive = createReplay();
    const ticks = [];
    g.reset('race', 0, 1, 1, id);
    for (let k = 0; k < 5400 && g.phase !== 'result'; k++) {
      if (g.phase === 'playing') {
        const { x, y, z, jump } = g.player;
        ticks.push({ x, y, z, jump, t: g.elapsed });
      }
      const input = drive(g);
      tape.record(g, input);
      g.step(1 / 90, input);
    }
    assert.equal(g.phase, 'result');
    const film = new Film(tape.route);
    assert.ok(film.slow.length >= 1);
    assert.ok(new Set(film.shots.map((s) => s.lens?.name)).size >= 5);
    let previous,
      shot,
      time = 0,
      coverage = 0;
    for (const p of ticks) {
      const rate = film.rate(p.t);
      assert.ok(rate > 0.4 && rate <= 1);
      time += 1 / 90 / rate;
      const q = film.at(p.t, p);
      if (!q) continue;
      coverage++;
      assert.ok(q.y > 0.075 && q.y < 2.85);
      assert.ok(Math.abs(q.ty - p.y) < 0.33);
      assert.ok(Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) > 0.88);
      if (shot === q.shot)
        assert.ok(Math.hypot(q.x - previous.x, q.y - previous.y, q.z - previous.z) < 0.213);
      for (const ob of solids)
        if (blocked(q, ob, 0.012)) assert.fail('camera crossed ' + ob.name + ' at ' + p.t);
      previous = { x: q.x, y: q.y, z: q.z };
      shot = q.shot;
    }
    assert.ok(coverage > ticks.length * 0.73);
    assert.ok(time > g.elapsed + 0.31 && time < g.elapsed * 1.34);
    assert.equal(tape.position, 0);
    tape.clear();
    assert.equal(tape.route.length, 0);
  });
