import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, taskList, difficulty } from '../src/game.js';
import { solids, track, trackLength, touches, breakables, desk, bounds, rooms } from '../src/level.js';
import { pathfind, visible } from '../src/navigation.js';
import { rng, dist } from '../src/math.js';
import { createReplay } from '../tools/replay.mjs';

const dt = 1 / 90;
function setup(mode = 'race', ...args) {
  const events = [];
  const game = new Game((e) => events.push(e), { classic: true });
  game.reset(mode, ...args);
  const filter = (type) => events.filter((e) => e.type === type);
  const run = (seconds, read = {}) => {
    for (let i = 0; i < Math.round(seconds * 90); i++) {
      if (game.phase === 'result') break;
      game.step(dt, typeof read === 'function' ? read(game) : read);
    }
  };
  return { game, filter, run };
}

test('All lanes form a continuous loop through the doors with wall clearance', () => {
  const high = solids.filter((o) => o.h >= 1.19);
  assert.ok(dist(track(0), track(trackLength)) < 1e-6);
  for (const lane of [-1.126, -0.64, 0, 0.64, 1.126]) {
    let previous = track(0, lane);
    for (let s = 0; s < trackLength; s += 0.025) {
      const p = track(s, lane);
      assert.ok(dist(p, previous) < 0.06, 'Gap in the race path');
      assert.ok(Math.abs(Math.hypot(p.dx, p.dz) - 1) < 1e-6);
      assert.equal(
        high.some((o) => touches(p, o, 0.107)),
        false,
        'Route hits a wall at ' + s
      );
      previous = p;
    }
  }
});

test('Countdown and pause freeze the clock, actions and competitors', () => {
  const { game, filter, run } = setup();
  game.tap('jump');
  run(2.5, { boost: true, x: 1 });
  assert.equal(game.elapsed, 0);
  assert.equal(game.player.s, 0);
  assert.deepEqual(
    filter('count').map((e) => e.digit),
    [3, 2, 1]
  );
  run(0.4);
  assert.equal(game.phase, 'playing');
  assert.equal(filter('go').length, 1);
  assert.equal(game.jumps, 0);
  game.paused = true;
  const before = JSON.stringify(game);
  game.tap('meow');
  game.tap('jump');
  run(4.5, { boost: true, x: 1 });
  assert.equal(JSON.stringify(game), before);
  game.paused = false;
  run(0.32, { boost: true, x: 1 });
  assert.ok(game.player.lane > 0.2);
  assert.ok(game.player.stamina < 100);
  game.tap('jump');
  run(0.28);
  game.tap('jump');
  run(0.1);
  assert.equal(game.jumps, 1);
  assert.ok(game.player.y > 0.9);
  run(0.55);
  assert.equal(game.player.ground, true);
});

test('A normal input replay can win, dodge the hazards, wake the owner, type and feign sleep', () => {
  const { game, filter, run } = setup();
  run(40, createReplay());
  const stats = game.summary();
  assert.equal(game.phase, 'result');
  assert.equal(stats.rank, 1);
  assert.equal(stats.sleepWin, true);
  assert.equal(stats.stars, 5);
  assert.equal(stats.crashes, 0);
  assert.ok(stats.time > 12 && stats.time < 22);
  assert.ok(stats.broken >= 5 && stats.fish >= 8 && stats.jumps >= 5);
  assert.ok(stats.over > 0 && stats.maxCombo > 3);
  for (const event of [
    'jump',
    'pass',
    'meow',
    'swipe',
    'wake',
    'tease',
    'keyboard',
    'finish',
    'trick',
    'result',
    'frenzy',
  ]) {
    assert.ok(filter(event).length > 0, event + ' was never triggered');
  }
  assert.equal(filter('result').length, 1);
  assert.deepEqual(filter('result')[0].stats, stats);
  const time = game.elapsed;
  game.step(dt, { boost: true });
  assert.equal(game.elapsed, time);
  assert.equal(new Set(game.cats.map((c) => c.id)).size, 4);
});

test('Ignoring obstacles causes a stumble and automatic recovery. Sleeping has a separate deadline', () => {
  const { game, filter, run } = setup();
  run(45);
  const failed = game.summary();
  assert.equal(game.phase, 'result');
  assert.ok(failed.crashes > 0);
  assert.equal(failed.sleepWin, false);
  assert.equal(filter('caught').length, 1);
  game.reset('race');
  run(45, (g) => ({ nap: g.inspectTime > 1.1 }));
  const won = game.summary();
  assert.equal(won.rank, failed.rank);
  assert.equal(won.time, failed.time);
  assert.equal(won.sleepWin, true);
  assert.equal(won.score - failed.score, 240);
  assert.equal(filter('trick').length, 1);
});

