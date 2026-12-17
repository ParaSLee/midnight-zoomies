import data from './assets/voices.js';
import { clamp, mix, rng } from './math.js';
import { coats } from './coats.js';

// Stable clip numbers are shared by the simulation, sound player and HUD.
// Nothing on the wire can inject a phrase, waveform or arbitrary duration.
const pages = coats.map(() => new Map());
export const clips = data.map(([key, role, text, begin, size, envelope], id) => {
  const take = {
    key,
    role,
    text,
    id,
    start: begin / 24000,
    duration: size / 24000,
    jaw: Uint8Array.from(envelope, (x) => parseInt(x, 16)),
  };
  if (role < 0) for (const p of pages) p.set(key, take);
  else pages[role].set(key, take);
  return take;
});
const keys = [...pages[0].keys()];
export const voiceCount = keys.length;
export const voiceGroups = [
  ['老吴', 0, 8],
  ['内个', 8, 14],
  ['叫阵', 14, 26],
  ['接话', 26, 42],
  ['奶声', 42, 54],
  ['撒娇', 54, 66],
  ['颤音', 66, 78],
  ['哈气', 78, 96],
];
export const voiceChoice = (n) => (Number.isInteger(n) && n >= 1 && n <= voiceCount ? n : 0);
export const takeFor = (skin, key) => pages[skin]?.get(typeof key === 'number' ? keys[key - 1] : key);
export function rateFor(skin, take) {
  return take.role < 0 ? 1 + (coats[skin].voice - 1) * 0.62 : 1;
}

function deck(c) {
  // The first two taps demonstrate both chants. Then interleave four
  // independently shuffled queues. Every voice is heard before a repeat.
  const random = rng(31571 + c.id * 1979 + ++c.roundOfCalls * 971 + c.voiceSeed);
  const piles = [[], [], [], []];
  keys.forEach((key, i) => {
    if (key === 'wu' || key === 'nei' || key === 'custom') return;
    piles[i < 14 ? 0 : i < 42 ? 1 : i < 66 ? 2 : 3].push(key);
  });
  for (const pile of piles)
    for (let i = pile.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [pile[j], pile[i]] = [pile[i], pile[j]];
    }
  const list = ['wu', 'nei', 'custom'];
  while (piles.some((x) => x.length))
    for (const n of [2, 0, 1, 3, 1, 2, 0, 3]) if (piles[n].length) list.push(piles[n].pop());
  return list.reverse();
}

export function initVoice(c, seed = 0) {
  c.line = -1;
  c.lineRate = 1;
  c.roundOfCalls = c.chants = c.callHold = c.commandLock = c.replyIndex = c.speak = 0;
  c.voiceSeed = seed;
  c.playlist = null;
  c.heldCall = '';
  c.callPosition = 0;
  c.lastCall = -5;
}

// Continue an unfinished rotation on a rematch. A single counter is
// enough to regenerate the same shuffle when replaying a recording.
export function resumeCalls(c, position) {
  const n = Number.isSafeInteger(position) && position >= 0 ? position : 0;
  c.voiceSeed = 137 * c.id;
  c.callPosition = n;
  c.roundOfCalls = Math.floor(n / voiceCount);
  c.playlist = null;
  const skip = n % voiceCount;
  if (skip) {
    c.playlist = deck(c);
    c.playlist.length -= skip;
  }
}

const howls = ['wu', 'twice', 'triple', 'roar', 'twice', 'long', 'triple', 'where', 'twice', 'quiet'];
const chatters = ['nei', 'chatter', 'pair', 'nei', 'what', 'chatter'];
export function nextCall(c, key, held, choice) {
  if (held || key === 'chatter') {
    const group = key === 'chatter' ? chatters : howls;
    return group[c.chants++ % group.length];
  }
  c.chants = 1;
  if (voiceChoice(choice)) return choice;
  if (!c.playlist?.length) c.playlist = deck(c);
  c.callPosition++;
  return c.playlist.pop();
}

// Only one voice may own a mouth. Explicit player input always wins over
// a triggered reply, including a late "hiss" in a choreography.
export function speak(game, c, key, type = 'voice', details = {}, speed = 1, force = false) {
  if (!force && (c.commandLock > 0 || c.speak > 0.045)) return false;
  const clip = takeFor(c.id, key);
  if (!clip) return false;
  const rate = rateFor(c.id, clip) * speed;
  c.line = clip.id;
  c.lineRate = rate;
  c.speak = clip.duration / rate;
  if (type === 'meow') c.commandLock = c.speak + 0.045;
  game.event(type, { p: c, skin: c.id, line: c.line, rate, ...details });
  return true;
}

export function voicePose(c) {
  const clip = clips[c.line];
  if (!clip || c.speak <= 0) return;
  const pos = clamp((clip.duration - c.speak * c.lineRate) * 40, 0, clip.jaw.length - 1);
  const a = Math.floor(pos),
    b = Math.min(a + 1, clip.jaw.length - 1);
  const w = mix(clip.jaw[a], clip.jaw[b], pos - a) / 15;
  c.act.jaw = clamp((w * w * 1.13 - 0.045) * Math.min(1, c.speak * 30));
}

// Latch the leading edge for short taps and use simulation time for repeats.
// A released key never leaves an audio loop running in the background.
export function calls(game, c, buttons, input) {
  const held = input.chatterHeld ? 'chatter' : input.meowHeld ? 'meow' : '';
  const tap = buttons.chatter ? 'chatter' : buttons.meow ? 'meow' : '';
  const fresh = held !== c.heldCall;
  c.heldCall = held;
  if (!held) c.callHold = 0;
  const key = tap || held;
  if (!key) return;
  if (fresh || tap) c.chants = 0;
  const repeat = !!held && !fresh && !tap;
  if (repeat && (c.commandLock > 0 || c.callHold > 0)) return;
  if (c.lastCall + 0.12 > game.time) return;
  c.callHold = 0.283;
  c.lastCall = game.time;
  game.meow(c, nextCall(c, key, repeat, input.voice), repeat);
}
