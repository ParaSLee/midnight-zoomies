import { clamp, dampAngle, dist, mix, step, sin, cos, angleDiff, PI } from './math.js';
import { openPath, padHit, push, swept } from './impact.js';
import { pawAt } from './gait.js';

// Seat numbers are stable in both replays and network snapshots. A hold
// belongs to exactly one pair and never disables collisions with a third cat.
export const POUNCE = 1,
  BOX = 2,
  REACH = 3,
  GRIP = 4,
  PINNED = 5;
export const moveNames = ['', '飞扑', '站拍', '擒抱', '连蹬', '挣脱'];
export const moveFields = ['move', 'moveTime', 'partner', 'moveCD'];
export const motionFields = ['stand', 'reach', 'tuck', 'right', 'left', 'roll', 'kickL', 'kickR', 'held'];
export function prepareMoves(c) {
  c.move = c.moveTime = c.moveCD = c.holdTime = c.sequence = c.plan = 0;
  c.partner = -1;
  c.grip = null;
  for (const k of motionFields) c.act[k] = 0;
}

const facing = (c, q) => Math.atan2(c.x - q.x, c.z - q.z);
const envelope = (t, a, b, c, d) => step(a, b, t) * (1 - step(c, d, t));
const clear = (c, q) =>
  openPath({ x: c.x, y: c.y + 0.251, z: c.z }, { x: q.x, y: q.y + 0.245, z: q.z }, 0.039);
export const paired = (a, b) => a.move >= GRIP && b.move >= GRIP && a.partner === b.i && b.partner === a.i;

function finish(c, delay, failed = false) {
  c.move = c.moveTime = c.bufferPaw = c.plan = 0;
  c.grip = null;
  c.partner = -1;
  c.attackCD = Math.max(c.attackCD, delay);
  c.pads = null;
  if (failed) c.tired = Math.max(c.tired, 0.31);
}

function release(g, a, b, escape = false) {
  if (!paired(a, b)) return;
  const dx = b.x - a.x,
    dz = b.z - a.z;
  finish(a, escape ? 0.41 : 0.27);
  finish(b, escape ? 0.05 : 0.23);
  if (a.out || b.out) return;
  push(a, -dx, -dz, escape ? 2.61 : 1.56, 0.91);
  push(b, dx, dz, escape ? 3.21 : 3.52, escape ? 1.33 : 1.84);
  b.guard = Math.max(b.guard, escape ? 0.34 : 0.29);
  if (escape) {
    b.evadeCD = 1.04;
    b.stamina -= 15;
    b.dodging = 0.167;
    g.event('sidestep', { p: b, kind: 'escape', power: false });
  }
}

export function interruptMove(g, c) {
  if (!c.move) return;
  const q = g.cats[c.partner];
  if (q && paired(c, q)) {
    if (c.move === GRIP) release(g, c, q);
    else release(g, q, c);
  } else finish(c, 0.28, true);
}

export function tryMove(g, c, q, dx, dz, drive) {
  if (
    !q ||
    c.moveCD ||
    !c.ground ||
    c.flurry ||
    c.riposte ||
    c.fury >= 100 ||
    q.out ||
    q.guard > 0.31 ||
    q.move >= GRIP ||
    c.stamina < 25
  )
    return false;
  const gap = dist(c, q);
  const face = facing(c, q);
  const forward = -sin(face) * dx - cos(face) * dz;
  if (gap > 2.25 || forward < -0.28 || !clear(c, q)) return false;
  let move = 0;
  if (gap >= 0.93 && (c.human || c.plan === POUNCE)) move = POUNCE;
  else if (gap < 0.93 && q.ground && Math.abs(q.y - c.y) < 0.12) {
    if (!c.human) move = c.plan === POUNCE ? 0 : c.plan;
    else if (drive.pawHeld && c.holdTime >= 0.33) {
      move = forward > 0.33 || (forward > -0.09 && c.sequence % 2) ? REACH : BOX;
    }
  }
  if (!move || Math.abs(angleDiff(c.angle, face)) > 0.54) return false;
  c.move = move;
  c.moveTime = c.windup = c.bufferPaw = c.chase = c.jumpQueue = c.plan = 0;
  c.partner = q.i;
  c.aim = null;
  c.struck = c.boosting = false;
  c.speed = 0;
  c.stamina -= move === POUNCE ? 21 : move === BOX ? 19 : 24;
  c.moveCD = move === POUNCE ? 1.58 : move === BOX ? 1.42 : 1.92;
  c.boostLock = 0.35;
  if (move !== POUNCE) c.sequence++;
  if (c.guard > 0.482) c.guard = 0;
  c.lastSwipe = g.time;
  c.moveYaw = face;
  c.moveSpeed = clamp((gap - 0.568) / 0.307, 1.2, 5.54);
  c.moveMask = 0;
  c.pads = [pawAt(c, 0), pawAt(c, 1)];
  g.event('technique', { p: c, other: q.i, kind: moveNames[move] });
  return true;
}

