import data from './assets/voices.js';
import { clamp, mix, dist, cos, sin } from './math.js';
import { coats } from './coats.js';
import { openPath } from './impact.js';

// The only samples in this bank are field recordings of cats. Never put
// player-selected text, audio URLs or arbitrary durations in an event.
const groups = new Map();
export const clips = data.map(([group, recording, begin, size, envelope], id) => {
  const clip = {
    group,
    recording,
    id,
    start: begin / 24000,
    duration: size / 24000,
    jaw: Uint8Array.from(envelope, (v) => parseInt(v, 16)),
  };
  if (!groups.has(group)) groups.set(group, []);
  groups.get(group).push(clip);
  return clip;
});

export const rateFor = (skin, clip) => 1 + (coats[skin].voice - 1) * (clip.group === 'hiss' ? 0.3 : 0.56);

export function initVoice(c) {
  c.line = -1;
  c.lineRate = 1;
  c.commandLock = c.speak = c.standoff = c.callPosition = 0;
  c.lastCall = -5;
  c.heldCall = false;
  c.takes = {};
}

export function resumeCalls(c, position) {
  c.callPosition = Number.isSafeInteger(position) && position > 0 ? position : 0;
}

// Each sequence is chosen from behavior, never from the physical button.
// A passing race opponent or a sleeping friend is not a confrontation.
export function watchRival(game, c, dt) {
  if (game.field || !c.human || game.mode !== 'free') return;
  const locked = game.cats.some((q) => {
    if (q === c || q.out || q.nap > 0.25 || Math.abs(q.y - c.y) > 0.36) return false;
    const range = dist(c, q);
    if (range > 1.32 || range < 0.05 || c.speed > 0.96 || q.speed > 0.96) return false;
    const dx = (q.x - c.x) / range,
      dz = (q.z - c.z) / range;
    if (-sin(c.angle) * dx - cos(c.angle) * dz < 0.75 || sin(q.angle) * dx + cos(q.angle) * dz < 0.68)
      return false;
    return openPath(
      { x: c.x, y: c.y + 0.23, z: c.z },
      { x: q.x, y: q.y + 0.23, z: q.z },
      0.01,
      game.partitions
    );
  });
  c.standoff = clamp(c.standoff + dt * (locked ? 1 : -2.5), 0, 0.58);
}

const calm = ['meow', 'trill', 'meow', 'kitten', 'meow', 'trill', 'kitten'];
const tense = ['roll', 'hiss', 'yowl', 'roll', 'growl', 'hiss', 'roll', 'snarl', 'yowl'];
const cornered = ['hiss', 'growl', 'roll', 'snarl', 'yowl', 'hiss', 'roll'];
export function callGroup(game, c) {
  const threat =
    game.field ||
    c.standoff >= 0.32 ||
    c.lastHit ||
    c.grudgeTime ||
    c.recentPaw ||
    c.flurry ||
    c.windup ||
    (c.tension && c.fury >= 95) ||
    c.puff >= 78 ||
    (c.response?.kind === 'retort' && c.response.age > 0);
  if (!threat && (c.nap > 0.42 || c.brushTime > 0)) return 'purr';
  const pool = threat ? (c.hp <= 25 || c.puff >= 80 ? cornered : tense) : calm;
  let n = c.callPosition % pool.length;
  if (pool[n] === clips[c.line]?.group) n = (n + 1) % pool.length;
  return pool[n];
}

// Deterministic for replays. Acknowledged actions alone advance the pool.
// Each group visits every take before repeating, even over a long hold.
export function sampleFor(c, group, advance = true) {
  const list = groups.get(group);
  if (!list) return;
  const seed = group === 'meow' ? [0, 1, 4, 2, 15, 3][c.id] : c.id * 7;
  const n = c.takes[group] ?? seed + c.i * 3 + c.callPosition;
  const clip = list[n % list.length];
  if (advance) c.takes[group] = n + 1;
  return clip;
}

export function speak(game, c, group, type = 'voice') {
  if (c.commandLock > 0 || c.speak > 0 || (type !== 'meow' && c.heldCall)) return false;
  const clip = sampleFor(c, group);
  if (!clip) return false;
  const rate = rateFor(c.id, clip);
  c.line = clip.id;
  c.lineRate = rate;
  c.speak = clip.duration / rate;
  // A complete exhalation and a short breath before the next call.
  c.commandLock = c.speak + (clip.duration > 1.35 ? 0.19 : 0.108);
  if (type === 'meow') c.callPosition++;
  game.event(type, { p: c, skin: c.id, line: clip.id, rate });
  return true;
}

export function voicePose(c) {
  const clip = clips[c.line];
  if (!clip || c.speak <= 0) return;
  const pos = clamp((clip.duration - c.speak * c.lineRate) * 40, 0, clip.jaw.length - 1);
  const a = Math.floor(pos),
    b = Math.min(a + 1, clip.jaw.length - 1);
  const w = mix(clip.jaw[a], clip.jaw[b], pos - a) / 15;
  const mouth = clip.group === 'purr' ? 0.08 : clip.group === 'growl' ? 0.39 : 1;
  c.act.jaw = mouth * clamp((w * w * 1.13 - 0.045) * Math.min(1, c.speak * 30));
  if (clip.group === 'hiss' || clip.group === 'roll') {
    c.act.pin = Math.max(c.act.pin, w * 0.88);
    c.act.arch = Math.max(c.act.arch, w * 0.49);
  }
}

export function calls(game, c, buttons, input) {
  const repeat = c.heldCall && !buttons.meow;
  c.heldCall = !!input.meowHeld;
  if ((!buttons.meow && !c.heldCall) || c.commandLock > 0 || c.speak > 0) return;
  game.meow(c, repeat);
}
