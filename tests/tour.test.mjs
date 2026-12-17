import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { newTour, offers, proceed, route, settle, station, trophy } from '../src/tour.js';
import { createBrawler } from '../tools/brawl.mjs';
import { roundTick, hit, shout } from '../src/battle.js';
import { Replay } from '../src/replay.js';
import { resumeCalls } from '../src/voices.js';

const dt = 1 / 90;
const play = (g, n, input = {}) => {
  for (let j = 0; j < n; j++) g.step(dt, input);
};
const fixture = (...picks) => {
  const s = station({ ...newTour(3, 0, 97), won: picks.length, picks });
  const events = [];
  const g = new Game((e) => events.push(e));
  g.reset('duel', 3, 1, s.level, s.map, [], 0, { tour: s, rival: s.rival, round: s.round });
  g.events = events;
  return g;
};

test('Each tour visits all arenas and four different rivals. Bad storage cannot inject a talent', () => {
  const s = { skin: 0, records: {} };
  const seen = new Set();
  for (let i = 0; i < 96; i++) {
    const run = newTour(i % 6, i % 4, i * 5034);
    const path = route(run);
    assert.equal(path[0].map, i % 4);
    assert.equal(new Set(path.map((stop) => stop.map)).size, 4);
    const rivals = new Set(path.map((stop) => stop.rival));
    assert.equal(rivals.size, 4);
    assert.equal(rivals.has(run.skin), false);
    assert.equal(path.filter((stop) => stop.opponent).length, 2);
    for (let n = 0; n < 3; n++) {
      run.won++;
      const choices = offers(run);
      assert.equal(new Set(choices.map((c) => c.id)).size, 3);
      if (!n) assert.ok(choices.some((c) => c.id === 'echo'));
      choices.forEach((c) => seen.add(c.id));
      const next = choices[i % 3];
      assert.ok(!run.picks.includes(next.id));
      run.picks.push(next.id);
    }
  }
  assert.equal(seen.size, 6);
  const corrupt = { ...newTour(0, 2, 301), won: 3, picks: ['bad', 'echo', 'echo'] };
  s.records.tour0 = { titles: -12, run: corrupt };
  assert.equal(trophy(s).run, null);
  assert.equal(trophy(s).titles, 0);
  assert.equal(proceed(s, corrupt), undefined);
  assert.equal(proceed(s, newTour(0, 0), 'mint'), undefined);
  assert.equal(proceed(s, newTour(1, 1)), undefined);
});

test('A complete four-stage run with actual controls, reloads and final replay preserves one trophy', () => {
  let settings = { skin: 3, records: {} },
    run = newTour(3, 0, 97);
  let offset = 0;
  for (let i = 0; i < 4; i++) {
    const selected = offers(run)[0]?.id;
    const stop = proceed(settings, run, selected);
    assert.equal(stop.goal, i === 3 ? 2 : 1);
    const tape = new Replay();
    const game = new Game();
    game.reset('duel', 3, 1, stop.level, stop.map, [], 0, {
      tour: stop,
      rival: stop.rival,
      round: stop.round,
    });
    resumeCalls(game.player, offset);
    const fight = createBrawler();
    for (let k = 0; k < 5500 && game.phase !== 'result'; k++) {
      const input = fight(game);
      tape.record(game, input);
      game.step(dt, input);
    }
    assert.equal(game.phase, 'result');
    assert.equal(game.rank, 1);
    const score = settle(settings, game);
    assert.equal(score.champion, i === 3);
    settings = JSON.parse(JSON.stringify(settings));
    run = trophy(settings).run;
    if (i !== 3) assert.equal(run.won, i + 1);
    if (i === 3) {
      const last = new Game();
      last.reset('duel', 3, 1, stop.level, stop.map, [], 0, {
        tour: stop,
        rival: stop.rival,
        round: stop.round,
      });
      last.replay = true;
      resumeCalls(last.player, offset);
      for (let n = 0; n < tape.size; n++) last.step(dt, tape.read(last));
      assert.equal(last.phase, 'result');
      for (const key of [
        'hp',
        'fury',
        'puff',
        'kos',
        'dealt',
        'defeats',
        'volley',
        'line',
        'speed',
        'x',
        'z',
      ])
        assert.equal(last.player[key], game.player[key], key);
    }
    offset = game.player.callPosition;
  }
  assert.equal(run, null);
  assert.equal(trophy(settings).titles, 1);
  assert.equal(trophy(settings).perfect, 1);
  assert.ok(trophy(settings).best > 90);
  assert.equal(trophy(settings, 2).titles, 0);
  assert.equal(settings.records.arena3, undefined);
});