export function moveThreat(c) {
  if (c.move === POUNCE) return 0.42 - c.moveTime;
  if (c.move === BOX) return (c.moveTime < 0.28 ? 0.231 : 0.435) - c.moveTime;
  if (c.move === REACH) return 0.241 - c.moveTime;
  return Infinity;
}

// At 90 Hz all cats decide and move first. Only then resolve paw paths and
// decide who caught whom. Neither a locked target nor proximity implies a hit.
export function driveMove(g, c, buttons, dt) {
  const q = g.cats[c.partner];
  if (!q || q.out || c.out || c.stunTime || c.clash) {
    interruptMove(g, c);
    return false;
  }
  const t = (c.moveTime += dt);
  c.jumpQueue = c.bufferPaw = c.speed = 0;
  c.boosting = false;
  c.lean *= 0.82;
  if (c.move >= GRIP) {
    if (!paired(c, q)) {
      finish(c, 0.16);
      return false;
    }
    if (
      c.move === PINNED &&
      !c.evadeCD &&
      c.stamina >= 15 &&
      ((c.human && buttons.dodge) || (!c.human && t >= c.breakAt))
    )
      c.grip.escape = true;
    return true;
  }
  const gap = dist(c, q);
  // A pounce commits to direction and speed at takeoff. Sidestepping or
  // moving backwards with sufficient room makes both paws miss.
  const leap = c.move === POUNCE;
  if (t <= 0.105) c.moveYaw = dampAngle(c.moveYaw, facing(c, q), 15, dt);
  c.angle = dampAngle(c.angle, c.moveYaw, 29, dt);
  let stride = 0;
  if (leap) {
    if (t >= 0.128 && t - dt < 0.128) {
      c.ground = false;
      c.vy = 2.37;
      c.afterJump = 0;
      c.jumpCooldown = 0.417;
      g.event('spring', { p: c, other: q.i });
    }
    if (t >= 0.128 && t < 0.456 && !c.struck) stride = c.moveSpeed;
  } else if (t < 0.25 && gap > 0.561) stride = Math.min(2.53, (gap - 0.551) * 13.6);
  c.x += (c.pushX - sin(c.angle) * stride) * dt;
  c.z += (c.pushZ - cos(c.angle) * stride) * dt;
  if ((leap && t > 0.568) || (c.move === BOX && t > 0.674) || (c.move === REACH && t > 0.426)) {
    finish(c, c.struck ? 0.17 : 0.29, !c.struck);
  }
  return true;
}

function attach(g, c, q) {
  const grip = {
    gap: dist(c, q),
    yaw: facing(c, q),
    side: (c.i + q.i) % 2 ? 1 : -1,
    escape: false,
    count: 0,
  };
  for (const cat of [c, q]) {
    cat.move = cat === c ? GRIP : PINNED;
    cat.partner = cat === c ? q.i : c.i;
    cat.grip = grip;
    cat.pads = null;
    cat.moveTime = cat.swipe = cat.windup = cat.jumpQueue = cat.bufferPaw = cat.plan = 0;
    cat.speed = cat.travel = cat.pushX = cat.pushZ = cat.vy = cat.flurry = cat.riposte = 0;
    cat.aim = cat.response = null;
    cat.boosting = false;
    cat.struck = true;
  }
  q.breakAt = q.human || g.random() >= [0.04, 0.29, 0.56][g.level] ? Infinity : g.random(0.278, 0.542);
  g.event('technique', { p: c, other: q.i, kind: moveNames[GRIP] });
}

