import {
  POUNCE,
  REACH,
  BOX,
  moveFields,
  prepareMoves,
  interruptMove,
  tryMove,
  driveMove,
  moveThreat,
  resolveMoves,
} from './moves.js';
import { clamp, damp, dampAngle, sin, cos, TAU, dist, angleDiff, step } from './math.js';
import { push, openPath } from './impact.js';
import { swipeDuration } from './gait.js';
import { skillById } from './tour.js';
import { speak, calls } from './voices.js';

import { arenaList } from './places.js';
export { arenaList } from './places.js';
export const roundSeconds = 75;
export const goal = 3;
export const brawlModes = ['battle', 'duel'];
export const inArena = (mode) => brawlModes.includes(mode);
export const fighterFields =
  'hp fury puff fluff kos dealt defeats attackCD dodging evadeCD windup stunTime out comboHits chainCD powered lastHit shielded recentPaw hazardCD strikeLock riposte flurry clash'.split(
    ' '
  );
fighterFields.push(...moveFields);
const timers = [
  'moveCD',
  'attackCD',
  'evadeCD',
  'dodging',
  'stunTime',
  'chainCD',
  'lastHit',
  'shielded',
  'recentPaw',
  'hazardCD',
  'strikeLock',
  'tension',
  'botTalk',
  'botStep',
  'bufferPaw',
  'grudgeTime',
  'callBuff',
  'startDelay',
  'tired',
  'chainSwing',
  'riposte',
  'chase',
  'clash',
  'ramCD',
  'wave',
];
export function prepareFighter(c) {
  for (const key of [...fighterFields, ...timers]) c[key] = 0;
  prepareMoves(c);
  c.hp = 100;
  c.target = c.grudge = c.counterTarget = -1;
  c.repetition = 0;
  c.botTalk = 1.1 + c.i * 1.29;
  c.botStep = 0.24 * c.i;
  c.startDelay = c.human ? 0 : 0.68 + c.i * 0.22;
}

export function createField(game, round, tour = null) {
  const spec = arenaList[game.map];
  const field = {
    ...spec,
    tour,
    goal: tour?.goal ?? goal,
    limit: tour?.limit ?? roundSeconds,
    travel: 0,
    round,
    px: spec.x,
    pz: spec.z,
    dx: 0,
    dz: 0,
    angle: 0,
    delay: 0,
    last: -1,
    echo: 0,
    beat: 0,
    holder: -1,
    ending: 0,
  };
  const dual = game.cats.length === 2;
  for (const c of game.cats) {
    const j = c.i;
    if (tour) {
      c.skills = j ? (tour.opponent ? [tour.opponent] : []) : tour.run.picks;
      c.volley = 0;
      c.rescued = false;
    }
    c.x = spec.x + [-0.309, 0.309, -0.798, 0.798][j];
    c.z = spec.z + [0.115, -0.115, -0.931, -0.931][j];
    c.angle = [-1.214, Math.PI - 1.214, -2.55, 2.55][j];
    c.botTalk = dual ? 1 : 0.76 + j * 1.37;
    if (j === 1) c.startDelay = 0.78;
  }
  const angle = (round + 1) * 1.67 + 0.68;
  field.dx = cos(angle) * 2.35;
  field.dz = sin(angle) * 2.35;
  field.px += spec.radius * 0.613;
  field.pz -= spec.radius * 0.227;
  return field;
}

export function tense(c, amount, fury = 0) {
  c.puff = clamp(c.puff + amount, 0, 100);
  c.fury = clamp(c.fury + fury, 0, 100);
  c.tension = 1.32;
}

export function temperament(game, c, dt) {
  for (const key of timers) if (c[key] > 0) c[key] = Math.max(0, c[key] - dt);
  if (!c.chainCD) c.comboHits = 0;
  if (!c.tension) c.puff = Math.max(0, c.puff - dt * (c.nap > 0.5 ? 49 : 14));
  c.fluff = damp(c.fluff, c.out ? 0 : step(3, 93, c.puff), c.fluff < c.puff * 0.01 ? 9.1 : 3.9, dt);
  if (c.out > 0 && (c.out = Math.max(0, c.out - dt)) === 0) {
    c.hp = c.stamina = 100;
    c.guard = 1.34;
    c.fury = 32;
    c.puff = 0;
    c.nap = c.napTime = c.stunTime = c.daze = c.stumble = 0;
    c.startDelay = 0.38;
    c.attackCD = 0.29;
    c.pushX = c.pushZ = c.speed = 0;
    if (game.field) respawn(game, c);
  }
}
export function bristle(c) {
  if (c.fluff < 0.002) return;
  c.act.pin = Math.max(c.act.pin, 0.9 * c.fluff);
  c.act.arch = Math.max(c.act.arch, 0.87 * c.fluff * (1 - 0.57 * step(0.6, 3.8, c.speed)));
}

