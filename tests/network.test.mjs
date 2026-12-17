import assert from 'node:assert/strict';
import test from 'node:test';
import { Game } from '../src/game.js';
import { FrameBlend } from '../src/interpolate.js';
import { addMember, changeCat, parseRoom } from '../src/net/room.js';
import { encodeEvent, decodeEvent, readInput, encodeInput, snapshot, restore } from '../src/net/state.js';
import { writeCode, readCode } from '../src/net/peer.js';
import { trackLength, track } from '../src/level.js';

const dt = 1 / 90;
const wire = (p) => JSON.parse(JSON.stringify(p));
const close = (a, b, m = 0.00006) => assert.ok(Math.abs(a - b) < m, a + ' and ' + b + ' diverged');
function pair(mode = 'free', map = 0, ids = [4, 5], seat = 1, laps = 1) {
  const events = [];
  const a = new Game((e) => events.push(e)),
    b = new Game();
  for (const [g, i] of [
    [a, 0],
    [b, seat],
  ])
    g.reset(mode, ids[0], laps, 1, map, ids, i, { classic: true });
  return { a, b, events, sync: () => restore(b, wire(snapshot(a))) };
}

test('Room seats are unique, ordered by connection slot and independent of coat indices', () => {
  const m = [];
  for (const [id, skin] of [
    [0, 5],
    [3, 5],
    [2, 4],
  ])
    addMember(m, id, skin);
  assert.equal(addMember(m, -1, 5), undefined);
  assert.equal(addMember(m, 4, 0), undefined);
  assert.deepEqual(
    m.map((x) => [x.id, x.skin]),
    [
      [0, 5],
      [2, 4],
      [3, 0],
    ]
  );
  assert.equal(changeCat(m, 3, 4), false);
  assert.equal(changeCat(m, 3, 2), true);
  m[1].online = false;
  addMember(m, 2, 3);
  assert.equal(m[1].skin, 4);
  const room = { members: m, config: { mode: 'race', level: 1, map: 2, laps: 1 } };
  assert.deepEqual(parseRoom(wire(room), 3), room);
  for (const bad of [
    { members: [...m, m[1]] },
    { members: [m[1]] },
    { config: { ...room.config, map: 9 } },
    { config: { ...room.config, laps: '1' } },
  ])
    assert.throws(() => parseRoom({ ...room, ...bad }, 2));
  assert.throws(() => parseRoom(room, 1));
  const { a, b } = pair('race', 2, [5, 4, 2], 2);
  assert.equal(b.player.id, 2);
  assert.equal(a.player.id, 5);
  assert.deepEqual(
    a.cats.map((c) => c.id),
    b.cats.map((c) => c.id)
  );
  assert.ok(a.cats[3].human === false);
});

test('Inputs carry independent camera axes and stack taps before the next host tick', () => {
  const move = encodeInput({ x: 2, z: 0.347, boost: true, nap: true }, { jump: true }, Math.PI * 3);
  const held = readInput(wire(move));
  const next = readInput(encodeInput({ x: -0.6, z: 0.8 }, { paw: true, meow: true }), held);
  assert.ok(held.nap && held.boost && held.jump && !held.paw);
  assert.equal(held.x, 1);
  close(Math.abs(held.yaw), Math.PI);
  assert.ok(next.jump && next.paw && next.meow && !next.nap && !next.boost);
  assert.deepEqual(readInput({ x: 100 }), {});
  assert.deepEqual(readInput([NaN, 0, 0, 0]), {});
  assert.equal(readInput([-999, 0, 0, 90]).x, -1);
  assert.equal(readInput([-999, 0, 0, 90]).yaw, Math.PI);
  const { a, b, sync } = pair();
  b.cameraYaw = Math.PI / 2;
  b.pitch = 0.311;
  const x = a.cats[1].x;
  for (let i = 0; i < 38; i++) a.step(dt, {}, [null, { yaw: b.cameraYaw, z: 1, jump: !i }]);
  assert.ok(a.cats[1].x < x - 0.39 && a.cats[1].y > 0.21);
  assert.equal(a.player.x, -0.13);
  sync();
  assert.equal(b.cameraYaw, Math.PI / 2);
  assert.equal(b.pitch, 0.311);
  assert.equal(b.player.i, 1);
  close(b.player.x, a.cats[1].x);
  close(b.player.y, a.cats[1].y);
  assert.equal(b.player.ride, -1);
});

