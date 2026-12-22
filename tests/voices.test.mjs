import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { coats } from '../src/coats.js';
import {
  callGroup,
  clips,
  initVoice,
  rateFor,
  resumeCalls,
  speak,
  voicePose,
  watchRival,
} from '../src/voices.js';
import { encodeEvent, decodeEvent } from '../src/net/state.js';

const dt = 1 / 90;
const normal = ['meow', 'trill', 'kitten'];
const combat = ['hiss', 'growl', 'snarl', 'yowl', 'roll'];
function pair(mode = 'duel', skin = 0) {
  const log = [];
  const g = new Game((e) => {
    if (e.line !== undefined) log.push({ ...e, when: g.time });
  });
  g.reset(mode, skin, 1, 1, 0, [skin, (skin + 1) % 6]);
  const [c, q] = g.cats;
  return { g, c, q, log, tick: (input = {}, remote = {}) => g.step(dt, input, [null, remote]) };
}

test('All 96 cat takes have source IDs, independent source regions and 40 Hz mouth envelopes, no scripts', () => {
  assert.equal(clips.length, 96);
  assert.deepEqual(new Set(clips.map((k) => k.group)), new Set([...normal, ...combat, 'purr']));
  assert.ok(new Set(clips.map((k) => k.recording)).size >= 34);
  for (const [i, clip] of clips.entries()) {
    assert.equal(clip.id, i);
    assert.ok(!('text' in clip) && !('role' in clip) && !('subtitle' in clip));
    assert.ok(clip.duration > 0.12 && clip.duration < 4);
    assert.ok(Math.abs(clip.jaw.length - clip.duration * 40) < 1.01);
    assert.ok(Math.max(...clip.jaw) > 4);
    if (i) assert.ok(clip.start > clips[i - 1].start + clips[i - 1].duration + 0.04);
  }
  const first = clips.find((k) => k.group === 'roll');
  assert.ok(first.duration > 1.75);
  assert.equal(clips.filter((k) => k.group === 'roll').length, 12);
});

test('The same command changes with idle, breathing, standoff, injury, defence, race and combat', () => {
  const { g, c, q } = pair('free');
  g.cats.length = 2;
  assert.equal(callGroup(g, c), 'meow');
  c.brushTime = 0.52;
  assert.equal(callGroup(g, c), 'purr');
  c.brushTime = 0;
  Object.assign(c, { x: 0, z: 0, y: 0, speed: 0, angle: 0 });
  Object.assign(q, { x: 0, z: -1, y: 0, speed: 0, angle: Math.PI });
  g.partitions = [];
  for (let i = 0; i < 22; i++) watchRival(g, c, dt);
  assert.ok(normal.includes(callGroup(g, c)));
  for (let i = 0; i < 10; i++) watchRival(g, c, dt);
  assert.equal(callGroup(g, c), 'roll');
  q.angle = 0;
  for (let i = 0; i < 27; i++) watchRival(g, c, dt);
  assert.ok(normal.includes(callGroup(g, c)));
  q.angle = Math.PI;
  g.partitions = [{ x: 0, z: -0.5, w: 2, d: 0.12, h: 1, base: 0 }];
  for (let i = 0; i < 42; i++) watchRival(g, c, dt);
  assert.ok(normal.includes(callGroup(g, c)));
  c.fury = 100;
  c.tension = 0;
  assert.ok(normal.includes(callGroup(g, c)));
  c.lastHit = 0.1;
  assert.ok(combat.includes(callGroup(g, c)));
  c.hp = 15;
  assert.equal(callGroup(g, c), 'hiss');
  for (const mode of ['duel', 'battle', 'race']) {
    const { g, c } = pair(mode);
    assert.ok((mode === 'race' ? normal : combat).includes(callGroup(g, c)));
  }
});

test('Holding one button yields complete varied calls with a breath, and releases without a queued extra take', () => {
  for (let skin = 0; skin < coats.length; skin++) {
    const { g, c, log, tick } = pair('duel', skin);
    for (let i = 0; i < 90 * 20; i++) tick({ meowHeld: true });
    assert.ok(log.length >= 8);
    assert.ok(log.every((e) => e.p === c && e.type === 'meow' && combat.includes(clips[e.line].group)));
    const groups = log.map((e) => clips[e.line].group);
    assert.ok(groups.includes('roll') && groups.includes('hiss'));
    for (let i = 1; i < log.length; i++) {
      const s = log[i - 1];
      assert.notEqual(log[i].line, s.line);
      const gap = log[i].when - s.when - clips[s.line].duration / s.rate;
      assert.ok(gap >= 0.107 && gap <= 0.204, 'unexpected gap ' + gap);
    }
    const before = log.length;
    for (let i = 0; i < 400; i++) tick();
    assert.equal(log.length, before);
    assert.equal(c.speak, 0);
    assert.equal(c.heldCall, false);
  }
});