function respawn(g, c) {
  const a = g.field;
  let best = -1,
    point;
  for (let j = 0; j < 10; j++) {
    const u = (j * TAU) / 10 + c.defeats;
    const p = { x: a.x + cos(u) * a.radius * 0.689, z: a.z + sin(u) * a.radius * 0.689 };
    let clearance = dist(p, { x: a.px, z: a.pz }) + 0.25;
    for (const q of g.cats) if (c !== q && !q.out) clearance = Math.min(clearance, dist(q, p));
    if (clearance > best) {
      point = p;
      best = clearance;
    }
  }
  Object.assign(c, point, {
    y: 0,
    vy: 0,
    ground: true,
    floor: 0,
    ride: -1,
    travel: 0,
    jump: 0,
    angle: Math.atan2(point.x - a.x, point.z - a.z),
  });
  c.beforeX = c.x;
  c.beforeZ = c.z;
  c.beforeY = 0;
}

export function enoughRoom(g, a, b) {
  return (
    !b.out &&
    !b.finish &&
    dist(a, b) < 3.52 &&
    openPath({ x: a.x, y: a.y + 0.29, z: a.z }, { x: b.x, y: b.y + 0.27, z: b.z }, 0.015, g.partitions)
  );
}

export function shout(game, c, repeat) {
  if (c.callBuff > 0) return;
  const battle = !!game.field;
  if (!battle && c.standoff < 0.32 && !c.lastHit && !c.recentPaw && !c.grudgeTime) return;
  c.callBuff = repeat ? 0.64 : 0.56;
  let count = 0;
  for (const q of game.cats) {
    if (c === q || !enoughRoom(game, c, q)) continue;
    tense(q, repeat ? 18 : 44, battle ? 5 : 0);
    count++;
    if (battle && !q.human) {
      q.grudge = c.i;
      q.grudgeTime = 1.86;
    }
  }
  tense(c, repeat ? 27 : 52, count ? (repeat ? 8 : 13) : 4);
  if (has(c, 'echo') && ++c.volley === 3) {
    c.volley = 0;
    shock(game, c, 'echo', 1.6, 18);
  }
}

function scoreHit(g, c, q, power, dmg, kind = 'paw', beat = 0) {
  const fight = !!g.field;
  if (kind !== 'kick' && q.move) interruptMove(g, q);
  const armored = q.puff >= 80;
  if (armored) {
    q.shielded = 0.36;
    q.puff = Math.max(0, q.puff - 48);
  }
  const damage = Math.max(1, Math.round(dmg * (armored ? 0.72 : 1)));
  const amount = Math.min(q.hp, damage);
  const rescue = amount >= q.hp && has(q, 'save') && !q.rescued;
  if (g.mode !== 'race') q.hp -= amount;
  tense(q, armored ? 9 : 33, 18);
  q.lastHit = 0.34;
  if (rescue) {
    q.rescued = true;
    q.hp = 32;
    activate(g, q, 'save');
  }
  if (c) {
    if (g.mode !== 'race') c.dealt += amount;
    q.grudge = c.i;
    q.grudgeTime = 2.06;
    if (kind === 'paw') {
      c.comboHits = Math.min(3, (c.chainCD ? c.comboHits : 0) + 1);
      c.chainCD = 1.65;
      c.recentPaw = 0.45;
      if (power) {
        c.fury = 0;
        if (has(c, 'mint')) heal(g, c, 'mint', 25);
      }
      tense(c, power ? 86 : 16, power ? 0 : 13);
    }
  }
  if (g.mode === 'race') return;
  g.event('damage', {
    p: q,
    attacker: c?.i ?? -1,
    amount,
    power,
    armored,
    kind,
    count: kind === 'paw' && c?.flurry ? 4 - c.flurry : beat,
  });
  if (!q.hp) {
    if (c) c.kos++;
    q.defeats++;
    q.out = fight ? 2.22 : 1.83;
    q.guard = q.out + 0.23;
    q.speed = q.swipe = q.windup = q.bufferPaw = q.dodging = q.jumpQueue = q.listen = 0;
    q.slamReady = false;
    q.flurry = q.riposte = q.strikeLock = q.chase = q.act.stamp = 0;
    q.heldCall = false;
    q.boosting = false;
    q.response = q.aim = null;
    q.fury = 0;
    q.struck = true;
    g.event('knockout', { p: q, attacker: c?.i ?? -1 });
    if (fight && c?.kos >= g.field.goal) g.field.ending = 0.69;
    speak(g, q, 'snarl');
  }
}

