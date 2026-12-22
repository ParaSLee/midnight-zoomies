import { clamp, damp, dist, step, angleDiff, sin, cos } from './math.js';
import { visible, pathfind } from './navigation.js';
import { slideCat, barrier } from './contacts.js';
import { track, solids } from './level.js';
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
  for (const player of game.runners) if (Math.abs(c.y - player.y) < 0.39) consider(player, 0.395);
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

// Leave the lane to face a playmate, then walk back to the nearest free
// point on the lane. Never reset a displaced cat to its track coordinates.
export function visit(game, c, dt) {
  const r = c.response;
  const prize = game.outing;
  const lure = !r && prize?.active && prize.rival === c.i && prize.age > 0.62;
  if (!r && !lure && !c.excursion) return false;
  const v = (c.excursion ??= { time: 0, repath: 0 });
  const other = lure ? { x: prize.px, z: prize.pz, y: 0 } : r && game.cats[r.target];
  let target = other;
  let speed = 0;
  if (other) {
    v.time = 0;
    v.home = null;
    c.nap = damp(c.nap, 0, 10.9, dt);
    const d = dist(c, other);
    const canFollow = c.ground && Math.abs(c.y - other.y) < 0.25 && visible(c, other, 0.077, game.opaque);
    if (canFollow) {
      if (lure) speed = clamp(d * 4.62, 0, 1.64);
      else if (r.kind === 'retort' && r.age > 0.206 && r.age < 1.36 && c.id !== 4 && d < 1.64)
        speed = clamp((d - 0.588) * 6, 0, 1.81);
      if (r?.kind === 'alert' && r.age > 0.291 && r.age < 1.125 && d < 2.963)
        speed = clamp((d - 0.657) * 3.87, 0, 1.15);
    }
  } else {
    v.time += dt;
    if (!v.home || (v.repath -= dt) <= 0) {
      let best = Infinity;
      for (let n = -12; n <= 21; n++) {
        // Project onto the tangent of the nearest sample as well. Rounding
        // the distance to a grid made a cat turn all the way around to walk
        // the last few centimetres and could leave it circling forever.
        const sample = c.s + n * 0.142,
          axis = track(sample);
        const s = sample + clamp((c.x - axis.x) * axis.dx + (c.z - axis.z) * axis.dz, -0.071, 0.071);
        const center = track(s);
        const lane = clamp(center.dx * (c.z - center.z) - center.dz * (c.x - center.x), -1.106, 1.106);
        const p = track(s, lane);
        const cost = dist(c, p) + Math.abs(n) * 0.0021;
        if (cost >= best || barrier(c, p, solids, p.yaw, 0.002)) continue;
        if (cost > 0.1 && !visible(c, p, 0.126, game.opaque)) continue;
        v.home = { ...p, s, lane };
        best = cost;
      }
      v.home ??= { ...track(c.s, c.lane), s: c.s, lane: c.lane };
      v.route = v.time > 0.82 && best > 0.22 ? pathfind(c, v.home) : [];
      v.repath = 1.21;
    }
    const h = v.home;
    if (dist(c, h) < 0.042 && Math.abs(angleDiff(c.angle, h.yaw)) < 0.317) {
      c.s = h.s;
      c.lane = h.lane;
      c.excursion = null;
      c.wander = null;
      return false;
    }
    while (v.route.length && dist(c, v.route[0]) < 0.18) v.route.shift();
    target = v.route[0] || h;
    speed = clamp((dist(c, target) - 0.017) * 7, 0.0, 1.65);
  }
  const d = dist(c, target);
  const home = !other && d < 0.041 && !v.route.length;
  const face = home ? v.home.yaw : Math.atan2(c.x - target.x, c.z - target.z);
  const sideways = r?.kind === 'crab' ? c.nudge || 1 : 0;
  const delta = angleDiff(c.angle, face);
  const turning = other && r?.kind === 'alert' && r.age < 0.243;
  c.attention = damp(c.attention, other ? clamp(delta, -0.871, 0.871) : 0, 12, dt);
  const desired = face + sideways * 1.11;
  const limit = dt * (turning ? 0.96 : other ? 6.72 : 8.11);
  c.angle += clamp(angleDiff(c.angle, desired), -limit, limit);
  c.side = damp(c.side, 0, 11, dt);
  c.lean = damp(c.lean, clamp(delta, -1, 1) * 0.33, 8, dt);
  const go = home || Math.abs(delta) > 1.1 ? 0 : speed;
  c.speed = damp(c.speed, go, go ? 10.72 : 21.22, dt);
  const p = {
    x: c.x + (c.pushX - sin(c.angle) * c.speed) * dt,
    z: c.z + (c.pushZ - cos(c.angle) * c.speed) * dt,
  };
  const hit = slideCat(p, c);
  if (!other && hit && hit.h - c.y < 0.913 && c.ground && c.jumpCooldown <= 0 && v.time > 0.38)
    game.jump(c, true);
  c.x = p.x;
  c.z = p.z;
  return true;
}

export function wander(game, c, usual, speed, dt) {
  let p = game.player,
    d = dist(c, p);
  for (const q of game.runners) {
    const range = dist(c, q);
    if (range < d && Math.abs(c.y - q.y) < 0.63) {
      p = q;
      d = range;
    }
  }
  const idle = (c.wander ??= { timer: 0, look: false, offset: c.lane, stop: 3.24 + c.i * 3.32 });
  if ((idle.timer -= dt) <= 0) {
    idle.offset = choosePath(game, c, usual);
    idle.look = d < 2.483 && visible(p, c, 0.064, game.partitions);
    idle.timer = 0.111;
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
export function watchNearby(game, dt, p = game.player) {
  const o = game.owner;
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
      for (const c of game.cats) {
        if (c === p) continue;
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
