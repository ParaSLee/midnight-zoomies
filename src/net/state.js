import { bed, room, solids } from '../level.js';
import { clamp } from '../math.js';
import { fighterFields } from '../battle.js';
import { activityFields } from '../outing.js';
import { clips, voiceChoice } from '../voices.js';
import { scorecard } from '../score.js';

// The room owner is the only simulator. A complete render snapshot repairs
// dropped frames, joins after a reconnect and differences in physics engines.
// Arrays keep field names off the wire. Quantise transforms, never race times.
export const version = 4;
const names = (s) => s.split(' ');
const scene = names(
  'time elapsed countdown countDigit frenzy noise tv remoteCD loud bump wakeCount evaded allDone staged transition finishTime inspectTime verdictTime wasKeys deadline restoredLap'
);
const fieldKeys = names('travel round px pz dx dz angle delay last echo beat holder ending');
const body = names(
  'x y z angle s lane side lean phase speed travel ground floor vy jump land nap napTime stumble speak line lineRate swipe contact attention lift stamina boosting boostLock startled listen guard daze ride finish onOwner claws'
);
body.push(...fighterFields);
const pose = names('age arch pin jaw stamp groom flinch twist blink offer');
const claw = names('leg side x y z target clap');
const person = names(
  'x z yaw sit stand speed cycle turning yawRate motion recoil crouch fooled checking observed observe gesture arm reach hold surprise time target caughtCD hz'
);
const footwork = names('motion yawRate turning speed hz cycle');
const robot = names('x z vx vz angle phase dir pause');
const scores = Object.keys(scorecard()).filter((k) => k !== 'lapTimes');
const jobKeys = (g) => g.jobs.map((t) => t.key);
const phases = ['countdown', 'playing', 'inspect', 'result'];
const ownerModes = names('asleep rise stand chase home return rest inspect play');
const displays = ['clock', 'cat'];
const quant = (v) => (typeof v === 'number' ? Math.round(v * 10000) / 10000 : +!!v);
const take = (obj, keys) => keys.map((k) => quant(obj[k]));
function assign(target, keys, values) {
  if (!Array.isArray(values) || values.length !== keys.length) throw new Error('联机数据版本不同');
  for (let i = 0; i < keys.length; i++) {
    const v = values[i];
    if (!Number.isFinite(v) || Math.abs(v) > 1e8) throw new Error('收到无效坐标');
    const key = keys[i];
    target[key] = typeof target[key] === 'boolean' ? !!v : v;
  }
}
function obstacle(g, ob) {
  const index = ob?.robot ? g.robots.indexOf(ob) : solids.indexOf(ob);
  return index < 0 ? null : ob.robot ? -1 - index : index;
}
function resolve(g, id) {
  if (!Number.isInteger(id)) return;
  return id < 0 ? g.robots[-1 - id] : solids[id];
}
export function snapshot(g) {
  const o = g.owner;
  const movable = [];
  for (const p of g.props) {
    if (!p.broken && !p.shattered && !p.spill) continue;
    const b = g.dynamics.bodies[p.id],
      q = b.quaternion;
    movable.push([
      p.id,
      quant(p.x),
      quant(p.y),
      quant(p.z),
      quant(q.x),
      quant(q.y),
      quant(q.z),
      quant(q.w),
      quant(p.angle),
      +p.shattered,
      +p.spill,
      +p.scored,
    ]);
  }
  return [
    version,
    phases.indexOf(g.phase),
    take(g, scene),
    displays.indexOf(g.display),
    g.cats.map((c) => [
      take(c, body),
      take(c.act, pose),
      c.aim ? take(c.aim, claw) : null,
      +(c.response?.kind === 'wu'),
      c.hint ? [obstacle(g, c.hint.ob), quant(c.hint.dist), quant(c.hint.near)] : null,
      c.finish,
    ]),
    g.cards.map((card) => take(card, scores)),
    take(g.tasks, jobKeys(g)),
    [
      ownerModes.indexOf(o.mode),
      take(o, person),
      o.gait ? take(o.gait, footwork) : null,
      o.lastSeen ? take(o.lastSeen, ['x', 'y', 'z']) : null,
    ],
    g.robots.map((r) => take(r, robot)),
    g.fish.map((f) => +f.taken).join(''),
    movable,
    g.elapsed,
    g.field ? take(g.field, fieldKeys) : null,
    g.outing ? take(g.outing, activityFields) : null,
  ];
}