const has = (c, id) => c.skills?.includes(id);

function activate(g, c, id, radius = 0.654) {
  c.wave = 0.429;
  c.flash = id;
  c.waveX = c.x;
  c.waveZ = c.z;
  c.waveRadius = radius;
  c.waveColor = skillById(id).color;
  g.event('talent', { p: c, kind: id });
}
function heal(g, c, id, n) {
  const amount = Math.min(100 - c.hp, n);
  c.hp += amount;
  if (amount || id === 'parry') activate(g, c, id);
}
function shock(g, c, id, radius, base) {
  if (g.field.ending || c.out) return;
  activate(g, c, id, radius);
  for (const q of g.cats) {
    if (c === q || q.out || q.guard || q.dodging || dist(c, q) > radius) continue;
    if (id === 'stomp' && q.y > 0.17) continue;
    scoreHit(g, c, q, false, base, id);
    push(q, q.x - c.x, q.z - c.z, id === 'ram' ? 4.42 : 3.74, id === 'stomp' ? 3.19 : 1.66);
    if (!q.out) {
      q.guard = 0.28;
      q.stunTime = 0.139;
    }
    q.startled = 0.39;
  }
}
function tourSkills(g) {
  for (const c of g.cats) {
    if (c.out || g.field.ending) continue;
    if (c.slamReady && c.ground) {
      c.slamReady = false;
      shock(g, c, 'stomp', 1, 16);
    }
    if (has(c, 'ram') && c.boosting && !c.ramCD && c.speed > 2.68 && c.ground) {
      const target = g.cats.find(
        (q) =>
          q !== c &&
          !q.out &&
          !q.guard &&
          q.y < 0.19 &&
          dist(c, q) < 0.564 &&
          sin(c.angle) * (c.x - q.x) + cos(c.angle) * (c.z - q.z) > dist(c, q) * 0.63
      );
      if (target) {
        c.ramCD = 2;
        shock(g, c, 'ram', 0.57, 22);
      }
    }
  }
}

// Hit registration still goes through the animated pad, including the
// charged strike. Swinging at empty air never spends the full rage bar.
export function hit(g, c, q) {
  const battle = !!g.field;
  const power = !!c.powered && c.fury >= 100;
  const combo = c.comboHits >= 2;
  const airborne = c.y > q.y + 0.115;
  const fast = c.flurry > 1;
  const dmg = c.flurry ? (fast ? 12 : 25) : power ? 42 : airborne ? 26 : combo ? 22 : c.boosting ? 21 : 17;
  scoreHit(g, c, q, power, dmg);
  if (!battle) return;
  c.strikeLock = power ? 0.061 : fast ? 0.012 : 0.026;
  q.strikeLock = power ? 0.079 : 0.027;
  q.guard = q.out || (power ? 0.91 : fast ? 0.133 : 0.487);
  q.daze = power ? 0.29 : 0.163;
  q.stunTime = power ? 0.226 : 0.081;
  q.revenge = 0;
  q.response = null;
  if (fast) {
    q.pushX *= 0.31;
    q.pushZ *= 0.31;
    q.vy = Math.min(q.vy, 0.72);
  }
  if (power || q.out || c.flurry === 1) {
    push(q, q.x - c.x, q.z - c.z, 3.44);
    q.vy = power ? 2.93 : 2.34;
    q.ground = false;
    g.bump = Math.max(g.bump, 0.72);
  }
}

