import { backLength, headDepth, swayAt, swipeReach, swipeDuration } from './gait.js';
import { clamp, sin, cos, mix, dist, TAU, step } from './math.js';
import { solids } from './level.js';
import { blocked } from './occlusion.js';
import { coats } from './coats.js';

// Cat coordinates use -Z for the nose. Keep the shoulder line and hips
// distinct so a sideways paw need not pass through the other cat's centre.
const along = [0, 0.059, -0.139];
const radii = [0.092, 0.099, 0.098];
export function width(c) {
  return coats[c.id]?.build ?? 1;
}
export function profile(c, i, out) {
  const speed = c.travel ?? c.speed;
  const run = Math.max(c.jump * 0.79, clamp(speed * 1.41) * (1 - c.nap));
  const head = !i;
  let length = along[i],
    sway = 0;
  if (head) {
    const gallop = step(1.46, 2.38, speed);
    const fast = run * gallop * (1 - c.jump);
    const walk = run * (1 - gallop) * (1 - c.jump);
    const phase = c.phase * TAU,
      effect = (1 - c.nap) * (1 - c.jump * 0.42);
    const arch = c.act.arch * effect,
      groom = c.act.groom * effect;
    const slash = c.swipe ? swipeReach(1 - c.swipe / swipeDuration) : 0;
    const half = backLength(fast, phase, c.jump, c.nap, arch, c.act.flinch * effect);
    length = headDepth(half, run, c.jump, c.nap, c.act.flinch * effect, arch, c.aim?.clap ? slash : 0);
    const yaw =
      (1 - c.nap) * c.attention +
      c.act.twist * effect +
      groom * 0.169 +
      (c.aim ? -c.aim.side * 0.195 : 0.086) * slash +
      0.12 * c.lean +
      0.15 * c.nap;
    sway = swayAt(walk, phase, c.lean, c.aim, slash, groom) - 0.062 * sin(yaw);
  }
  if (head) length -= 0.087 * (c.act.stand || 0);
  const sn = sin(c.angle),
    cs = cos(c.angle);
  out.x = c.x - sn * length + cs * sway;
  out.z = c.z - cs * length - sn * sway;
  out.y = c.y + mix(head ? 0.35 - 0.043 * run : 0.224, head ? 0.089 : 0.094, c.nap);
  out.y +=
    (head ? 0.139 : i === 1 ? 0.12 : -0.016) * (c.act.stand || 0) -
    0.04 * (c.act.held || 0) -
    0.083 * (c.act.tuck || 0);
  out.r = radii[i] * (head ? 1 + (width(c) - 1) * 0.51 : width(c));
  return out;
}

// The moving pad and a moving target are reduced to one relative segment.
// A fast pass through a small collider can start and end outside the sphere.
export function swept(a, b, p, dx = 0, dy = 0, dz = 0, vertical = 1) {
  const x = a.x - p.x + dx,
    y = (a.y - p.y + dy) * vertical,
    z = a.z - p.z + dz;
  const vx = b.x - a.x - dx,
    vy = (b.y - a.y - dy) * vertical,
    vz = b.z - a.z - dz;
  const t = clamp(-(vx * x + vy * y + vz * z) / Math.max(1e-10, vx * vx + vy * vy + vz * vz));
  return (x + vx * t) ** 2 + (y + vy * t) ** 2 + (z + vz * t) ** 2;
}

const ray = {};
export function openPath(a, b, pad = 0.014, blocks = solids) {
  ray.x = a.x;
  ray.y = a.y;
  ray.z = a.z;
  ray.tx = b.x;
  ray.ty = b.y;
  ray.tz = b.z;
  for (const block of blocks) if (blocked(ray, block, pad)) return false;
  return true;
}

const point = {},
  shoulder = {};
function origin(c) {
  shoulder.x = c.x - sin(c.angle) * 0.134;
  shoulder.z = c.z - cos(c.angle) * 0.134;
  shoulder.y = c.y + 0.223;
  return shoulder;
}

// Select a side at wind-up. Reach is limited by a shoulder and two links,
// not by a large damage radius. The sweep can still miss a moving target.
export function aimPaw(game, c) {
  const sn = sin(c.angle),
    cs = cos(c.angle);
  let best = Infinity,
    aim = null;
  for (const q of game.cats) {
    if (q === c || q.finish || q.out || dist(c, q) > 0.774 || Math.abs(q.y - c.y) > 0.31) continue;
    const f = (c.x - q.x) * sn + (c.z - q.z) * cs;
    if (f < -0.107) continue;
    for (let i = 0; i < 3; i++) {
      profile(q, i, point);
      const x = (point.x - c.x) * cs - (point.z - c.z) * sn;
      const z = (point.z - c.z) * cs + (point.x - c.x) * sn;
      const y = point.y - c.y;
      if (y < -0.019 || y > 0.451 || z > 0.038) continue;
      const side = x > 0.006 ? 1 : -1;
      const dx = x - 0.057 * side,
        dz = z + 0.182;
      const d = Math.hypot(dx, dz, 0.62 * (y - 0.215));
      const cost = d + i * 0.017;
      if (d > 0.514 || best <= cost || !openPath(origin(c), point, 0.02)) continue;
      const reach = Math.min(1, 0.254 / Math.max(d, 0.001));
      aim = {
        target: q.i,
        leg: side > 0 ? 1 : 0,
        side,
        x: 0.057 * side + dx * reach,
        y: clamp(y - 0.022, 0.079, 0.308),
        z: -0.182 + dz * reach,
        step: clamp((d - 0.295) * 0.91, 0, 0.168),
      };
      best = cost;
    }
  }
  return aim;
}

export function padHit(c, q, prev, pad) {
  if (q === c || q.finish || q.out || q.guard > 0 || dist(c, q) > 0.811 || Math.abs(q.y - c.y) > 0.427)
    return false;
  if (!openPath(origin(c), pad, 0.019)) return false;
  const dx = q.x - (q.beforeX ?? q.x),
    dz = q.z - (q.beforeZ ?? q.z),
    dy = q.y - (q.beforeY ?? q.y);
  for (let i = 0; i < 3; i++) {
    profile(q, i, point);
    if (swept(prev, pad, point, dx, dy, dz, i === 0 ? 0.94 : 0.82) > (point.r + 0.052) ** 2) continue;
    if (openPath(origin(c), point, 0.021)) return true;
  }
  return false;
}

// Integrate a brief, decaying sideways impulse even when the target is idle.
// Race steering consumes only the lateral component, so no hit skips a gate.
export function push(c, x, z, speed, hop = 0) {
  const k = speed / Math.max(0.002, Math.hypot(x, z));
  c.pushX = clamp((c.pushX || 0) + k * x, -3.64, 3.64);
  c.pushZ = clamp((c.pushZ || 0) + k * z, -3.64, 3.64);
  if (hop && c.ground && c.nap < 0.67) {
    c.ground = false;
    c.vy = hop;
    c.afterJump = 0;
    c.ride = -1;
  }
}
export function recoil(c, dt) {
  const fade = Math.exp(-12.3 * dt);
  c.pushX = Math.abs(c.pushX) > 0.01 ? c.pushX * fade : 0;
  c.pushZ = Math.abs(c.pushZ) > 0.01 ? c.pushZ * fade : 0;
}
