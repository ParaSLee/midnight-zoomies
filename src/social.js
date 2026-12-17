import { angleDiff, clamp, sin, cos, dist, step, PI } from './math.js';
import { pawAt, swipeDuration } from './gait.js';
import { aimPaw, openPath, push, swept } from './impact.js';
import { visible } from './navigation.js';
import { hit, tense } from './battle.js';
import { speak } from './voices.js';

// Timings are measured by the simulation, including during replays and when
// the renderer skips a frame. Targets are seat numbers, never object cycles.
const blank = () => ({
  age: 0,
  arch: 0,
  pin: 0,
  jaw: 0,
  stamp: 0,
  groom: 0,
  flinch: 0,
  twist: 0,
  blink: 0,
  offer: 0,
});
export function resetSocial(c) {
  c.act = blank();
  c.response = c.aim = c.excursion = c.pad = null;
  c.pushX = c.pushZ = c.guard = c.socialCD = c.personCD = c.prank = c.revenge = 0;
  c.chatCD = c.brushTime = c.startled = c.claws = c.nudge = 0;
  c.listener = -1;
}

const facing = (a, b) => Math.atan2(a.x - b.x, a.z - b.z);
const visibleAbove = (a, b) =>
  openPath({ x: a.x, y: a.y + 0.239, z: a.z }, { x: b.x, y: b.y + 0.262, z: b.z }, 0.018);
const near = (a, b, r) =>
  b && !b.finish && Math.abs(a.y - b.y) < 0.39 && dist(a, b) < r && visibleAbove(a, b);
const beat = (t, a, b, c, d) => step(a, b, t) * (1 - step(c, d, t));

function react(c, kind, target, duration, delay = 0) {
  c.response = { kind, target: target.i, age: -delay, duration, stage: 0 };
  c.rest = 0;
  c.listener = target.i;
  c.listen = duration + delay;
  c.prank = 0;
  c.socialCD = Math.max(c.socialCD, duration + 1.08);
}

export function callCompanions(game, caller) {
  const free = game.mode === 'free';
  const range = free ? 4.74 : 3.38;
  const listeners = [];
  for (const c of game.cats) {
    if (
      c === caller ||
      c.finish ||
      c.out ||
      c.commandLock ||
      c.heldCall ||
      c.chatCD > 0 ||
      c.guard > 0.33 ||
      c.speak > 0.54
    )
      continue;
    const d = Math.hypot(dist(c, caller), c.y - caller.y);
    if (d >= range || !visible(c, caller, 0.024, game.partitions)) continue;
    listeners.push({ c, d });
  }
  listeners.sort((a, b) => a.d - b.d);
  for (let i = 0; i < listeners.length; i++) {
    const { c, d } = listeners[i];
    const delay = 0.02 + 0.036 * d + i * 0.158;
    react(c, 'wu', caller, free ? 2.17 : 1.61, delay);
    c.chatCD = delay + (free ? 2.74 : 2.13);
    if (!free) c.wobble = Math.max(c.wobble, 0.428);
  }
  if (listeners.length) {
    caller.chorus = listeners.length;
    game.event('chorus', { p: caller, count: listeners.length });
  }
  return listeners.length;
}

export function greet(c, target, seconds) {
  react(c, 'greet', target, seconds);
}

function flinch(c, x, z, intensity) {
  c.startled = 0.472;
  c.nudge = Math.sign(x * cos(c.angle) - z * sin(c.angle)) || 1;
  c.stumble = Math.max(c.stumble, 0.221 * intensity);
  c.rest = 0;
  c.nap = Math.min(c.nap, 0.37);
  c.napTime = 0;
  c.listen = 0;
}

export function catSlap(game, c, q, p) {
  const x = q.x - c.x,
    z = q.z - c.z;
  const rival = !q.human;
  q.guard = rival ? 1.02 : 1.27;
  q.daze = game.mode === 'race' ? 0.37 : 0.236;
  q.wobble = 0.41;
  q.speed *= 0.41;
  q.boostLock = Math.max(q.boostLock, 0.286);
  flinch(q, x, z, 1.26);
  push(q, x, z, game.mode === 'race' ? 2.62 : 1.94, 1.27);
  c.claws++;
  hit(game, c, q);
  c.socialCD = Math.max(0.91, c.socialCD);
  game.event('slap', {
    p: q,
    attacker: c.i,
    at: { x: p.x, y: p.y, z: p.z },
    skin: q.id,
    counter: !!c.counter,
  });
  if (c.counter) speak(game, c, 'back', 'voice', {}, 1, !c.human);
  speak(game, q, ['oops', 'why', 'cat19', 'brawl', 'mad', 'cat9'][(q.id + c.claws) % 6]);
  if (game.field || q.out) return;
  if (c.human) game.award(55, game.mode === 'race' ? '抢位' : '猫猫拳', q, true, c);
  if (q.human) {
    q.response = null;
    if (q === game.player) game.bump = Math.max(game.bump, 0.47);
  } else if (!c.counter && q.revenge <= 0) {
    react(q, 'retort', c, 1.84);
    q.revenge = 3.86;
  } else react(q, 'wash', c, 1.41);
}