export function restFighter(g, c, dt) {
  c.speed = c.travel = c.side = 0;
  c.boosting = false;
  c.nap = damp(c.nap, c.ground ? (g.field ? step(0, 0.36, c.out) : 1) : 0, 9, dt);
  c.act.blink = c.nap * step(0.6, 0.96, c.out);
  c.x += c.pushX * dt;
  c.z += c.pushZ * dt;
}

export function leaderboard(g) {
  return [...g.cats].sort(
    (a, b) => b.kos - a.kos || b.dealt - a.dealt || b.hp - a.hp || a.defeats - b.defeats || a.i - b.i
  );
}

function opponent(g, c) {
  let best = Infinity,
    foe;
  for (const q of g.cats) {
    if (q === c || q.out) continue;
    const d = dist(q, c);
    const a = Math.atan2(c.x - q.x, c.z - q.z);
    const front = Math.cos(c.angle - a);
    const cost =
      d -
      0.21 * front -
      ((c.flurry || c.riposte) && c.counterTarget === q.i ? 0.67 : 0) +
      (q.guard > 0.31 ? 0.55 : 0) -
      (c.target === q.i ? 0.086 : 0) -
      (!c.human && c.grudgeTime && q.i === c.grudge ? 0.41 : 0) -
      (!c.human && q.kos >= 2 ? 0.23 : 0);
    if (cost < best) {
      foe = q;
      best = cost;
    }
  }
  c.target = foe?.i ?? -1;
  return foe;
}

export function recoverSwing(c) {
  // A missed swing leaves the front paw planted. Reward timing, even if
  // the attack button is held to keep an accessible auto-combo going.
  if (c.flurry && !c.out) {
    c.flurry--;
    if (c.flurry) {
      c.bufferPaw = 0.237;
      c.attackCD = 0;
      return;
    }
    c.attackCD = 0.386;
  }
  if (c.struck || c.out || c.dodging) return;
  c.stamina = Math.max(0, c.stamina - 17);
  c.tired = 0.33;
  c.attackCD = Math.max(c.attackCD, c.stamina < 18 ? 0.81 : 0.255);
  c.chainSwing = 1.25;
}
export function threatening(c, q, limit = 0.22) {
  return (
    q !== c &&
    !q.out &&
    dist(c, q) < (q.move === POUNCE ? 1.63 : 0.941) &&
    Math.abs(angleDiff(q.angle, Math.atan2(q.x - c.x, q.z - c.z))) < 0.862 &&
    ((moveThreat(q) > 0 && moveThreat(q) < limit) ||
      (q.windup > 0 && q.windup < limit) ||
      (q.swipe > 0.263 && !q.struck))
  );
}
function evade(g, c, x, z) {
  if (c.evadeCD > 0 || c.flurry || c.out || !c.ground || c.stamina < 19 || c.stunTime) return;
  c.evadeCD = 1.03;
  c.stamina -= 19;
  c.guard = Math.max(c.guard, 0.244);
  c.dodging = 0.245;
  c.bufferPaw = c.windup = c.swipe = 0;
  c.speed = 0;
  c.pushX = c.pushZ = 0;
  push(c, x, z, 5.6, 1.44);
  // A missed swing at another cat cannot trigger a counter. Both the
  // attack direction and the time to pad contact must threaten this cat.
  const attacker = g.cats.find((q) => threatening(c, q));
  const perfect = !!attacker;
  if (perfect) {
    c.fury = Math.min(100, c.fury + 28);
    if (has(c, 'parry')) {
      c.fury = 100;
      heal(g, c, 'parry', 18);
    }
    c.attackCD = 0;
    c.stamina = Math.min(100, c.stamina + 14);
    c.evadeCD = 0.65;
    const counter =
      c.human ||
      (g.level > 0 && g.random() < (g.level === 1 ? (attacker.repetition >= 2 ? 0.81 : 0.49) : 0.88));
    c.riposte = counter ? 0.927 : 0;
    c.counterTarget = attacker.i;
    if (!c.human && counter) c.bufferPaw = 0.66;
  }
  g.event('sidestep', { p: c, power: perfect });
}