function wriggle(g, c, q, dt, scoreHit) {
  const grip = c.grip;
  const t = c.moveTime;
  if (
    !paired(c, q) ||
    q.out ||
    c.out ||
    !c.ground ||
    !q.ground ||
    dist(c, q) > 0.77 ||
    !clear(c, q) ||
    grip.escape
  ) {
    release(g, c, q, grip.escape);
    return;
  }
  const inward = sin(grip.yaw),
    back = cos(grip.yaw);
  const u = step(0, 0.222, t);
  const gap = mix(grip.gap, 0.383, step(0.04, 0.221, t)) + 0.074 * Math.max(c.act.kickL, c.act.kickR);
  const mx = (c.x + q.x) * 0.5,
    mz = (c.z + q.z) * 0.5;
  const shift = Math.min(1, 23 * dt);
  c.x = mix(c.x, mx + inward * gap * 0.5, shift);
  c.z = mix(c.z, mz + back * gap * 0.5, shift);
  q.x = 2 * mx - c.x;
  q.z = 2 * mz - c.z;
  c.angle = dampAngle(c.angle, grip.yaw + grip.side * 1.33 * u, 32, dt);
  q.angle = dampAngle(q.angle, grip.yaw + PI - grip.side * 0.26 * u, 27, dt);
  const beats = [0.247, 0.414, 0.58];
  if (t >= beats[grip.count]) {
    const blow = grip.count++;
    if (dist(c, q) <= 0.508 && q.guard <= 0 && Math.abs(c.y - q.y) < 0.12) {
      scoreHit(g, c, q, false, blow === 2 ? 17 : 10, 'kick', blow + 1);
      g.event('slap', { p: q, attacker: c.i, skin: q.id, kind: 'kick', count: blow + 1 });
      q.startled = 0.239;
      q.act.flinch = 0.68;
      c.fury = Math.min(100, c.fury + 6);
      if (q.out) {
        release(g, c, q);
        push(q, -inward, -back, 2.56, 1.63);
        return;
      }
    }
  }
  if (t > 0.715) release(g, c, q);
}

function striking(c, which, lead = 0) {
  const t = c.moveTime;
  if (c.move === POUNCE) return t >= 0.308 - lead && t < 0.496;
  if (c.move === REACH) return t >= 0.158 - lead && t < 0.326;
  return c.move === BOX && (which ? t >= 0.363 - lead && t < 0.515 : t >= 0.165 - lead && t < 0.32);
}
// Check mutual sweeps before committing damage in seat order. The small
// lead lets two paws clash on approach but cannot pull a cat into range.
function mutual(a, b) {
  if (
    a.partner !== b.i ||
    b.partner !== a.i ||
    !b.move ||
    b.move >= GRIP ||
    a.out ||
    b.out ||
    a.struck ||
    b.struck ||
    a.dodging ||
    b.dodging ||
    a.guard ||
    b.guard ||
    !a.pads ||
    !b.pads ||
    dist(a, b) > 0.93 ||
    !clear(a, b)
  )
    return false;
  for (let i = 0; i < 2; i++)
    if (striking(a, i, 0.062)) {
      const p = pawAt(a, i);
      for (let j = 0; j < 2; j++)
        if (striking(b, j, 0.062)) {
          const q = pawAt(b, j),
            prev = b.pads[j];
          if (
            swept(a.pads[i], p, q, q.x - prev.x, q.y - prev.y, q.z - prev.z) < 0.096 ** 2 &&
            openPath(p, q, 0.009)
          )
            return true;
          if (striking(a, i) && striking(b, j) && padHit(a, b, a.pads[i], p) && padHit(b, a, prev, q))
            return true;
        }
    }
  return false;
}