// Show the prompt once the pad is clearly raised. Keep accepting a touch
// during its descent. Contact, facing and distance are still checked live.
export function offering(c, accepting = false) {
  return (
    !c.human &&
    !c.swipe &&
    (c.act.groom > 0.381 || (c.response?.kind === 'wu' && c.act.offer > (accepting ? 0.06 : 0.79)))
  );
}

// Opposing strokes can meet before either paw reaches the other face.
// The two cats aim slightly above the midpoint. Only a real contact
// between the moving pads resolves a high five. Moving away still dodges.
function meet(c, at, start = true) {
  const x = at.x - c.x,
    z = at.z - c.z;
  const a = c.aim;
  a.x = x * cos(c.angle) - z * sin(c.angle);
  a.z = z * cos(c.angle) + x * sin(c.angle);
  a.y = at.y - c.y;
  a.clap = true;
  if (start) c.swipe = Math.max(c.swipe, swipeDuration - 0.012);
}

export function canMeet(c, q) {
  if (
    !c.ground ||
    c.speed > 1.52 ||
    c.napTime ||
    c.finish ||
    !q?.ground ||
    q.napTime ||
    q.speed > 1.52 ||
    q.finish ||
    q.guard ||
    c.guard
  )
    return false;
  const d = dist(c, q);
  if (d < 0.442 || d > 0.713 || Math.abs(c.y - q.y) > 0.121) return false;
  return (
    Math.abs(angleDiff(c.angle, facing(c, q))) <= 0.668 && Math.abs(angleDiff(q.angle, facing(q, c))) <= 0.668
  );
}
export function offerPaw(game, c) {
  if ((!game.field && game.mode !== 'free') || !c.aim) return;
  const q = game.cats[c.aim.target];
  if (!canMeet(c, q)) return;
  // A grooming friend already has one paw raised and may play along.
  if (!game.field && c.human && offering(q, true)) {
    react(q, 'clap', c, 0.59);
    game.swipe(q, true);
    return;
  }
  if (q.swipe < swipeDuration - 0.078 || q.struck || q.aim?.target !== c.i) return;
  const at = { x: (q.x + c.x) / 2, z: (q.z + c.z) / 2, y: Math.min(c.y, q.y) + 0.312 };
  if (!openPath({ ...c, y: c.y + 0.275 }, at) || !openPath({ ...q, y: q.y + 0.275 }, at)) return;
  meet(c, at);
  meet(q, at);
}

const paw1 = {},
  paw2 = {};
export function resolvePaws(game) {
  for (const a of game.cats) {
    if (!a.aim?.clap || !a.swipe || a.struck || a.finish) continue;
    const b = game.cats[a.aim.target];
    if (b.i < a.i || !b.aim?.clap || b.aim.target !== a.i || b.struck || b.finish || !b.swipe) continue;
    const t = 1 - Math.max(a.swipe, b.swipe) / swipeDuration;
    // Follow a small change in stance during the wind-up. Once the pad
    // starts its outward stroke, the other cat can still dodge it.
    if (t < 0.147 && dist(a, b) < 0.718 && a.ground && b.ground) {
      const at = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, y: Math.min(a.y, b.y) + 0.312 };
      meet(a, at, false);
      meet(b, at, false);
    }
    if (t < 0.194 || t > 0.5) continue;
    pawAt(a, a.aim.leg, paw1);
    pawAt(b, b.aim.leg, paw2);
    if (swept(a.pad, paw1, paw2, paw2.x - b.pad.x, paw2.y - b.pad.y, paw2.z - b.pad.z) > 0.078 ** 2) continue;
    if (!openPath(paw1, paw2, 0.009)) continue;
    if (game.field) {
      // Two real pad contacts within the same wind-up block both attacks.
      // There is no first-seat advantage, including over a LAN connection.
      for (const [c, q] of [
        [a, b],
        [b, a],
      ]) {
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
      speak(game, a, 'wait');
      speak(game, b, 'why');
      continue;
    }
    for (const [c, q] of [
      [a, b],
      [b, a],
    ]) {
      c.struck = true;
      c.guard = Math.max(c.guard, 0.55);
      c.socialCD = Math.max(c.socialCD, 1.47);
      if (!c.human) react(c, 'clap', q, 0.817);
      else {
        c.response = null;
        c.listen = 0;
      }
      push(c, c.x - q.x, c.z - q.z, 0.59, 0.71);
    }
    game.event('clap', { p: a, other: b.i });
    speak(game, a, 'peace', 'voice', {}, 1.06, !a.human);
    speak(game, b, 'deal', 'voice', {}, 1, true);
    const human = a.human ? a : b.human ? b : null;
    if (human) game.award(86, '默契击掌', human, true, human);
  }
}