// The six opponents share the same health, reach and hit rules. Vary
// their decisions, never the physics of a human-controlled breed.
const styles = [
  { dodge: 1, wind: 1, side: 0.3, close: 0.56 },
  { dodge: 0.78, wind: 1.24, side: 0.28, close: 0.67 },
  { dodge: 1.37, wind: 1.04, side: 0.24, close: 0.61 },
  { dodge: 1.12, wind: 1.05, side: 0.61, close: 0.64 },
  { dodge: 1.19, wind: 1.12, side: 0.08, close: 0.64 },
  { dodge: 0.69, wind: 0.92, side: 0.102, close: 0.535 },
];
function bot(g, c, q, dt) {
  const field = g.field,
    style = styles[c.id];
  if (!q || c.startDelay || c.flurry || c.chase || c.dodging) return {};
  const gap = dist(c, q);
  if (!c.botTalk && gap < 1.75 && !g.cats.some((b) => b.speak || b.heldCall)) {
    // An opponent voices its own state; it never echoes a player's input.
    const group = c.hp < 30 || q.windup ? 'hiss' : c.puff > 60 ? 'growl' : 'yowl';
    if (speak(g, c, group)) {
      shout(g, c, false);
      c.botTalk = g.random(4.5, 7.2);
    }
  }
  const sign = sin(g.elapsed * 0.81 + c.id * 4.253) > 0 ? 1 : -1;
  const toward = Math.atan2(c.x - q.x, c.z - q.z);
  if (c.windup > 0) {
    c.windup = Math.max(0, c.windup - dt);
    if (!c.windup) {
      c.bufferPaw = 0.131;
      c.attackCD = 0;
    }
    return {};
  }
  const dx = field.px - c.x,
    dz = field.pz - c.z;
  const dodge = g.map >= 2 && Math.hypot(dx, dz) < 0.69 && field.delay === 0;
  const threatened =
    (q.swipe > swipeDuration - 0.072 && gap < 0.852 && c.guard < 0.141) ||
    (q.move && threatening(c, q, 0.154));
  if ((dodge || threatened) && !c.evadeCD && !c.botStep && c.ground) {
    c.botStep = g.random(0.93, 1.41);
    const expected = q.chainSwing || q.comboHits >= 2 || q.repetition >= 3;
    const chance = expected ? [0.14, 0.68, 0.91][g.level] : [0.06, 0.273, 0.52][g.level];
    if (g.random() < (dodge ? 0.53 : Math.min(0.96, chance * style.dodge))) {
      if (dodge && g.map === 2) g.jump(c, true);
      else {
        evade(g, c, cos(toward) * sign - sin(toward) * 0.63, -sin(toward) * sign - cos(toward) * 0.63);
        if (c.dodging && threatened && g.level && !c.riposte) c.bufferPaw = 0.413;
      }
    }
  }
  if (
    !c.moveCD &&
    !c.attackCD &&
    !c.dodging &&
    !c.stunTime &&
    !c.swipe &&
    !c.bufferPaw &&
    c.ground &&
    c.stamina > 37 &&
    gap > 1.16 &&
    gap < 2.04 &&
    !q.guard &&
    g.level > 0 &&
    !c.botStep
  ) {
    c.botStep = 0.83;
    if (g.random() < (g.level === 1 ? 0.23 : 0.43)) {
      c.windup = 0.163;
      c.plan = POUNCE;
      return {};
    }
  }
  if (
    c.stamina >= 12 &&
    !c.attackCD &&
    !c.bufferPaw &&
    !c.swipe &&
    !c.stunTime &&
    !c.dodging &&
    gap < 0.854 &&
    q.guard < 0.213
  ) {
    c.plan = 0;
    if (!c.moveCD && c.stamina >= 28 && c.fury < 100 && g.random() < [0.18, 0.48, 0.68][g.level])
      c.plan = g.random() < (c.id % 2 ? 0.34 : 0.58) ? BOX : REACH;
    c.windup = [0.384, 0.23, 0.132][g.level] * style.wind + g.random(0, 0.071);
    return {};
  }
  // Sometimes contest the bonus instead of piling onto the nearest cat.
  if (
    ((g.map === 0 && c.fury < 61) || (g.map === 1 && c.hp < 68)) &&
    !field.delay &&
    gap > 0.93 &&
    Math.hypot(dx, dz) < 1.68
  ) {
    return { x: dx * 1.8, z: -dz * 1.8 };
  }
  const wary = c.attackCD > 0.43 && gap < 0.826 && dist(c, field) < field.radius * 0.78;
  const angle = toward + (wary ? sign * 2.41 : sign * (gap > 0.9 ? style.side : style.side * 0.51));
  const speed = wary ? 0.63 : clamp((gap - style.close) * 3.4) * [0.66, 0.841, 1][g.level];
  return { x: -sin(angle) * speed, z: cos(angle) * speed, boost: gap > 1.8 && g.level > 0 };
}