function contact(g, c, q, which, scoreHit) {
  const leap = c.move === POUNCE,
    grab = c.move === REACH;
  const prev = c.pads[which];
  const point = pawAt(c, which);
  c.pads[which] = point;
  const slot = c.move === BOX ? 1 << which : 1;
  if (
    !striking(c, which) ||
    c.moveMask & slot ||
    q.dodging ||
    q.move >= GRIP ||
    !padHit(c, q, prev, point) ||
    !clear(c, q)
  )
    return;
  if (grab && (!q.ground || dist(c, q) > 0.711 || Math.abs(q.y - c.y) > 0.105)) return;
  c.moveMask |= slot;
  c.struck = true;
  if (grab) {
    attach(g, c, q);
    return;
  }
  const second = which === 1 && !leap;
  const amount = leap ? 28 : second ? 19 : 13;
  scoreHit(g, c, q, false, amount, leap ? 'pounce' : 'box', second ? 2 : 1);
  c.fury = clamp(c.fury + (leap ? 17 : 9), 0, 100);
  c.chainCD = 1.38;
  c.comboHits = Math.min(3, c.comboHits + 1);
  c.claws++;
  q.guard = q.out || (leap || second ? 0.382 : 0.128);
  q.stunTime = leap ? 0.172 : 0.071;
  q.startled = 0.344;
  q.windup = q.bufferPaw = 0;
  q.daze = 0.162;
  if (leap || second || q.out) push(q, q.x - c.x, q.z - c.z, leap ? 3.6 : 2.71, leap ? 2.18 : 1.67);
  g.event('slap', {
    p: q,
    attacker: c.i,
    skin: q.id,
    at: point,
    kind: leap ? 'pounce' : 'box',
    count: second ? 2 : 1,
  });
}

// A loose cat can interrupt a grapple. A winner or a lost partner must
// always release the other side, including on the last simulation tick.
export function resolveMoves(g, dt, scoreHit, clash) {
  if (!g.field.ending)
    for (const a of g.cats) {
      if (!a.move || a.move >= GRIP || a.i >= a.partner) continue;
      const b = g.cats[a.partner];
      if (b && mutual(a, b)) clash(g, a, b);
    }
  for (const c of g.cats) {
    if (!c.move) continue;
    const q = g.cats[c.partner];
    if (!q || c.out || q.out || c.stunTime || g.field.ending) {
      interruptMove(g, c);
      continue;
    }
    if (c.move === GRIP) wriggle(g, c, q, dt, scoreHit);
    else if (c.move !== PINNED) {
      contact(g, c, q, 0, scoreHit);
      if (c.move && c.move < GRIP && !q.out) contact(g, c, q, 1, scoreHit);
    }
  }
}

// Rig, trajectory sweeps and both renderers share the same normalized curves.
export function poseMove(c, dt) {
  const a = c.act,
    t = c.moveTime;
  for (const k of motionFields) {
    a[k] *= 1 - clamp(dt * 22);
    if (Math.abs(a[k]) < 0.001) a[k] = 0;
  }
  if (!c.move) return;
  a.pin = Math.max(a.pin, 0.78);
  switch (c.move) {
    case POUNCE:
      a.tuck = envelope(t, 0, 0.093, 0.132, 0.219);
      a.reach = envelope(t, 0.206, 0.323, 0.43, 0.554);
      break;
    case BOX:
      a.stand = envelope(t, 0, 0.17, 0.493, 0.671);
      a.left = envelope(t, 0.101, 0.222, 0.251, 0.342);
      a.right = envelope(t, 0.303, 0.423, 0.452, 0.56);
      break;
    case REACH:
      a.reach = envelope(t, 0, 0.223, 0.3, 0.416);
      break;
    case GRIP:
      a.roll = c.grip.side * envelope(t, 0, 0.206, 0.594, 0.831);
      a.kickL = envelope(t, 0.147, 0.247, 0.266, 0.328) + envelope(t, 0.472, 0.58, 0.6, 0.693);
      a.kickR = envelope(t, 0.306, 0.414, 0.429, 0.516);
      a.arch *= 0.39;
      break;
    case PINNED:
      a.held = envelope(t, 0, 0.146, 0.587, 0.814);
      a.stamp = a.held * (0.51 + 0.23 * sin(t * 27));
      break;
  }
}