// In free play two cats can make up, then one of them changes its mind.
// A dash sends both sideways. Never start an endless NPC vendetta.
export function catBump(game, a, b, speed, nx, nz) {
  if (game.mode !== 'free' || a.socialCD > 0 || b.socialCD > 0) return;
  if (speed > 2.22) {
    for (const [c, other, sign] of [
      [a, b, 1],
      [b, a, -1],
    ]) {
      if (c.napTime > 0) continue;
      react(c, 'crab', other, 1.15);
      push(c, nx * sign, nz * sign, 1.63, 1.42);
      c.socialCD = 2.8;
    }
    game.event('spring', { p: a, other: b.i });
    speak(game, a, 'launch');
  } else if (speed > 0.11) {
    const victim = a.human ? b : a,
      friend = victim === a ? b : a;
    if (!victim.human && !victim.response) react(victim, 'wash', friend, 1.54);
  }
}

// The hand, a moving shoe and a resting cat have different reactions.
export function touched(game, c, kind, nx, nz, speed) {
  if (c.personCD > 0 && kind !== 'caught') return;
  const calm = kind !== 'caught' && (c.napTime > 0 || (speed < 0.39 && kind !== 'foot'));
  const soft = kind === 'perch' || calm;
  c.personCD = soft ? 1.73 : 1.08;
  game.owner.recoil = Math.max(game.owner.recoil, soft ? 0.26 : 0.88);
  game.owner.surprise = Math.max(game.owner.surprise, soft ? 0.23 : 0.69);
  if (soft) {
    c.brushTime = 1.19;
    c.nudge = Math.sign(nx * cos(c.angle) - nz * sin(c.angle)) || 1;
  } else {
    c.response = null;
    tense(c, 64, 15);
    flinch(c, nx, nz, 1.23);
    c.speed *= 0.63;
    const catchHand = kind === 'caught';
    push(
      c,
      nx,
      nz,
      catchHand ? 2.86 : clamp(0.94 + speed * 0.35, 0.94, 2.34),
      game.mode === 'race' ? 0 : catchHand ? 1.83 : 1.39
    );
  }
  speak(
    game,
    c,
    soft
      ? 'cat52'
      : kind === 'caught'
        ? 'please'
        : kind === 'foot'
          ? 'ouch'
          : kind === 'hand'
            ? 'why'
            : 'cat20'
  );
  game.event('touch', { p: c, kind: calm && kind !== 'perch' ? 'rub' : kind, skin: c.id, soft });
}

