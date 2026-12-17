import test from 'node:test';
import assert from 'node:assert/strict';
import { Replay } from '../src/replay.js';
import { resumeCalls } from '../src/voices.js';
import { createBrawler } from '../tools/brawl.mjs';
import { Ringside } from '../src/ringside.js';
import { Game } from '../src/game.js';
import { coats } from '../src/coats.js';
import { dist } from '../src/math.js';
import { arenaList, scoreBattle, leaderboard, roundSeconds, goal, roundTick } from '../src/battle.js';
import { availableModes, parseRoom } from '../src/net/room.js';
import { readInput, encodeInput, encodeEvent, decodeEvent, snapshot, restore } from '../src/net/state.js';

const dt = 1 / 90;
const wire = (value) => JSON.parse(JSON.stringify(value));
const run = (g, count, drive = {}, peer = {}) => {
  for (let j = 0; j < count && g.phase !== 'result'; j++) g.step(dt, drive, [{}, peer]);
};
function setup(mode = 'duel', map = 0, seats = [0, 3], round = 0, seat = 0) {
  const log = [];
  const g = new Game((e) => log.push(e));
  g.reset(mode, seats[0] ?? 0, 1, 1, map, seats, seat, { round });
  g.log = log;
  return g;
}
const ofType = (g, type) => g.log.filter((e) => e.type === type);

test('The main arena and duel start facing a live opponent, with no owner or intro gate', () => {
  for (const mode of ['battle', 'duel'])
    for (let map = 0; map < 4; map++) {
      const g = setup(mode, map, []);
      assert.equal(g.phase, 'playing');
      assert.equal(g.noOwner, true);
      assert.equal(g.field.name, arenaList[map].name);
      assert.equal(g.cats.length, mode === 'battle' ? 4 : 2);
      assert.equal(new Set(g.cats.map((c) => c.id)).size, g.cats.length);
      assert.equal(g.robots.length, 0);
      assert.equal(g.fish.length, 0);
      g.tap('paw');
      run(g, 18);
      assert.equal(g.cats[1].hp, 83);
      assert.equal(g.player.dealt, 17);
      assert.equal(ofType(g, 'damage').length, 1);
      assert.ok(g.player.fury > 0 && g.cats[1].puff > 0);
      assert.ok(g.cats[1].startled > 0);
      assert.equal(g.wakeCount, 0);
    }
  const roster = new Set(Array.from({ length: 5 }, (_, i) => setup('duel', 0, [], i).cats[1].id));
  assert.equal(roster.size, coats.length - 1);
});

test('Simultaneous paw contact blocks both swings without giving the host first hit', () => {
  const g = setup();
  g.tap('paw');
  run(g, 1, {}, { paw: true });
  run(g, 21);
  assert.equal(ofType(g, 'clash').length, 1);
  assert.equal(ofType(g, 'damage').length, 0);
  for (const c of g.cats) {
    assert.equal(c.hp, 100);
    assert.equal(c.fury, 19);
    assert.ok(c.clash > 0);
  }
  assert.ok(dist(...g.cats) > 0.65);
});

test('A timed evade can counter with three independent alternating pad contacts', () => {
  const g = setup();
  const arms = [];
  g.onEvent = (e) => {
    g.log.push(e);
    if (e.type === 'swipe' && e.p === g.player) arms.push(e.p.aim?.leg);
  };
  run(g, 1, {}, { paw: true });
  g.tap('dodge');
  run(g, 26);
  assert.equal(g.player.fury, 28);
  assert.equal(ofType(g, 'sidestep')[0].power, true);
  g.tap('paw');
  run(g, 100);
  assert.equal(g.player.hp, 100);
  assert.deepEqual(arms, [1, 0, 1]);
  assert.deepEqual(
    ofType(g, 'damage').map((e) => e.amount),
    [12, 12, 25]
  );
  assert.equal(g.cats[1].hp, 51);
  assert.equal(g.player.dealt, 49);
  assert.equal(g.player.flurry, 0);
  const miss = setup();
  miss.tap('dodge');
  run(miss, 1);
  assert.equal(miss.player.fury, 0);
  assert.equal(ofType(miss, 'sidestep')[0].power, false);
  miss.tap('dodge');
  run(miss, 2);
  assert.equal(ofType(miss, 'sidestep').length, 1);
});