test('Tapping mid-call cannot interrupt, buffer an extra sound or award repeated rage', () => {
  const { g, c, log, tick } = pair();
  g.tap('meow');
  tick();
  const first = c.line,
    position = c.callPosition;
  assert.equal(clips[first].group, 'roll');
  assert.ok(c.speak > 1.5);
  for (let i = 0; i < 90; i++) {
    g.tap('meow');
    tick();
    assert.equal(speak(g, c, 'snarl'), false);
    assert.equal(c.line, first);
  }
  assert.equal(c.callPosition, position);
  assert.equal(c.fury, 13);
  for (let i = 0; i < 225; i++) tick();
  assert.equal(log.length, 1);
  g.tap('meow');
  tick();
  assert.equal(log.length, 2);
  assert.equal(clips[c.line].group, 'hiss');
});

test('A calm exploration hold neither enrages the caller nor turns into a battle call', () => {
  const { g, c, log, tick } = pair('free');
  for (const cat of g.cats.slice(1)) cat.finish = 1;
  for (let i = 0; i < 90 * 8; i++) tick({ meowHeld: true });
  assert.ok(log.length > 4);
  assert.ok(log.every((e) => normal.includes(clips[e.line].group)));
  assert.equal(c.fury, 0);
  assert.equal(c.puff, 0);
});

test('A friend listens silently. Two human players are still free to call at once', () => {
  const { g, c, q, log, tick } = pair();
  tick({ meowHeld: true });
  for (let i = 0; i < 20; i++) tick();
  assert.equal(log.length, 1);
  assert.ok(!q.speak && q.puff > 0);
  tick({}, { meow: true });
  assert.ok(q.speak && c.speak);
  assert.equal(log.length, 2);
  assert.equal(log[1].p, q);
});

test('The attack cannot interrupt the mouth envelope and each group visits all of its recordings', () => {
  const { g, c } = pair();
  for (const group of [...normal, ...combat, 'purr']) {
    const seen = new Set();
    const count = clips.filter((x) => x.group === group).length;
    for (let n = 0; n < count; n++) {
      c.commandLock = c.speak = 0;
      assert.equal(speak(g, c, group), true);
      assert.equal(speak(g, c, 'hiss'), false);
      const clip = clips[c.line];
      assert.equal(clip.group, group);
      seen.add(c.line);
      const peak = clip.jaw.indexOf(Math.max(...clip.jaw)) / 40;
      c.speak = (clip.duration - peak) / c.lineRate;
      voicePose(c);
      assert.ok(c.act.jaw > 0 && c.act.jaw <= 1);
    }
    assert.equal(seen.size, count);
  }
  initVoice(c);
  for (const bad of [null, -1, 1.5, Infinity]) {
    resumeCalls(c, bad);
    assert.equal(c.callPosition, 0);
  }
  resumeCalls(c, 31);
  assert.equal(c.callPosition, 31);
});

test('Only a genuine cat event with a seat, matching coat and its recording rate crosses the network', () => {
  const { g, c, q, log, tick } = pair('duel', 4);
  tick({ meowHeld: true });
  const [code, fields] = encodeEvent(g, log[0]);
  const msg = decodeEvent(g, [code, fields]);
  assert.equal(msg.p, c);
  assert.equal(msg.line, c.line);
  assert.equal(msg.rate, rateFor(c.id, clips[c.line]));
  for (const change of [
    { p: q.i },
    { p: [0, 0, 0] },
    { line: -1 },
    { line: 1.5 },
    { line: '1' },
    { line: undefined },
    { line: clips.length },
    { rate: 0 },
    { rate: 1.35 },
    { skin: q.id },
    { skin: undefined },
  ]) {
    assert.equal(decodeEvent(g, [code, { ...fields, ...change }]), undefined);
  }
  const [fake] = encodeEvent(g, { type: 'step', p: c });
  assert.equal(decodeEvent(g, [fake, fields]), undefined);
});