export function socialTick(game, c, dt) {
  const a = c.act;
  a.arch = a.pin = a.jaw = a.groom = a.stamp = a.twist = a.blink = a.flinch = 0;
  a.offer = Math.max(0, a.offer - dt * 7.2);
  const free = game.mode === 'free';
  const r = c.response;
  if (r) {
    const other = game.cats[r.target];
    const t = (r.age += dt);
    a.age = t;
    if (!other || t > r.duration || other.finish || (r.kind === 'greet' && dist(other, c) > 2.91)) {
      c.response = null;
      c.listen = 0;
      c.listener = -1;
    } else if (t >= 0) {
      const gap = dist(c, other);
      const sign = sin(angleDiff(c.angle, facing(c, other))) > 0 ? 1 : -1;
      const mild = c.human || !free;
      if (r.kind === 'wu') {
        // A freeze, ears back, the long falling "lao-wu", hiss and an
        // involuntary little burst of jaw chatter. Replies never call again.
        const u = t * (free ? 1 : 1.35);
        const arc = beat(u, 0.073, 0.43, 1.51, 2.156);
        a.arch = arc * (mild ? 0.58 : 1);
        a.pin = beat(u, 0.018, 0.194, 1.71, 2.126);
        a.twist = (mild ? 0.47 : 0.11) * sign * arc;
        a.jaw =
          beat(u, 0.46, 0.642, 0.93, 1.108) * (0.87 + 0.13 * sin(u * 18)) +
          0.94 * beat(u, 1.116, 1.17, 1.32, 1.4) +
          (0.3 + 0.28 * cos((u - 1.48) * 42)) * beat(u, 1.399, 1.49, 1.94, 2.062);
        if (u >= 0.481 && r.stage === 0) {
          r.stage++;
          const choice = ['wu', 'where', 'quiet', 'wu'][c.replyIndex++ % 4];
          speak(game, c, choice, 'answer', { source: r.target }, free ? 1.02 : 1.36);
        }
        if (u >= 1.122 && r.stage === 1) {
          r.stage++;
          speak(game, c, 'cat' + (44 + (c.id % 4)), 'huff', {}, 1.36);
        }
        if (u >= 1.41 && r.stage === 2) {
          r.stage++;
          if (!c.commandLock)
            speak(
              game,
              c,
              ['nei', 'chatter', 'pair', 'nei'][(c.replyIndex - 1) % 4],
              'chew',
              {},
              free ? 1.07 : 1.16,
              true
            );
        }
        if (!mild) {
          if (other.human && c.ground) a.offer = beat(u, 0.412, 0.648, 1.405, 1.724) * step(0.92, 0.729, gap);
          a.stamp = beat(u, 0.894, 1.054, 1.081, 1.198);
          if (u >= 1.199 && r.stage < 4 && !r.stamped && c.ground) {
            r.stamped = true;
            game.event('stamp', { p: c });
            if (gap > 0.72 && near(c, other, 2.31)) push(c, other.x - c.x, other.z - c.z, 1.68);
          }
          if (u >= 1.74 && !r.leapt && gap < 1.92 && c.ground) {
            r.leapt = true;
            if (c.id === 1) push(c, c.x - other.x, c.z - other.z, 2.36, 1.741);
            if (c.id === 3) {
              push(c, other.z - c.z, c.x - other.x, 2.61, 1.728);
              react(c, 'crab', other, 0.93);
              c.nudge = 1;
            }
            if (c.id === 4) react(c, 'wash', other, 1.26);
            if (c.id === 5 && near(c, other, 0.674) && !other.napTime && c.swipe <= 0) game.swipe(c, true);
          }
        }
      } else if (r.kind === 'crab') {
        a.pin = a.arch = beat(t, 0, 0.178, 0.651, 1.12);
        a.twist = sign * 0.42 * a.arch;
      } else if (r.kind === 'wash' || r.kind === 'retort') {
        const back = r.kind === 'retort';
        const wash = !back || c.id === 4;
        const quick = c.id === 2 || c.id === 5;
        const when = back ? (quick ? 0.514 : 0.826) : 1.09;
        a.arch = back ? beat(t, 0.092, 0.364, 0.761, 1.257) : 0;
        a.pin = back ? beat(t, 0.015, 0.138, 0.94, 1.31) : 0;
        if (free && wash) {
          a.groom = beat(t, 0.21, 0.52, 0.852, 1.074);
          a.blink = a.groom * 0.69;
          a.jaw = a.groom * 0.36 * (0.5 + 0.5 * sin(27 * t));
          if (t > 0.43 && !r.washed) {
            r.washed = true;
            game.event('groom', { p: c });
            speak(game, c, c.id === 4 ? 'rare' : 'wash');
          }
        }
        if (
          t >= when &&
          t < when + 0.46 &&
          !r.stage &&
          c.swipe <= 0 &&
          !other.napTime &&
          (!wash || (!back && c.id !== 4)) &&
          near(c, other, 0.721) &&
          aimPaw(game, c)?.target === other.i
        ) {
          r.stage++;
          game.swipe(c, true);
        }
      }
    }
  }
  if (c.startled > 0) {
    const t = 0.472 - c.startled;
    a.flinch = beat(t, -0.021, 0.066, 0.135, 0.472);
    a.twist = -c.nudge * a.flinch * 0.47;
    a.arch = Math.max(a.arch, a.flinch * 0.823);
    a.pin = Math.max(a.pin, a.flinch);
    a.blink = beat(t, 0, 0.037, 0.092, 0.172);
    a.jaw = Math.max(a.jaw, 0.86 * beat(t, 0, 0.076, 0.148, 0.264));
  }
  if (c.brushTime > 0) {
    const w = sin((PI * c.brushTime) / 1.19);
    a.blink = Math.max(a.blink, 0.861 * w);
    a.twist += c.nudge * 0.341 * w;
  }
  if (!game.field && !c.out && !c.human && !r && !c.socialCD && !c.guard && c.ground && c.nap < 0.1) {
    const other = game.cats.find((q) => q.human && !q.napTime && near(c, q, 0.704));
    if (!other) c.prank = 0;
    else if (free && (c.prank += dt) > 0.41) react(c, 'wash', other, 1.57);
    else if (!free && c.revenge > 0 && aimPaw(game, c)?.target === other.i) {
      game.swipe(c, true);
      c.socialCD = 3.16;
    }
  }
}
