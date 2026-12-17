import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { dist, clamp } from '../src/math.js';
import { desk, course, track, trackLength, maps } from '../src/level.js';
import { findTask, outingList } from '../src/outing.js';
import { createPlaymate } from '../tools/playmate.mjs';
import { snapshot, restore } from '../src/net/state.js';
import { createReplay } from '../tools/replay.mjs';
const dt = 1 / 90;
const near = (q) => {
  let d = Infinity,
    s = 0;
  for (let j = 0; j < trackLength; j += 0.04)
    if (dist(q, track(j)) < d) {
      d = dist(q, track(j));
      s = j;
    }
  return s;
};

for (const [map, profile] of maps.entries()) {
  test(profile.key + ' has four achievable objectives using ordinary inputs and no sleeping', () => {
    const log = [];
    const g = new Game((e) => log.push(e));
    g.reset('free', 0, 1, 1, map);
    const c = g.player,
      job = g.jobs[0];
    assert.equal(g.owner.mode, 'play');
    assert.equal(g.jobs, outingList[map]);
    for (const j of g.jobs) assert.ok(findTask(g, j.key));
    const tick = (input = {}) => g.step(dt, input);
    const hold = (t, input) => {
      for (let i = 0; i < 90 * t; i++) tick(input);
    };
    const stick = (q, max = 1) => {
      const d = dist(c, q),
        r = Math.min(max, 5 * d) / Math.max(0.001, d);
      return { x: (q.x - c.x) * r, z: (c.z - q.z) * r };
    };
    function walk(q, margin = 0.19, max = 1, swipe = true) {
      for (let j = 0; j < 275; j++) {
        if (dist(q, c) < margin) return;
        if (c.ground && (c.hint || j % 55 === 54)) g.tap('jump');
        const btn = stick(q, max);
        if (swipe && g.props.some((b) => !b.broken && dist(c, b) < 0.719 && b.y < c.y + 0.22))
          btn.pawHeld = true;
        tick(btn);
      }
      assert.fail('Could not reach ' + q.x + ', ' + q.z);
    }
    if (map === 1) {
      hold(0.37);
      g.tap('meow');
      hold(0.97);
      g.tap('paw');
      hold(0.58);
    }

    const play = createPlaymate();
    for (let t = 0; t < 90 * 30 && g.tasks[job.key] < job.total; t++) tick(play(g));
    assert.equal(g.tasks[job.key], job.total);
    // Follow nearby rivals, then use the circuit as a series of waypoints.
    // The player has no rail assist in this mode.
    for (let k = 0; k < 13 * 90; k++) {
      const chorus = 'chorus' in g.tasks;
      if (chorus && g.tasks.chorus < 3 && k % 130 === 0) g.tap('meow');
      if (map === 2 && g.tasks.swat < 3) {
        let q = findTask(g, 'swat');
        tick({ ...(dist(q, c) > 0.48 ? stick(q) : {}), pawHeld: true });
      } else if (chorus && g.tasks.chorus < 3) {
        const cat = findTask(g, 'chorus');
        tick(dist(cat, c) > 1.26 ? stick(cat, 0.4) : {});
      } else break;
    }
    const remote = course.remote,
      tv = near(remote),
      end = map === 1 ? near(desk) : map === 2 ? 45 : tv - 0.26;
    let lane = 0;

    for (let s = map === 2 ? Math.max(0.4, near(c) + 0.22) : 0.52; s < end; s += 0.46) {
      const q = track(s);
      let p =
        map === 2
          ? g.fish.find((b) => !b.taken && dist(b, q) < 0.84)
          : g.props.find((b) => !b.broken && b.y < 0.1 && dist(b, q) < 0.79);
      const offset = p ? -(p.x - q.x) * q.dz + (p.z - q.z) * q.dx : 0;
      lane += clamp(offset - lane, -0.39, 0.39);
      walk(track(s, lane), 0.25);
      if (map === 1 && s >= 8.23 && s < 8.69) {
        let cup = g.props.find((p) => p.kind === 'cup' && Math.abs(p.x) < 0.2);

        walk(cup, 0.16);
        hold(0.65, { pawHeld: true });
      }
      if (map === 2 && !g.tasks.ride && dist(c, findTask(g, 'ride')) < 1.7) {
        for (let t = 0; t < 4 * 90 && !g.tasks.ride; t++) {
          const r = findTask(g, 'ride');
          if (c.ground && dist(c, r) < 1.33) g.tap('jump');
          tick(stick(r));
        }
      }
      if (g.allDone) break;
    }
    if (map === 0 || map === 3) {
      walk(remote, 0.35, 0.56, false);
      hold(0.8, { pawHeld: true });
    }
    if (map === 1) {
      walk(desk, 0.08);
      hold(0.71);
    }
    if (map === 0 && !g.allDone) {
      for (let s = tv + 0.34; s < 30 && !g.allDone; s += 0.41) {
        const q = track(s);
        const target = g.props.find((b) => !b.scored && !b.broken && dist(b, q) < 0.985 && b.y < 0.15);
        walk(target || q, 0.252);
        if (!g.tasks.chorus || g.tasks.chorus < 3) g.tap('meow');
      }
    }

    assert.deepEqual(g.tasks, Object.fromEntries(g.jobs.map((j) => [j.key, j.total])));
    assert.ok(g.allDone);
    assert.equal(log.filter((e) => e.type === 'all').length, 1);
    assert.equal(log.filter((e) => e.type === 'task').length, 4);
    assert.equal(log.filter((e) => e.type === 'caught' || e.type === 'wake').length, 0);
    assert.equal(g.owner.mode, 'play');
    assert.equal(c.napTime, 0);
    const peer = new Game();
    peer.reset('free', 0, 1, 1, map);
    restore(peer, JSON.parse(JSON.stringify(snapshot(g))));
    assert.deepEqual(peer.tasks, g.tasks);
    assert.deepEqual(
      peer.props.map((b) => !!b.scored),
      g.props.map((b) => !!b.scored)
    );
    for (const j of peer.jobs) assert.equal(findTask(peer, j.key)?.scored ?? false, false);
  });
}
test('No activity rewards for an idle cat, or a shortcut through the whistle commands', () => {
  for (let map = 0; map < 4; map++) {
    const g = new Game();
    g.reset('free', 3, 1, 1, map);
    const cues = [];
    for (let j = 0; j < 16 * 90; j++) {
      g.step(dt, {});
      if (map === 3 && g.outing.round > cues.length) cues.push(g.outing.cue);
    }
    assert.equal(g.tasks[g.jobs[0].key], 0);
    if (map === 3) assert.equal(new Set(cues.slice(0, 4)).size, 4);
  }
});
test('Default race finishes at the line with no owner inspection', () => {
  const drive = createReplay(),
    log = [];
  const g = new Game((e) => log.push(e.type));
  g.reset('race', 0, 1, 1, 0);
  assert.ok(g.noOwner);
  for (let j = 0; j < 90 * 75 && g.phase !== 'result'; j++) g.step(dt, drive(g));
  assert.equal(g.phase, 'result');
  assert.equal(log.includes('wake'), false);
  assert.equal(g.wakeCount, 0);
  assert.equal(g.player.card.slept, false);
  assert.equal(g.player.card.sleepWin, false);
});