test('Moving out of range during a flurry prevents the next hit', () => {
  const g = setup();
  run(g, 1, {}, { paw: true });
  g.tap('dodge');
  run(g, 26);
  g.tap('paw');
  for (let n = 0; n < 40 && !g.player.dealt; n++) run(g, 1);
  const q = g.cats[1];
  assert.equal(q.hp, 88);
  // A knockback from another part of the arena sends the target
  // outside the range of the remaining two swipes.
  q.x = g.field.x + g.field.radius - 0.06;
  q.z = g.field.z;
  run(g, 120);
  assert.ok(q.hp >= 76);
  assert.equal(g.player.flurry, 0);
});

test('Fury spends on contact, bristling blocks 28%, and an empty swing cannot spend rage', () => {
  for (const armored of [false, true]) {
    const g = setup('duel', 1);
    g.player.fury = 100;
    if (armored) g.cats[1].puff = 92;
    g.tap('paw');
    run(g, 14);
    const e = ofType(g, 'damage')[0];
    assert.equal(e.power, true);
    assert.equal(e.armored, armored);
    assert.equal(e.amount, armored ? 30 : 42);
    assert.equal(g.player.fury, 0);
    assert.ok(g.cats[1].vy > 0);
    assert.equal(!!g.cats[1].shielded, armored);
  }
  const g = setup();
  g.cats[1].x = g.field.x + g.field.radius - 0.08;
  g.player.fury = 100;
  g.tap('paw');
  run(g, 45);
  assert.equal(g.player.fury, 100);
  assert.ok(g.player.stamina < 90);
  assert.equal(g.cats[1].hp, 100);
});

test('KO gives one point, short recovery, and a protected spawn. Three knockouts end the game', () => {
  const g = setup();
  const [a, b] = g.cats;
  for (let i = 1; i <= goal; i++) {
    Object.assign(a, { x: g.field.x - 0.306, z: g.field.z, angle: -Math.PI / 2 });
    Object.assign(b, { x: g.field.x + 0.306, z: g.field.z, angle: Math.PI / 2, hp: 1 });
    g.tap('paw');
    run(g, 24);
    assert.equal(b.hp, 0);
    assert.ok(b.out);
    assert.equal(a.kos, i);
    assert.equal(b.defeats, i);
    if (i === goal) break;
    run(g, 197);
    assert.equal(b.hp, 100);
    assert.equal(b.out, 0);
    assert.ok(b.guard > 1 && dist(a, b) > 0.88 && dist(b, g.field) < g.field.radius);
    run(g, 129);
  }
  run(g, 117);
  assert.equal(g.phase, 'result');
  assert.equal(g.rank, 1);
  assert.equal(ofType(g, 'knockout').length, goal);
  assert.equal(ofType(g, 'result').length, 1);
  const s = { records: {} };
  const card = scoreBattle(s, g);
  assert.deepEqual(card, { wins: 1, kos: goal, games: 1, clear: 1, streak: 1 });
  assert.equal(s.records.arena0, card);
});

test('At the time limit score by knockouts then real damage, with a stable order on every screen', () => {
  const g = setup('battle', 0, [0, 1, 2, 3]);
  g.cats[0].dealt = 20;
  g.cats[1].kos = 1;
  g.cats[2].kos = 1;
  g.cats[2].dealt = 15;
  g.cats[3].dealt = 108;
  g.elapsed = roundSeconds - dt * 0.5;
  run(g, 2);
  assert.equal(g.phase, 'result');
  assert.deepEqual(
    leaderboard(g).map((c) => c.i),
    [2, 1, 3, 0]
  );
  assert.equal(g.player.card.rank, 4);
});