test('A lost station can be retried with the same skills and matchup. They never cross into standard duels or LAN', () => {
  const g = fixture('save', 'echo');
  const stop = g.field.tour,
    s = { skin: 3, records: {} };
  g.cats[1].dealt = 27;
  g.elapsed = stop.limit;
  roundTick(g, dt);
  const result = settle(s, g);
  assert.equal(result.won, false);
  const next = proceed(s, trophy(s).run);
  assert.equal(next.rival, stop.rival);
  assert.deepEqual(next.run.picks, stop.run.picks);
  assert.equal(next.run.losses, 1);
  assert.equal(next.run.won, 2);
  for (const seats of [[], [3, 2]]) {
    g.reset('duel', 3, 1, 1, 2, seats, 0, seats.length ? { tour: stop } : {});
    assert.equal(g.field.goal, 3);
    assert.equal(g.field.limit, 75);
    assert.ok(!g.field.tour);
    assert.ok(g.cats.every((c) => !c.skills));
  }
});

test('Only every third call creates a shock wave. Range and dodge protection still apply', () => {
  for (const situation of ['close', 'bristling', 'far', 'dodge']) {
    const g = fixture('echo');
    const [p, q] = g.cats;
    if (situation === 'far') q.x = g.field.x + 1.75;
    if (situation === 'dodge') q.guard = 0.3;
    for (let j = 0; j < 3; j++) {
      if (j < 2) assert.equal(q.hp, 100);
      // Three responses in quick succession raise puff to the 80 threshold.
      if (situation === 'close' && j === 2) q.puff = 0;
      shout(g, p, j !== 0);
      p.callBuff = 0;
    }
    assert.equal(p.volley, 0);
    assert.equal(g.events.filter((e) => e.kind === 'echo' && e.type === 'talent').length, 1);
    assert.equal(q.hp, situation === 'close' ? 82 : situation === 'bristling' ? 87 : 100);
  }
});

test('A deliberate jump triggers one landing shock. Other cats can clear it in the air', () => {
  for (const air of [false, true]) {
    const g = fixture('stomp');
    const [p, q] = g.cats;
    g.tap('jump');
    play(g, 1);
    assert.ok(p.slamReady);
    assert.equal(q.hp, 100);
    // Put the receiver at a known height on this exact simulation tick.
    p.ground = true;
    p.y = 0;
    q.y = air ? 0.41 : 0;
    roundTick(g, dt);
    roundTick(g, dt);
    assert.equal(q.hp, air ? 100 : 84);
    assert.equal(g.events.filter((e) => e.type === 'talent').length, 1);
  }
  const g = fixture('stomp');
  g.tap('jump');
  play(g, 85);
  assert.equal(g.events.filter((e) => e.type === 'talent').length, 1);
});

test('Sprint direction, speed and recharge time all constrain a headbutt', () => {
  const g = fixture('ram');
  const [p, q] = g.cats;
  Object.assign(q, { x: p.x + 0.49, z: p.z });
  Object.assign(p, { angle: Math.PI / 2, speed: 3.25, boosting: true });
  roundTick(g, dt);
  assert.equal(q.hp, 100);
  p.angle = -Math.PI / 2;
  p.speed = 1;
  roundTick(g, dt);
  assert.equal(q.hp, 100);
  p.speed = 3.24;
  roundTick(g, dt);
  assert.equal(q.hp, 78);
  assert.equal(p.ramCD, 2);
  q.guard = 0;
  roundTick(g, dt);
  assert.equal(q.hp, 78);
});

test('Saving a life, healing on a charged hit, and perfect evasion apply only to the cat with the skill', () => {
  const g = fixture('save', 'mint');
  const [p, q] = g.cats;
  p.hp = 2;
  hit(g, q, p);
  assert.equal(p.hp, 32);
  assert.equal(p.out, 0);
  assert.equal(q.kos, 0);
  p.fury = 100;
  p.powered = true;
  hit(g, p, q);
  assert.equal(p.hp, 57);
  p.hp = 2;
  hit(g, q, p);
  assert.equal(p.hp, 0);
  assert.equal(q.kos, 1);
  const next = fixture('parry');
  next.cats[1].windup = 0.21;
  next.player.hp = 61;
  next.tap('dodge');
  play(next, 1);
  assert.equal(next.player.hp, 79);
  assert.equal(next.player.fury, 100);
});