test('The three-lap race restores pickups, records split times and inspects only once', () => {
  const { game, filter, run } = setup('race', 3, 3, 0);
  run(128, { nap: true, boost: true });
  assert.equal(game.phase, 'result');
  assert.equal(game.lap, 3);
  assert.equal(game.player.id, 3);
  assert.deepEqual(
    filter('lap').map((e) => e.lap),
    [2, 3]
  );
  assert.equal(game.lapTimes.length, 3);
  assert.ok(Math.abs(game.lapTimes.reduce((a, b) => a + b) - game.elapsed) < 1e-6);
  assert.equal(filter('resetProps').length, 2);
  assert.equal(filter('finish').length, 1);
  assert.equal(filter('trick').length, 1);
  assert.ok(game.fishCount > 15 && game.broken > 8);
  game.reset('free');
  assert.ok(game.props.every((p) => !p.broken) && game.fish.every((f) => !f.taken));
  assert.equal(game.player.stamina, 100);
  assert.equal(game.score, 0);
  assert.equal(game.combo, 0);
  assert.equal(game.owner.mode, 'asleep');
});

test('Edge steering and changing inputs finish safely for each opponent difficulty and coat', () => {
  const rand = rng(417);
  const g = new Game();
  const high = solids.filter((o) => o.h >= 1.19);
  for (let i = 0; i < 18; i++) {
    g.reset('race', i % 4, 1, i % difficulty.length);
    let input = {},
      stuck = 0,
      prev = 0;
    for (let j = 0; j < 9000 && g.phase !== 'result'; j++) {
      if (j % 43 === 0) input = { x: rand(-1, 1), boost: rand() < 0.82, brake: rand() < 0.13 };
      if (i % 4 === 1) input = { x: -1, boost: true };
      if (i % 4 === 2) input = { x: 1 };
      if (j % 46 === 0 && rand() < 0.58) g.tap('jump');
      g.step(dt, input);
      if (g.phase !== 'playing') continue;
      let p = g.player;
      assert.ok(Number.isFinite(p.x + p.y + p.z));
      assert.ok(p.y >= 0 && p.stamina >= 0 && p.stamina <= 100);
      assert.ok(p.s >= prev && Math.abs(p.lane) <= 1.126);
      assert.ok(g.rank >= 1 && g.rank <= 4);
      stuck = p.s === prev ? stuck + 1 : 0;
      prev = p.s;
      assert.ok(stuck < 270, 'Player stayed blocked for 3 seconds');
      assert.equal(
        high.some((b) => touches(p, b, 0.09)),
        false
      );
    }
    assert.equal(g.phase, 'result');
  }
});

test('The owner can walk from the bedroom to each room without crossing a wall', () => {
  const start = { x: 13.68, z: 1.99 };
  const destinations = [
    [0, 5],
    [-4, -6],
    [7.76, -7.5],
    [6.3, -4],
    [10, -2],
    [13.4, 4.61],
    [4, 8],
    [13.9, 3],
    [-7.32, -6.59],
    [-7.42, 0.72],
    [-7.31, 4.13],
  ];
  assert.ok(destinations.length >= rooms.length);
  for (const [x, z] of destinations) {
    const goal = { x, z };
    const path = pathfind(start, goal);
    assert.ok(path.length);
    let from = start;
    for (const point of path) {
      assert.ok(visible(from, point, 0.19));
      assert.ok(
        point.x > bounds.xmin && point.x < bounds.xmax && point.z > bounds.zmin && point.z < bounds.zmax
      );
      from = point;
    }
    assert.ok(dist(from, goal) < 1.31);
  }
});

test('All free-roam tasks can be completed by moving, jumping, meowing and sleeping', () => {
  const { game, filter, run } = setup('free');
  const p = game.player;
  // Use the same camera-relative axes as the touch stick. No teleports or forced events.
  function walkTo(x, z, jump = false) {
    const goal = { x, z };
    for (let k = 0; k < 560; k++) {
      const d = dist(p, goal);
      if (d <= 0.128) break;
      if (jump && game.hint && p.ground) game.tap('jump');
      game.step(dt, { x: (x - p.x) / d, z: (p.z - z) / d });
    }
    run(0.4);
    assert.ok(dist(p, goal) < 0.24, 'Could not reach ' + x + ', ' + z);
  }
  for (const [x, z] of [
    [0.25, 1.39],
    [1.51, -0.5],
    [1.62, -2.2],
    [1.8, -6.35],
    [2.63, -8.4],
    [3.29, -7.57],
    [4.87, -7.12],
    [7.21, -7.47],
    [11.09, -8.05],
    [13.37, -6.27],
    [12.62, -2.11],
    [12.84, -1.72],
  ])
    walkTo(x, z);
  game.tap('meow');
  run(1.18);
  run(4, { nap: true });
  assert.equal(game.evaded, 1);
  assert.equal(filter('caught').length, 0);
  walkTo(13.29, 0.21, true);
  walkTo(13.45, 2.75);
  walkTo(desk.x, desk.z, true);
  run(1);
  assert.equal(game.display, 'cat');
  assert.equal(game.allDone, true);
  assert.equal(game.phase, 'playing');
  for (const t of taskList) assert.equal(game.tasks[t.key], t.total);
  assert.equal(filter('all').length, 1);
  assert.equal(filter('task').length, 4);
  assert.ok(game.broken >= 5);
  assert.equal(filter('wake').length, 1);
  assert.ok(filter('tease').length > 0);
});