test('The four arenas award different advantages and cannot repeatedly pay the same touch', () => {
  const laser = setup(),
    a = laser.field;
  laser.elapsed = 0.51;
  roundTick(laser, dt);
  Object.assign(laser.player, { x: a.px, z: a.pz });
  roundTick(laser, dt);
  roundTick(laser, dt);
  assert.equal(laser.player.fury, 38);
  assert.ok(a.delay > 0);
  const garden = setup('duel', 1),
    b = garden.field;
  garden.player.hp = 60;
  roundTick(garden, dt);
  garden.player.x = b.px;
  garden.player.z = b.pz;
  for (let i = 0; i < 45; i++) roundTick(garden, dt);
  assert.equal(garden.player.hp, 64);
  Object.assign(garden.cats[1], { x: b.px, z: b.pz });
  for (let i = 0; i < 65; i++) roundTick(garden, dt);
  assert.equal(b.holder, -1);
  assert.equal(garden.player.hp, 64);
  const clean = setup('duel', 2);
  const c = clean.player;
  Object.assign(c, { x: clean.field.px, z: clean.field.pz, y: 0.122, vy: -1.52, ground: false });
  roundTick(clean, dt);
  assert.equal(c.fury, 100);
  assert.ok(c.vy > 0);
  const gym = setup('duel', 3);
  const v = gym.field,
    [server, other] = gym.cats;
  Object.assign(v, { px: v.x, pz: v.z, dx: -1, dz: 0 });
  Object.assign(server, { x: v.x - 0.381, z: v.z, angle: -Math.PI / 2, swipe: 0.266 });
  Object.assign(other, { x: v.x + 0.61, z: v.z, hp: 10 });
  roundTick(gym, dt);
  assert.equal(v.last, 0);
  for (let i = 0; i < 11; i++) roundTick(gym, dt);
  assert.equal(other.hp, 0);
  assert.equal(server.kos, 1);
  assert.equal(server.dealt, 10);
  assert.equal(ofType(gym, 'damage')[0].kind, 'ball');
});

test('Arena host validates the mode and lets the third entrant join a brawl instead of a duel', () => {
  const members = [0, 1, 2].map((id) => ({ id, online: true, skin: id + 1 }));
  const config = { mode: 'duel', map: 0, level: 1, laps: 1 };
  assert.throws(() => parseRoom({ members, config }, 1));
  assert.equal(parseRoom({ members: members.slice(0, 2), config }, 1).config.mode, 'duel');
  assert.equal(
    availableModes(3).some((m) => m[0] === 'duel'),
    false
  );
  assert.equal(parseRoom({ members, config: { ...config, mode: 'battle' } }, 1).config.mode, 'battle');
  const held = { meowHeld: true, pawHeld: true, chatterHeld: true, voice: 96, z: 0.322 };
  const tap = { meow: true, chatter: true, dodge: true, paw: true };
  const encoded = encodeInput(held, tap);
  const buttons = readInput(encoded, null);
  for (const k of Object.keys({ ...held, ...tap })) assert.equal(buttons[k], held[k] ?? tap[k]);
  assert.equal(readInput(encodeInput({ voice: 97 }, {})).voice, 0);
});

test('Rival AI, all meters, arena devices and voice indices round-trip through a dropped-frame recovery', () => {
  for (let map = 0; map < 4; map++) {
    const host = setup('battle', map, [2, 3], 9);
    const guest = setup('battle', map, [2, 3], 9, 1);
    run(host, 201, { meowHeld: true, pawHeld: true }, { chatterHeld: true, pawHeld: true });
    restore(guest, wire(snapshot(host)));
    assert.equal(guest.player.i, 1);
    assert.deepEqual(
      host.cats.map((c) => c.id),
      guest.cats.map((c) => c.id)
    );
    for (const q of guest.cats) {
      for (const key of [
        'hp',
        'kos',
        'dealt',
        'fury',
        'fluff',
        'puff',
        'speak',
        'line',
        'flurry',
        'clash',
        'windup',
      ])
        assert.ok(Math.abs(q[key] - host.cats[q.i][key]) < 0.00011, key);
    }
    assert.ok(Math.abs(guest.field.px - host.field.px) < 0.00011);
    for (const e of host.log.filter((e) => ['clash', 'flurry', 'damage', 'meow'].includes(e.type))) {
      const copy = decodeEvent(guest, wire(encodeEvent(host, e)));
      assert.equal(copy.type, e.type);
      assert.equal(copy.p.i, e.p.i);
      assert.equal(copy.line, e.line);
    }
  }
});

