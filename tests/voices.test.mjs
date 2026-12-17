import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { coats } from '../src/coats.js';
import {
  clips,
  voiceCount,
  voiceGroups,
  takeFor,
  rateFor,
  initVoice,
  nextCall,
  resumeCalls,
  voiceChoice,
} from '../src/voices.js';
import { encodeEvent, decodeEvent } from '../src/net/state.js';
const step = 1 / 90;
const mid = (a, b) => Math.abs(a - b) < 0.001;
function game(skin = 0) {
  const log = [];
  const g = new Game((e) => {
    if (e.line >= 0) log.push({ ...e, when: g.time, text: clips[e.line]?.text });
  });
  g.reset('duel', skin, 1, 1, 1, [skin, (skin + 1) % coats.length]);
  g.voices = log;
  return g;
}
const run = (g, n, drive = {}) => {
  for (let i = 0; i < n; i++) g.step(step, drive);
};

test('The offline bank holds six distinct Mandarin performances and 54 shared cat recordings', () => {
  assert.equal(clips.length, 306);
  assert.equal(clips.filter((c) => c.role < 0).length, 54);
  assert.equal(voiceCount, 96);
  let end = 0;
  for (const c of clips) {
    assert.ok(c.start > end && c.duration > 0.11 && c.duration < 4);
    assert.ok(c.text.trim().length > 0);
    assert.ok(c.jaw.length > 0 && c.jaw.some((v) => v > 6));
    assert.ok(Math.abs(c.jaw.length - c.duration * 40) < 1.1);
    assert.equal(clips[c.id], c);
    end = c.start + c.duration;
  }
  assert.ok(end > 270 && end < 272);
  const who = new Set();
  for (let skin = 0; skin < coats.length; skin++) {
    const ids = new Set();
    for (const [, start, end] of voiceGroups)
      for (let k = start + 1; k <= end; k++) {
        const c = takeFor(skin, k);
        assert.ok(c.role === skin || c.role < 0);
        assert.equal(takeFor(skin, c.key), c);
        assert.ok(!ids.has(c.id));
        assert.ok(rateFor(skin, c) > 0.71 && rateFor(skin, c) < 1.36);
        ids.add(c.id);
      }
    assert.equal(ids.size, voiceCount);
    who.add(takeFor(skin, 'custom').text);
  }
  assert.equal(who.size, coats.length);
});

test('The 96-take rotation survives rematches and ignores both pinned and repeated calls', () => {
  for (let id = 0; id < coats.length; id++) {
    const cat = { id };
    initVoice(cat);
    resumeCalls(cat, 0);
    const series = [];
    for (let j = 0; j < voiceCount * 2; j++) {
      if (j % 11 === 10) {
        const n = cat.callPosition;
        initVoice(cat);
        resumeCalls(cat, n);
      }
      const code = nextCall(cat, 'meow', false, 0);
      assert.equal(cat.callPosition, j + 1);
      series.push(takeFor(cat.id, code).id);
      assert.equal(nextCall(cat, 'meow', false, 61), 61);
      assert.match(takeFor(id, nextCall(cat, 'meow', true, 61)).text, /吴/);
      assert.equal(cat.callPosition, j + 1);
    }
    assert.equal(new Set(series.slice(0, 96)).size, 96);
    assert.equal(new Set(series.slice(96)).size, 96);
    assert.notEqual(series[95], series[96]);
    assert.notDeepEqual(series.slice(0, 96), series.slice(96));
    assert.equal(clips[series[0]].key, 'wu');
    assert.equal(clips[series[1]].key, 'nei');
  }
  for (const n of [0, '3', 3.1, 97, NaN, -2, null]) assert.equal(voiceChoice(n), 0);
});

test('Holding either chant keeps the audible line, bubble ID and jaw in sync, then releases cleanly', () => {
  for (let skin = 0; skin < 6; skin++)
    for (const button of ['meow', 'chatter']) {
      const g = game(skin);
      g.tap(button);
      let max = 0;
      for (let i = 0; i < 69; i++) {
        run(g, 1, { [button + 'Held']: true });
        max = Math.max(max, g.player.act.jaw);
      }
      assert.ok(max > 0.6);
      run(g, 601, { [button + 'Held']: true });
      const logs = g.voices.filter((e) => e.type === 'meow' && e.p === g.player);
      assert.ok(logs.length >= 6);
      for (let i = 0; i < logs.length; i++) {
        const e = logs[i];
        assert.match(e.text, button === 'meow' ? /吴/ : /内个/);
        assert.equal(clips[e.line].role, skin);
        assert.equal(e.skin, skin);
        if (!i) continue;
        const prev = logs[i - 1];
        const gap = e.when - prev.when - clips[prev.line].duration / prev.rate;
        assert.ok(gap >= -0.01 && gap < 0.11, 'gap ' + gap);
      }
      assert.ok(logs.some((e) => e.text.includes(button === 'meow' ? '老吴老吴老吴' : '内个内个内个')));
      assert.equal(g.player.line, logs.at(-1).line);
      assert.ok(g.player.fluff > 0.79 && g.player.act.pin > 0.58);
      const n = logs.length;
      run(g, 211);
      assert.equal(g.voices.filter((e) => e.type === 'meow').length, n);
      assert.equal(g.player.heldCall, '');
      assert.equal(g.player.speak, 0);
    }
});

test('Equipment determines one real audio region. A hit will not replace an explicit player utterance', () => {
  const g = game(2);
  for (const voice of [41, 42, 9, 51, 72, 84, 96]) {
    g.tap('meow');
    run(g, 1, { voice });
    const entry = takeFor(2, voice),
      utterance = g.voices.at(-1);
    assert.equal(utterance.line, entry.id);
    assert.equal(utterance.text, entry.text);
    assert.ok(mid(g.player.speak, entry.duration / utterance.rate));
    run(g, 19);
  }
  g.tap('meow');
  g.step(step, { voice: 5 }, [{}, { paw: true }]);
  const log = g.voices.at(-1);
  run(g, 11);
  assert.ok(g.player.hp < 100);
  assert.equal(g.player.line, log.line);
  assert.equal(log.text, '老吴老吴老吴！');
});

test('Remote voice packets cannot attach a different coat, phrase, rate or coordinate to a bubble', () => {
  const g = game(4);
  g.tap('meow');
  run(g, 1);
  const e = g.voices[0],
    [code, fields] = encodeEvent(g, e);
  assert.equal(decodeEvent(g, [code, fields]).line, takeFor(4, 'wu').id);
  for (const invalid of [
    { line: takeFor(5, 1).id },
    { line: -1 },
    { line: undefined },
    { line: '1' },
    { rate: 0 },
    { rate: 100 },
    { p: [1, 2, 3] },
    { skin: 1 },
  ])
    assert.equal(decodeEvent(g, [code, { ...fields, ...invalid }]), undefined);
});

test('A nearby cat answers a held player chant while retaining its own movement and attacks', () => {
  const g = game();
  g.reset('duel', 0, 1, 1, 1);
  run(g, 320, { meowHeld: true });
  const replies = g.voices.filter((e) => e.type === 'answer' && e.p === g.cats[1]);
  assert.ok(replies.length >= 1);
  assert.match(replies[0].text, /吴/);
  assert.ok(g.player.hp < 100);
});