export function fightMove(g, c, input, dt) {
  const q = c.move ? g.cats[c.partner] : opponent(g, c);
  const buttons = c === g.player ? g.pressed : c.buttons;
  if (c.human) {
    calls(g, c, buttons, input);
    c.holdTime = input.pawHeld ? c.holdTime + dt : 0;
    if (buttons.paw || (input.pawHeld && q)) c.bufferPaw = 0.187;
  }
  if (c.strikeLock > 0) {
    // Hold just the participants on contact. The clock, bystanders,
    // network and voice scheduler continue during the impact frames.
    if (c.swipe > 0) c.swipe = Math.min(swipeDuration, c.swipe + dt * (c.flurry ? 1.9 : 1));
    return;
  }
  if (c.move && driveMove(g, c, buttons, dt)) return;
  const drive = c.human ? input : bot(g, c, q, dt);
  const yaw = drive.yaw ?? (c === g.player ? g.cameraYaw : 0);
  const x = (drive.x || 0) * cos(yaw) - (drive.z || 0) * sin(yaw);
  const z = -(drive.x || 0) * sin(yaw) - (drive.z || 0) * cos(yaw);
  const moving = Math.hypot(x, z);
  c.nap = damp(c.nap, 0, 18, dt);
  c.napTime = c.side = 0;
  if (c.human && buttons.dodge) evade(g, c, moving > 0.1 ? x : sin(c.angle), moving > 0.1 ? z : cos(c.angle));
  if (c.jumpQueue && c.ground && !c.jumpCooldown && !c.stunTime && !c.dodging) g.jump(c);
  if (c.riposte && c.bufferPaw && !c.dodging && !c.stunTime && q && dist(c, q) < 1.89) {
    c.flurry = 3;
    c.riposte = 0;
    c.windup = 0;
    c.attackCD = 0;
    c.bufferPaw = c.chase = 0.465;
    c.pushX = c.pushZ = 0;
    g.event('flurry', { p: c });
  }
  const attacking =
    c.bufferPaw > 0 && (c.stamina >= 12 || c.flurry) && !c.attackCD && !c.swipe && !c.dodging && !c.stunTime;
  const gap = q ? dist(c, q) : Infinity;
  const face = q ? Math.atan2(c.x - q.x, c.z - q.z) : c.angle;
  const lock = q && ((c.swipe && c.aim) || c.windup || (attacking && gap < (c.flurry ? 1.89 : 2.25)));
  const look = lock || moving < 0.06 ? face : Math.atan2(-x, -z);
  if (!c.dodging && !c.stunTime) {
    const turn = angleDiff(c.angle, look);
    c.lean = damp(c.lean, clamp(sin(turn) * 1.23, -1, 1), 12, dt);
    c.angle = dampAngle(c.angle, look, lock ? 32 : 18, dt);
  }
  if (attacking && tryMove(g, c, q, x, z, drive)) return;
  const assist = attacking && gap < (c.flurry ? 1.89 : 1.485) && gap > 0.624 && (moving < 0.29 || c.flurry);
  g.stamina(dt, c, drive.boost && moving > 0.2 && !c.stunTime);
  const pace = (c.boosting ? 4.13 : 2.59) * Math.min(1, moving);
  let speed = assist
    ? clamp((gap - 0.6) * (c.flurry ? 12 : 7), 0, c.flurry ? 5.4 : 3.5)
    : c.flurry
      ? 0
      : pace;
  if (c.swipe) speed *= 0.29;
  if (c.stunTime || c.dodging || c.windup) speed = 0;
  c.speed = damp(c.speed, speed, speed > 0 ? 19 : 29, dt);
  if (
    attacking &&
    (!lock || Math.abs(angleDiff(c.angle, face)) < 0.4) &&
    (!assist || gap < 0.733 || c.bufferPaw < 0.037)
  ) {
    c.plan = c.bufferPaw = 0;
    c.powered = +(!c.flurry && c.fury >= 100);
    if (c.human)
      c.repetition = input.pawHeld && !buttons.paw && g.time - c.lastSwipe < 0.89 ? c.repetition + 1 : 0;
    c.chase = 0;
    if (c.guard > 0.482) c.guard = 0;
    g.swipe(c);
    if (!c.human) c.attackCD = [1.14, 0.492, 0.383][g.level] + g.random(0.02, 0.214);
    else {
      const reaching = c.repetition >= 3 && moving < 0.14;
      c.attackCD = c.powered ? 0.679 : reaching ? 0.638 : 0.538;
    }
  }
  // A counter can run out of targets mid-combo, e.g. after a knockout.
  if (c.flurry && !c.swipe && !c.bufferPaw) c.flurry = 0;
  const hot = step(0.01, 0.218, c.windup);
  if (c.clash) {
    c.act.arch = Math.max(c.act.arch, c.clash * 2.46);
    c.act.pin = Math.max(c.act.pin, c.clash * 2.46);
  }
  c.act.arch = Math.max(c.act.arch, hot);
  c.act.pin = Math.max(c.act.pin, hot, c.dodging * 3.86);
  c.act.twist += 0.122 * hot;
  if (c.dodging) {
    c.pushX *= 1.087;
    c.pushZ *= 1.087;
  }
  c.x += (c.pushX - sin(c.angle) * c.speed) * dt;
  c.z += (c.pushZ - cos(c.angle) * c.speed) * dt;
  contain(g.field, c);
}