test('A replay reproduces the players, voices, damage and winner from controls alone', () => {
  for (const mode of ['duel', 'battle']) {
    const tape = new Replay();
    const events = [];
    const makeMatch = () => {
      const g = new Game();
      g.onEvent = (e) => {
        events.push([g.elapsed, e.type, e.attacker, e.p?.i, e.amount, e.line]);
        if (!g.replay) tape.contact(g, e);
      };
      g.reset(mode, 3, 1, 1, 3, [], 0, { round: 2, rival: 4 });
      resumeCalls(g.player, 17);
      return g;
    };
    const outcome = (g) =>
      g.cats.map((c) => [c.id, c.hp, c.dealt, c.defeats, c.kos, c.line, c.x, c.z, c.fury, c.puff]);
    const game = makeMatch(),
      fight = createBrawler();
    if (mode === 'duel') assert.equal(game.cats[1].id, 4);
    for (let j = 0; j < 90 * (roundSeconds + 2) && game.phase !== 'result'; j++) {
      const input = fight(game);
      if (j === 165) game.tap('dodge');
      if (j === 276) {
        game.tap('meow');
        input.voice = 83;
      }
      tape.record(game, input);
      game.step(dt, input);
    }
    assert.equal(game.phase, 'result');
    assert.ok(tape.runs.some((r) => r.z));
    assert.ok(tape.runs.some((r) => r.bits & (1 << 18)));
    assert.ok(tape.events.length);
    assert.ok(events.some((e) => e[1] === 'meow'));
    const cinema = new Ringside(tape.events);
    assert.ok(cinema.cuts.some((cut) => cinema.rate(cut.t) < 0.78));
    const order = events.splice(0);
    const replay = makeMatch();
    tape.rewind();
    replay.replay = true;
    for (let j = 0; j < tape.size; j++) replay.step(dt, tape.read(replay));
    assert.deepEqual(events, order);
    assert.deepEqual(outcome(replay), outcome(game));
    assert.equal(replay.elapsed, game.elapsed);
    assert.equal(replay.phase, 'result');
    assert.equal(tape.read(replay), null);
  }
});

test('A scorecard link carries a reproducible local challenge and only accepts valid match parameters', async () => {
  const { matchLink, readChallenge, target, surpassed } = await import('../src/challenge.js');
  for (const mode of ['battle', 'duel'])
    for (let map = 0; map < 4; map++) {
      const g = setup(mode, map, [], 233);
      g.elapsed = 21.57;
      g.player.kos = map;
      const url = new URL(matchLink(g));
      assert.equal(url.host, 'paraslee.github.io');
      const mission = readChallenge(url.searchParams.get('fight'));
      assert.deepEqual(
        mission.ids,
        g.cats.map((c) => c.id)
      );
      assert.equal(mission.mode, g.mode);
      assert.equal(mission.round, g.field.round);
      assert.equal(mission.map, g.map);
      assert.equal(surpassed(g, mission), false);
      assert.ok(target(mission).includes(String(Math.min(3, map + 1))));
      if (g.player.kos < 3) g.player.kos++;
      else g.elapsed -= 0.26;
      assert.equal(surpassed(g, mission), true);
    }
  for (const input of [
    '4.1.0.5.1.0.5.0.450',
    '4.0.0.0.1.0.3.1.450',
    '4.1.1.4.2.9999999.5.1.450',
    '4.0.0.0.0.0.1.4.6800',
    '4.0.0.0.0.0.1.3.9000',
    '?fight=1.2.3.4',
    '<svg>',
    undefined,
  ])
    assert.equal(readChallenge(input), undefined);
});