export function restore(g, data) {
  const [v, phase, state, display, cats, cards, checklist, human, robots, treats, items, elapsed] = data;
  if (
    v !== version ||
    !phases[phase] ||
    cats.length !== g.cats.length ||
    g.cards.length !== cards.length ||
    robots.length !== g.robots.length ||
    treats.length !== g.fish.length ||
    items.length > g.props.length ||
    !Number.isFinite(elapsed)
  )
    throw new Error('房间版本或地图不一致');
  const lastLap = g.restoredLap;
  assign(g, scene, state);
  g.phase = phases[phase];
  g.elapsed = elapsed;
  if (g.field) assign(g.field, fieldKeys, data[12]);
  if (g.outing) assign(g.outing, activityFields, data[13]);
  g.display = displays[display] || 'clock';
  if (g.restoredLap !== lastLap) g.dynamics.reset();
  for (const c of g.cats) {
    const [values, act, aim, wu, hint, finish] = cats[c.i];
    assign(c, body, values);
    assign(c.act, pose, act);
    if (aim) assign((c.aim ??= {}), claw, aim);
    else c.aim = null;
    c.response = wu ? { kind: 'wu' } : null;
    c.hint = hint && resolve(g, hint[0]) ? { ob: resolve(g, hint[0]), dist: hint[1], near: hint[2] } : null;
    if (!g.robots[c.ride]) c.ride = -1;
    if (!Number.isFinite(finish)) throw new Error('完赛时间无效');
    c.finish = finish;
  }
  for (let i = 0; i < cards.length; i++) assign(g.cards[i], scores, cards[i]);
  assign(g.tasks, jobKeys(g), checklist);
  g.room = room(g.player.x, g.player.z);
  const o = g.owner;
  o.mode = ownerModes[human[0]] || 'asleep';
  assign(o, person, human[1]);
  if (human[2]) assign((o.gait ??= {}), footwork, human[2]);
  else o.gait = null;
  if (human[3]) assign((o.lastSeen ??= {}), ['x', 'y', 'z'], human[3]);
  else o.lastSeen = null;
  g.person.solve(o, bed, g.time, g.cats[o.target] || g.player);
  for (let i = 0; i < robots.length; i++) assign(g.robots[i], robot, robots[i]);
  for (let i = 0; i < treats.length; i++) g.fish[i].taken = treats[i] === '1';
  for (const values of items) {
    const [id, x, y, z, qx, qy, qz, qw, angle, shattered, spill, scored] = values;
    if (!Number.isInteger(id) || !g.props[id] || values.length !== 12 || !values.every(Number.isFinite))
      continue;
    const p = g.props[id],
      b = g.dynamics.bodies[id];
    b.previousPosition.copy(b.position);
    b.previousQuaternion.copy(b.quaternion);
    b.position.set(x, y + p.cy, z);
    b.quaternion.set(qx, qy, qz, qw);
    b.sleepState = 0;
    if (!p.broken && b.previousPosition.distanceSquared(b.position) > 0.37) {
      b.previousPosition.copy(b.position);
      b.previousQuaternion.copy(b.quaternion);
    }
    Object.assign(p, {
      x,
      y,
      z,
      angle,
      broken: true,
      shattered: !!shattered,
      spill: !!spill,
      scored: !!scored,
    });
  }
}

// Discrete taps are sent once on a reliable ordered channel. A held button
// or a direction expires if the guest backgrounds their tab or loses Wi-Fi.
const value = (n, min = -1, max = 1) => (Number.isFinite(n) ? clamp(n, min, max) : 0);
export function encodeInput(c, down, yaw = 0) {
  const bits =
    (c.boost ? 1 : 0) |
    (c.brake ? 2 : 0) |
    (c.nap ? 4 : 0) |
    (down.jump ? 8 : 0) |
    (down.paw ? 16 : 0) |
    (down.meow ? 32 : 0) |
    (down.chatter ? 64 : 0) |
    (c.meowHeld ? 128 : 0) |
    (c.chatterHeld ? 256 : 0) |
    (c.pawHeld ? 512 : 0) |
    (down.dodge ? 1024 : 0) |
    (voiceChoice(c.voice) << 11);
  return [quant(value(c.x)), quant(value(c.z)), bits, quant(Math.atan2(Math.sin(yaw), Math.cos(yaw)))];
}
export function readInput(data, previous = {}) {
  if (!Array.isArray(data) || data.length !== 4 || !data.every(Number.isFinite)) return {};
  const [x, z, b, yaw] = data;
  return {
    x: value(x),
    z: value(z),
    yaw: value(yaw, -Math.PI, Math.PI),
    boost: !!(b & 1),
    brake: !!(b & 2),
    nap: !!(b & 4),
    jump: !!(b & 8) || !!previous?.jump,
    paw: !!(b & 16) || !!previous?.paw,
    meow: !!(b & 32) || !!previous?.meow,
    chatter: !!(b & 64) || !!previous?.chatter,
    dodge: !!(b & 1024) || !!previous?.dodge,
    meowHeld: !!(b & 128),
    chatterHeld: !!(b & 256),
    pawHeld: !!(b & 512),
    voice: voiceChoice(b >>> 11),
  };
}