function contain(field, c) {
  const x = c.x - field.x,
    z = c.z - field.z,
    r = Math.hypot(x, z);
  if (r <= field.radius) return;
  c.x = field.x + (x * field.radius) / r;
  c.z = field.z + (z * field.radius) / r;
  const outward = (x * c.pushX + z * c.pushZ) / r;
  if (outward > 0) {
    c.pushX -= (x * 1.53 * outward) / r;
    c.pushZ -= (z * 1.53 * outward) / r;
  }
}

function floorEvent(g, c, a) {
  a.holder = c.i;
  a.echo = 0.39;
  g.event('arena', { p: c });
}
function rolling(g, a, dt) {
  const ball = g.map === 3;
  const speed = ball ? 2.63 : 1.79;
  if (!ball) {
    const turn = 0.63 * sin(g.elapsed * 0.89) + 0.22;
    const angle = Math.atan2(a.dz, a.dx) + turn * dt;
    a.dx = cos(angle) * speed;
    a.dz = sin(angle) * speed;
  }
  const x = (a.px += a.dx * dt),
    z = (a.pz += a.dz * dt);
  const vx = x - a.x,
    vz = z - a.z;
  const range = Math.hypot(vx, vz);
  const size = ball ? 0.165 : 0.323;
  const cap = a.radius - size * 0.77;
  if (range > cap) {
    a.px = a.x + (vx * cap) / range;
    a.pz = a.z + (vz * cap) / range;
    const angle = Math.atan2(vz, vx) + g.random(-0.767, 0.767);
    const s = speed * (ball ? 1.13 : 1);
    a.dx = -cos(angle) * s;
    a.dz = -sin(angle) * s;
    a.last = -1;
  }
  a.angle = Math.atan2(-a.dx, -a.dz);
  a.travel += dt * Math.hypot(a.dx, a.dz);
  for (const c of g.cats) {
    if (a.ending || c.out || c.hazardCD || c.dodging || a.last === c.i) continue;
    const x = c.x - a.px,
      z = c.z - a.pz;
    const gap = Math.hypot(x, z);
    if (gap > size + 0.425) continue;
    if (
      ball &&
      c.swipe > 0.14 &&
      c.swipe < 0.36 &&
      c.y < 0.213 &&
      sin(c.angle) * x + cos(c.angle) * z > 0.026
    ) {
      a.dx = -sin(c.angle) * 4.712;
      a.dz = -cos(c.angle) * 4.712;
      a.last = c.i;
      c.hazardCD = 0.351;
      floorEvent(g, c, a);
      continue;
    }
    if (gap > size + 0.113 || c.y > (ball ? 0.31 : 0.214)) continue;
    if (!ball && c.vy < -0.331 && c.y > 0.061) {
      c.fury = 100;
      c.vy = 2.8;
      c.hazardCD = 1.13;
      tense(c, 45);
      floorEvent(g, c, a);
      continue;
    }
    if (!c.guard) {
      c.hazardCD = 0.99;
      c.startled = 0.472;
      c.guard = 0.342;
      push(c, x, z, 3.24, 2.17);
      if (ball) scoreHit(g, g.cats[a.last], c, false, 17, 'ball');
      else {
        tense(c, 53, 9);
        c.stunTime = 0.197;
      }
      a.last = -1;
      a.dx = -a.dx * 0.917;
      a.dz = -a.dz * 0.917;
      g.event('bumpArena', { p: c });
    }
  }
}