test('Free-roam wall collision, camera recenter, sprint recovery and capture are effective', () => {
  const { game, filter, run } = setup('free');
  game.orbit(Math.PI / 2, 0.22);
  run(3.9, { z: 1, boost: true });
  assert.ok(game.player.x > 4 && game.player.x < 5.3);
  assert.ok(game.player.boostLock > 0);
  game.tap('center');
  assert.equal(game.pitch, 0);
  assert.equal(game.cameraYaw, game.player.angle);
  run(6);
  assert.equal(game.player.stamina, 100);
  game.reset('free');
  Object.assign(game.player, { x: 13.54, z: 1.82 });
  game.tap('meow');
  run(6);
  assert.equal(filter('wake').length, 1);
  assert.equal(filter('caught').length, 1);
  assert.equal(game.tasks.hide, 0);
  assert.equal(game.score >= 0, true);
});

test('Claw interaction toggles the TV, rolls a can and only scores once per broken prop', () => {
  const { game, filter, run } = setup('free');
  Object.assign(game.player, { x: 0.09, z: -3.7, y: 0.39 });
  game.tap('paw');
  run(0.5);
  assert.equal(game.tv, true);
  game.tap('paw');
  run(0.5);
  assert.equal(game.tv, true);
  game.tap('paw');
  run(0.4);
  assert.equal(game.tv, false);
  assert.deepEqual(
    filter('tv').map((e) => e.on),
    [true, false]
  );
  game.reset('free');
  const tin = game.props.find((p) => p.kind === 'tin');
  Object.assign(game.player, { x: tin.x, z: tin.z + 0.47 });
  const target = game.props.find((p) => p !== tin && p.kind === 'tin' && dist(p, tin) < 1.3);
  assert.ok(target);
  game.tap('paw');
  run(0.14);
  assert.equal(tin.broken, true);
  assert.equal(game.rolling.length, 1);
  assert.equal(game.broken, 1);
  run(0.62);
  assert.equal(target.broken, true);
  assert.equal(filter('chain').length, 1);
  game.tap('paw');
  run(5);
  assert.equal(game.rolling.length, 0);
  assert.equal(game.broken, 2);
  assert.equal(game.props.filter((p) => p.broken).length, 2);
  assert.equal(
    breakables.some((p) => p.broken),
    false
  );
});

test('Replaying recorded input reproduces all results without mutating the first race', async () => {
  const { Replay } = await import('../src/replay.js');
  const tape = new Replay();
  const drive = createReplay();
  const { game } = setup();
  const ticks = [];
  for (let i = 0; i < 3600 && game.phase !== 'result'; i++) {
    const input = drive(game);
    tape.record(game, input);
    game.step(dt, input);
    ticks.push([game.rank, game.player.s, game.player.y, game.score, game.crashes, game.owner.mode]);
  }
  const stats = game.summary();
  assert.equal(game.phase, 'result');
  assert.ok(tape.runs.length < tape.size);
  assert.equal(tape.size, ticks.length);
  for (let i = 0; i < 2; i++) {
    tape.rewind();
    const clone = new Game(undefined, { classic: true });
    clone.reset('race');
    clone.replay = true;
    for (let j = 0; j < tape.size; j++) {
      clone.step(dt, tape.read(clone));
      assert.deepEqual(
        [clone.rank, clone.player.s, clone.player.y, clone.score, clone.crashes, clone.owner.mode],
        ticks[j]
      );
    }
    assert.deepEqual(clone.summary(), stats);
    assert.equal(clone.phase, 'result');
    assert.equal(tape.read(clone), null);
  }
  tape.clear();
  assert.equal(tape.size, 0);
});

test('The orange cat can wake the sleeping owner, evade pursuit, and finish the tasks with normal controls', async () => {
  const { createRoam } = await import('../tools/roam.mjs');
  const { game, filter, run } = setup('free', 1);
  const drive = createRoam();
  const states = new Set();
  run(25, (g) => {
    states.add(g.owner.mode);
    return drive(g);
  });
  assert.equal(game.allDone, true);
  assert.equal(game.evaded, 1);
  assert.equal(game.wakeCount, 1);
  assert.equal(filter('caught').length, 0);
  assert.ok(filter('meow').length > 0);
  assert.ok(filter('tease').length > 0);
  assert.ok(filter('keyboard').length > 0);
  assert.equal(filter('all').length, 1);
  assert.deepEqual([...states], ['asleep', 'rise', 'stand', 'chase', 'home', 'return', 'rest']);
  assert.equal(game.owner.mode, 'asleep');
  assert.equal(game.owner.fooled, false);
  assert.equal(game.room, '书房');
});