test('A guest can swat the host, elicit a response and share the household score', () => {
  const { a, b, events, sync } = pair();
  const other = a.runners[1];
  Object.assign(other, { x: a.player.x + 0.12, z: a.player.z - 0.434, angle: Math.PI });
  Object.assign(a.cats[2], { x: 0.98, z: a.player.z - 1.51 });
  for (let i = 0; i < 23; i++) a.step(dt, {}, [null, { paw: !i }]);
  const hits = events.filter((e) => e.type === 'slap');
  assert.equal(hits.length, 1);
  assert.equal(hits[0].attacker, other.i);
  assert.equal(hits[0].p, a.player);
  assert.equal(a.player.card, other.card);
  sync();
  assert.ok(b.score >= 55);
  assert.equal(b.score, a.score);
  const event = decodeEvent(b, wire(encodeEvent(a, hits[0])));
  assert.equal(event.p, b.cats[0]);
  assert.ok(b.cats[0].act.flinch > 0);
  for (let i = 0; i < 250; i++) a.step(dt, {}, [null, { meow: i === 118 }]);
  assert.ok(events.some((e) => e.type === 'answer' && e.p === a.player));
  assert.equal(a.cards.length, 1);
  a.objective('keys');
  sync();
  assert.equal(b.tasks.keys, 1);
});

test('A complete snapshot repairs moved props, fish, props reset, actor pose and guest interpolation', () => {
  const { a, b, sync } = pair('free', 1, [4, 5, 1]);
  const blend = new FrameBlend();
  blend.reset(b);
  const p = a.props[0],
    body = a.dynamics.bodies[0];
  a.dynamics.activate(p, a.cats[1], true, 0.412);
  body.velocity.set(1.4, 1.254, 0.27);
  body.angularVelocity.set(1.26, 0.78, -1.62);
  a.fish[2].taken = true;
  for (let i = 0; i < 26; i++) a.step(dt, {}, [null, { z: 1 }]);
  sync();
  const copy = b.dynamics.bodies[0];
  assert.ok(b.props[0].broken && b.fish[2].taken);
  for (const k of ['x', 'y', 'z']) {
    close(copy.position[k], body.position[k]);
    close(copy.quaternion[k], body.quaternion[k]);
  }
  blend.capture(b);
  const z = b.player.z;
  for (let i = 0; i < 4; i++) a.step(dt, {}, [null, { z: 1 }]);
  sync();
  const liveZ = b.player.z;
  const frame = blend.sample(b, 0.5);
  close(frame.player.z, (liveZ + z) / 2);
  assert.equal(frame.player, frame.cats[1]);
  assert.equal(b.player.z, liveZ);
  for (const m of frame.person.bones) assert.ok(m.elements.every(Number.isFinite));
  a.dynamics.reset();
  a.restoredLap++;
  a.fish[2].taken = false;
  sync();
  assert.ok(!b.props[0].broken && !b.fish[2].taken);
  assert.equal(b.broken, a.broken);
});

test('Guest frames validate map, version and input, and restrict private feedback to the right runner', () => {
  const { a, b } = pair('race', 3);
  const data = wire(snapshot(a));
  data[0]++;
  assert.throws(() => restore(b, data));
  const broken = wire(snapshot(a));
  broken[4][1][0][1] = 'nan';
  assert.throws(() => restore(b, broken));
  assert.equal(decodeEvent(b, wire(encodeEvent(a, { type: 'caught', to: 0 }))), undefined);
  assert.equal(decodeEvent(b, wire(encodeEvent(a, { type: 'caught', to: 1 }))).type, 'caught');
  assert.equal(encodeEvent(a, { type: 'result' }), null);
  assert.equal(decodeEvent(b, [999, {}]), undefined);
  assert.equal(decodeEvent(b, wire(encodeEvent(a, { type: 'meow', skin: 300 }))), undefined);
  const step = decodeEvent(b, wire(encodeEvent(a, { type: 'step', p: a.runners[1], me: false })));
  assert.equal(step.me, true);
  assert.equal(step.p, b.player);
});

test('Four players finish independently on each course, including timeout and split sleep decisions', () => {
  for (let map = 0; map < 4; map++) {
    const { a, b, sync } = pair('race', map, [4, 5, 0, 3]);
    const others = [null, { boost: true }, { x: 0.34 }, { brake: true }];
    for (let i = 0; i < 8600 && a.phase !== 'result'; i++) {
      const inspect = a.phase === 'inspect';
      others[2].nap = inspect;
      a.step(dt, { boost: i % 347 < 216, nap: inspect }, others);
      if (i % 36 === 0) sync();
    }
    sync();
    assert.equal(b.phase, 'result');
    assert.equal(a.cards.length, 4);
    assert.equal(new Set(a.cards.map((c) => c.finalRank)).size, 4);
    assert.deepEqual(
      a.cards.map((c) => c.dnf),
      [false, false, false, true]
    );
    assert.deepEqual(
      a.cards.map((c) => c.sleepWin),
      [true, false, true, false]
    );
    close(a.elapsed - a.deadline, 0, 0.012);
    assert.equal(a.runners[3].finish, a.elapsed);
    assert.deepEqual(b.summary(), a.summary(a.runners[1]));
    for (const c of b.runners) assert.deepEqual(b.summary(c), a.summary(a.runners[c.i]));
    assert.ok(JSON.stringify(snapshot(a)).length < 49152);
  }
});