export function clashPaws(game, a, b) {
  // Two real pad contacts within the same wind-up block both attacks.
  // There is no first-seat advantage, including over a LAN connection.
  for (const [c, q] of [
    [a, b],
    [b, a],
  ]) {
    if (c.move) interruptMove(game, c);
    c.struck = true;
    c.guard = 0.29;
    c.clash = 0.354;
    c.strikeLock = 0.063;
    c.flurry = c.comboHits = c.chainCD = 0;
    c.attackCD = 0.41;
    tense(c, 17, 19);
    push(c, c.x - q.x, c.z - q.z, 2.1, 1.44);
  }
  game.event('clash', { p: a, other: b.i });
  speak(game, a, 'hiss');
}
export function resolveTechniques(g, dt) {
  resolveMoves(g, dt, scoreHit, clashPaws);
}

export function roundTick(g, dt) {
  const a = g.field;
  for (const c of g.cats) contain(a, c);
  if (a.tour) tourSkills(g);
  const t = g.elapsed + a.round * 2.71;
  a.echo = Math.max(0, a.echo - dt);
  a.delay = Math.max(0, a.delay - dt);
  if (!a.ending) {
    if (g.map === 0) {
      const phi = t * 0.94 + sin(t * 2.33) * 0.73;
      a.px = a.x + sin(phi) * a.radius * 0.726;
      a.pz = a.z + cos(phi * 1.71) * a.radius * 0.499;
      if (!a.delay)
        for (const c of g.cats) {
          if (c.out || c.y > 0.1 || Math.hypot(c.x - a.px, c.z - a.pz) > 0.316) continue;
          a.delay = 2.7;
          tense(c, 28, 38);
          floorEvent(g, c, a);
          break;
        }
    } else if (g.map === 1) {
      a.px = a.x + sin(t * 0.491) * 1.02;
      a.pz = a.z + cos(t * 0.628) * 0.86;
      let solo = null;
      for (const c of g.cats) {
        if (c.out || c.y > 0.15 || Math.hypot(c.x - a.px, c.z - a.pz) > 0.538) continue;
        if (solo) {
          solo = null;
          break;
        }
        solo = c;
      }
      a.holder = solo?.i ?? -1;
      if (solo && (a.beat += dt) > 0.477) {
        a.beat = 0;
        solo.hp = Math.min(100, solo.hp + 4);
        tense(solo, 2, 3);
        if (a.delay <= 0) {
          floorEvent(g, solo, a);
          a.delay = 1.88;
        }
      }
    } else rolling(g, a, dt);
  }
  if ((a.ending && (a.ending -= dt) <= 0) || g.elapsed >= a.limit) {
    for (const c of g.cats) if (c.move) interruptMove(g, c);
    g.phase = 'result';
    const order = leaderboard(g);
    order.forEach((c, i) => {
      if (c.card) c.card.rank = c.card.finalRank = i + 1;
    });
    g.event('result', { stats: g.summary() });
  }
}
export function scoreBattle(s, g) {
  const p = g.player,
    id = g.skin;
  const w = leaderboard(g)[0] === p;
  const key = 'arena' + id;
  const rec = s.records[key] || {};
  const wins = w ? 1 : 0;
  const count = (n) => (Number.isSafeInteger(n) && n >= 0 ? n : 0);
  const card = {
    games: count(rec.games) + 1,
    kos: count(rec.kos) + p.kos,
    wins: count(rec.wins) + wins,
    clear: (count(rec.clear) & 15) | (w ? 1 << g.map : 0),
    streak: w ? count(rec.streak) + 1 : 0,
  };
  s.records[key] = card;
  return card;
}