const events = names(
  'step count go jump land hit wake lap fish brush pass frenzy finish trick caught break chain swipe hiss meow keyboard bed answer chorus slap huff stamp spring groom touch chew tease task all award tv scatter spill clink shoe resetProps clap voice damage arena bumpArena sidestep knockout playWin returnBall stolen whistle clash flurry'
);
const details = names(
  'to points strength angle digit lap rank speed hard rear count skin counter attacker other me on byPaw soft near challenge line rate source amount power armored'
);
const words = names('what surface kind');
export function encodeEvent(g, e) {
  const code = events.indexOf(e.type);
  if (code === -1) return null;
  const fields = {};
  for (const key of [...details, ...words]) if (e[key] !== undefined) fields[key] = e[key];
  if (e.task) fields.task = jobKeys(g).indexOf(e.task.key);
  if (e.prop) fields.prop = e.prop.id;
  if (e.ob) fields.ob = obstacle(g, e.ob);
  if (e.p) fields.p = g.cats.includes(e.p) ? e.p.i : take(e.p, ['x', 'y', 'z']);
  return [code, fields];
}

const actorEvents = new Set(
  names(
    'step brush swipe meow answer chorus slap huff stamp spring groom touch chew clap voice damage arena bumpArena sidestep knockout playWin returnBall stolen clash flurry'
  )
);
const vocalEvents = new Set(names('slap answer meow chew touch huff voice'));
export function decodeEvent(g, payload) {
  if (!Array.isArray(payload) || payload.length !== 2) return;
  const [code, fields] = payload;
  if (
    !Number.isInteger(code) ||
    !events[code] ||
    !fields ||
    typeof fields !== 'object' ||
    Array.isArray(fields)
  )
    return;
  const e = { type: events[code] };
  for (const key of details)
    if (Number.isFinite(fields[key]) || typeof fields[key] === 'boolean') e[key] = fields[key];
  if (e.to >= 0 && e.to !== g.player.i) return;
  for (const key of words) if (typeof fields[key] === 'string') e[key] = fields[key].slice(0, 42);
  if (e.skin !== undefined && !g.cats.some((c) => c.id === e.skin)) return;
  if (Number.isInteger(fields.task)) e.task = g.jobs[fields.task];
  if (Number.isInteger(fields.prop)) e.prop = g.props[fields.prop];
  if (Number.isInteger(fields.ob)) e.ob = resolve(g, fields.ob);
  if (Array.isArray(fields.p)) {
    if (fields.p.length !== 3 || !fields.p.every((v) => Number.isFinite(v) && Math.abs(v) < 10000)) return;
    e.p = {};
    assign(e.p, ['x', 'y', 'z'], fields.p);
  } else if (Number.isInteger(fields.p)) e.p = g.cats[fields.p];
  // A position (e.g. a fish or falling cup) has no coat or speech bubble.
  // Don't feed one to the animation or sound code in place of a runner.
  if (actorEvents.has(e.type) && !g.cats.includes(e.p)) return;
  if (vocalEvents.has(e.type) && e.skin !== e.p?.id) return;
  if (e.line !== undefined) {
    const clip = Number.isInteger(e.line) && clips[e.line];
    if (
      !clip ||
      !g.cats.includes(e.p) ||
      e.p.id !== e.skin ||
      (clip.role >= 0 && clip.role !== e.skin) ||
      !Number.isFinite(e.rate) ||
      e.rate < 0.55 ||
      e.rate > 2
    )
      return;
  } else if (['meow', 'answer', 'voice', 'huff', 'chew'].includes(e.type)) return;
  if (e.type === 'slap' && (!g.cats[e.attacker] || e.p.i === e.attacker)) return;
  if (
    (e.type === 'clap' || e.type === 'clash' || e.type === 'spring') &&
    (!g.cats[e.other] || e.other === e.p.i)
  )
    return;
  if (e.type === 'step') e.me = e.p === g.player;
  if (
    (e.type === 'hit' && !e.ob) ||
    (e.type === 'task' && !e.task) ||
    (['scatter', 'spill', 'clink', 'break'].includes(e.type) && !e.prop) ||
    (['award', 'fish', 'shoe'].includes(e.type) && !e.p)
  )
    return;
  return e;
}