test('Each lap reset is applied only once, including when a second seat crosses first', () => {
  const { a, b, events, sync } = pair('race', 1, [5, 0], 1, 2);
  a.phase = 'playing';
  for (const c of a.runners) {
    c.s = trackLength + 0.389 - (c.i ? 0 : 0.21);
    c.speed = 3.11;
    Object.assign(c, ((p) => ({ x: p.x, z: p.z, angle: p.yaw }))(track(c.s, c.lane)));
  }
  for (let i = 0; i < 24; i++) a.step(dt, {}, [null, { boost: true }]);
  assert.deepEqual(
    a.cards.map((c) => c.lap),
    [2, 2]
  );
  assert.equal(events.filter((e) => e.type === 'resetProps').length, 1);
  sync();
  assert.equal(b.lap, 2);
  assert.equal(b.restoredLap, 2);
});

test('Direct invites are bounded, data-only and distinct from replies', () => {
  const sdp = 'v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\na=fingerprint:sha-256 09:18:27\r\n';
  const q = writeCode(3, sdp, 'Q');
  assert.equal(readCode('https://example.com/midnight-zoomies/#' + q).description.sdp, sdp);
  assert.equal(readCode(writeCode(1, sdp, 'A'), 'A').id, 1);
  assert.throws(() => readCode(q, 'A'));
  assert.throws(() => readCode(writeCode(1, sdp + 'm=video 7000 RTP/AVP 98\r\n', 'Q')));
  assert.throws(() => readCode(writeCode(1, sdp + 'a'.repeat(23000), 'Q')));
  assert.throws(() => readCode('abc'.repeat(2500)));
});

test('Two real players can meet paw to paw. A late or out-of-reach guest cannot force a high five', () => {
  for (const [gap, ticks, highFive] of [
    [0.57, 0, true],
    [0.678, 6, true],
    [0.678, 10, false],
    [0.88, 0, false],
  ]) {
    const { a, b, events, sync } = pair(),
      [p, q] = a.runners;
    Object.assign(a.cats[2], { x: 2 });
    Object.assign(q, { x: p.x, z: p.z - gap, angle: Math.PI });
    a.tap('paw');
    for (let i = 0; i < 45; i++) {
      a.step(dt, {}, [null, { paw: ticks === i }]);
      if (i === ticks + 3 && highFive) {
        sync();
        assert.ok(b.player.aim.clap && b.cats[0].aim.clap);
      }
    }
    sync();
    const claps = events.filter((e) => e.type === 'clap');
    assert.equal(claps.length, +highFive);
    if (highFive) {
      assert.ok(!events.some((e) => e.type === 'slap'));
      assert.equal(a.score, 86);
      assert.equal(b.score, 86);
      const evt = decodeEvent(b, wire(encodeEvent(a, claps[0])));
      assert.equal(evt.p, b.cats[0]);
      assert.equal(evt.other, b.player.i);
    }
  }
});

test('The resident reacts to the player whose action crossed the noise threshold', () => {
  const { a, b, sync } = pair();
  a.noise = 93;
  a.step(dt, {}, [null, { meow: true }]);
  assert.equal(a.owner.mode, 'rise');
  assert.equal(a.owner.target, 1);
  sync();
  assert.equal(b.owner.target, b.player.i);
});

test('A malformed event cannot attach speech, sound or score to the wrong actor', () => {
  const { a, b } = pair();
  const good = encodeEvent(a, { type: 'slap', p: a.player, skin: a.player.id, attacker: 1 });
  assert.equal(decodeEvent(b, good).p, b.cats[0]);
  for (const p of [undefined, {}, [], null, 'foo', [Infinity, 0, 0], 1, [1, 2, 3], NaN, 42]) {
    assert.equal(decodeEvent(b, [good[0], { ...good[1], p }]), undefined);
  }
  for (const msg of [{}, null, 1, '?', [], [-1, {}], [999, {}], [good[0], { ...good[1], attacker: 8 }]]) {
    assert.equal(decodeEvent(b, msg), undefined);
  }
});

test('Interpolation smooths the ears and paws without rewinding a new gesture', () => {
  const { a } = pair();
  const blend = new FrameBlend();
  blend.reset(a);
  blend.capture(a);
  const p = a.cats[1];
  p.swipe = 0.35;
  p.act.arch = 1;
  p.act.pin = 0.8;
  const q = blend.sample(a, 0.5).cats[1];
  close(q.swipe, 0.365);
  close(q.act.arch, 0.5);
  close(q.act.pin, 0.4);
  assert.equal(p.act.arch, 1);
  assert.equal(p.swipe, 0.35);
});
