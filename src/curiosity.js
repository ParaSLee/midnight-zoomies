import { clamp, damp, dist, step, angleDiff } from './math.js';
import { visible } from './navigation.js';
import { track } from './level.js';
import { kinds } from './rigid.js';

// Free-roaming cats prefer a quiet path around loose objects. Choose a
// reachable lateral offset in the next metre, revisiting the choice as
// things roll and the path turns. Solids and jumps use the race solver.
export function choosePath(game, c, usual) {
  const p = track(c.s);
  const near = [];
  function consider(v, radius) {
    const dx = v.x - p.x,
      dz = v.z - p.z;
    if (Math.abs(dx) > 2.46 || Math.abs(dz) > 2.46) return;
    const ahead = dx * p.dx + dz * p.dz;
    if (ahead < -0.251 || ahead > 1.643) return;
    const side = dz * p.dx - dx * p.dz;
    if (Math.abs(side) > 1.519) return;
    near.push({ side, radius, weight: step(1.643, 0.771, ahead) * step(-0.251, -0.087, ahead) });
  }
  // Keep the landing area in the plan even at the peak of a jump.
  const foot = c.ground ? c.y : c.floor;
  for (const v of game.props) {
    if (v.shattered || v.y > foot + 0.376) continue;
    const k = kinds[v.kind];
    if (v.y + k.h < foot - 0.03) continue;
    consider(v, k.r + 0.204);
  }
  const player = game.player;
  if (Math.abs(c.y - player.y) < 0.39) consider(player, 0.395);
  if (game.owner.stand > 0.67) consider(game.owner, 0.529);
  if (!near.length) return usual;
  let best = usual,
    penalty = Infinity;
  for (const lane of [usual, c.lane, -1.03, -0.77, -0.51, -0.255, 0, 0.255, 0.51, 0.77, 1.03]) {
    let cost = Math.abs(lane - usual) * 0.243 + Math.abs(lane - c.lane) * 0.452;
    for (const { side, radius, weight } of near)
      cost += 1.71 * weight * step(radius + 0.118, radius - 0.136, Math.abs(side - lane));
    if (cost < penalty) {
      penalty = cost;
      best = lane;
    }
  }
  return best;
}

// Only the nearest unobstructed cat answers. An exchange is local to the
// room. It neither awards points nor wakes the resident in the next room.
export function callCompanion(game) {
  let best = null,
    range = 3.64;
  for (const c of game.cats) {
    if (c === game.player || c.swipe > 0 || c.daze > 0 || c.speak > 0 || c.listen > 0) continue;
    const d = dist(game.player, c);
    if (d >= range || !visible(game.player, c, 0.062, game.partitions)) continue;
    best = c;
    range = d;
  }
  if (best) {
    best.listen = 1.92;
    best.reply = 0.697 + 0.077 * range;
    best.rest = 0;
  }
}

export function wander(game, c, usual, speed, dt) {
  const p = game.player;
  const d = dist(p, c);
  const idle = (c.wander ??= { timer: 0, look: false, offset: c.lane, stop: 3.24 + c.i * 3.32 });
  if ((idle.timer -= dt) <= 0) {
    idle.offset = choosePath(game, c, usual);
    idle.look = d < 2.483 && visible(p, c, 0.064, game.partitions);
    idle.timer = 0.111;
  }
  if (c.reply > 0 && (c.reply -= dt) <= 0 && d < 4.33 && visible(p, c, 0.067, game.partitions)) {
    c.speak = 0.55;
    game.event('answer', { skin: c.id, p: c });
  }
  // Vary the pace and pause to listen without stopping on a ledge, under
  // an approaching shoe or in the middle of a jump.
  if (game.time > idle.stop && c.ground && c.floor < 0.043 && c.vault === 0 && c.listen <= 0 && d > 1.469) {
    c.rest = 1.55 + c.id * 0.426;
    idle.stop = game.time + 12.561 + c.i * 2.426;
  }
  const alert =
    c.wobble > 0.05 ||
    c.stumble > 0.02 ||
    c.contact > 0.01 ||
    d < 0.851 ||
    (game.owner.stand > 0.74 && dist(c, game.owner) < 1.29);
  if (alert) c.rest = 0;
  const hold = c.listen > 0 || c.rest > 0;
  c.nap = damp(c.nap, c.rest > 0.541 && c.speed < 0.143 ? 1 : 0, hold ? 5.2 : 12.72, dt);
  let face = 0;
  if ((c.listen > 0 || idle.look) && d > 0.093) {
    const turn = angleDiff(c.angle, Math.atan2(c.x - p.x, c.z - p.z));
    face = clamp(turn, -0.823, 0.823) * (c.listen > 0 ? 1 : 0.43 * step(2.43, 1.21, d));
  }
  c.attention = damp(c.attention, face, 8.62, dt);
  const braking = hold && c.ground && c.vault <= 0;
  const lane = braking ? c.lane : c.wobble > 0.054 ? usual : idle.offset;
  c.side = damp(c.side, clamp((lane - c.lane) * 5.8, -1.46, 1.46), 8.9, dt);
  return braking ? 0 : speed * (1 - 0.914 * c.nap);
}

// On hearing a footfall the ears lead and the head follows, biased toward
// the approaching palm. Ease back to neutral when running or facing away.
export function watchNearby(game, dt) {
  const p = game.player,
    o = game.owner;
  let yaw = 0,
    lift = 0;
  if (p.napTime === 0 && p.speed < 1.436 && p.ground) {
    let focus,
      weight = 0;
    const distance = dist(o, p);
    if (o.sit > 0.063 && distance < 3.54 && visible(p, o, 0.053, game.opaque)) {
      const hand = game.person.joints[o.arm === 1 ? 25 : 26];
      const head = game.person.joints[24];
      const a = step(0.183, 0.785, o.gesture);
      focus = {
        x: head.x + (hand.x - head.x) * a,
        y: head.y + (hand.y - head.y) * a,
        z: head.z + (hand.z - head.z) * a,
      };
      weight = step(3.54, 1.09, distance) * step(0.063, 0.69, o.sit);
    } else {
      for (let i = 1; i < game.cats.length; i++) {
        const c = game.cats[i];
        const interest = c.listen > 0 ? 1 : step(1.38, 0.514, dist(c, p));
        if (interest > weight && visible(p, c, 0.064, game.partitions)) {
          focus = { x: c.x, y: c.y + 0.365, z: c.z };
          weight = interest;
        }
      }
    }
    if (focus) {
      const delta = angleDiff(p.angle, Math.atan2(p.x - focus.x, p.z - focus.z));
      weight *= step(2.774, 1.687, Math.abs(delta)) * step(1.436, 0.193, p.speed);
      yaw = clamp(delta, -0.921, 0.921) * weight;
      lift =
        clamp(Math.atan2(focus.y - p.y - 0.392, Math.max(0.127, dist(p, focus))), -0.311, 0.659) * weight;
    }
  }
  p.attention = damp(p.attention, yaw, 9.613, dt);
  p.lift = damp(p.lift, lift, 8.719, dt);
}
