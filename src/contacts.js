import { sin, cos, clamp, step, dist, damp } from './math.js';
import { solids, bed, track, vacuumTop } from './level.js';
import { pillowTop } from './surfaces.js';
import { blocked } from './occlusion.js';
import { stridePhase } from './gait.js';

const ends = [-0.179, 0, 0.139];
const axes = [0.088, 0.102, 0.099];
const pushPoint = { x: 0, z: 0 };

// The nose can hang over a book while the forepaws still have to clear it.
// Probe centres are in metres from the cat's origin along its forward axis.
// The same profile drives anticipation, lateral separation and wall sliding.
const offsets = [0, 0.143, 0.224, -0.135];
const radii = [0.106, 0.092, 0.079, 0.093];
const levels = [0.064, 0.065, 0.278, 0.071];

function testProfile(c, p, blocks, angle, pad, solve) {
  const sx = -sin(angle),
    sz = -cos(angle);
  const reach = 0.043 * clamp((c.travel ?? c.speed) * 0.65);
  let hit;
  const n = solve ? 4 : 3;
  const passes = solve ? 3 : 1;
  for (let pass = 0; pass < passes; pass++) {
    let moved = false;
    for (let j = 0; j < blocks.length; j++) {
      const ob = blocks[j];
      if (c.y + 0.061 > ob.h) continue;
      const w = ob.w * 0.5,
        d = ob.d * 0.5;
      if (Math.abs(p.x - ob.x) > w + 0.398 + pad || Math.abs(p.z - ob.z) > d + 0.398 + pad) continue;
      for (let i = 0; i < n; i++) {
        const h = levels[i] * (1 - 0.634 * c.nap);
        if (c.y + h >= ob.h) continue;
        const r = radii[i] + pad;
        const k = offsets[i] + (i === 2 ? reach : i === 1 ? 0.298 * reach : 0);
        const x = p.x + sx * k - ob.x,
          z = p.z + sz * k - ob.z;
        if (Math.abs(x) >= w + r || Math.abs(z) >= d + r) continue;
        if (ob.robot) {
          if (x * x + z * z < (ob.radius + r) ** 2) return ob;
          continue;
        }
        const dx = x - clamp(x, -w, w),
          dz = z - clamp(z, -d, d);
        const l2 = dx * dx + dz * dz;
        if (l2 >= r * r) continue;
        if (!solve) return ob;
        hit = ob;
        if (l2 > 0.0000001) {
          const excess = (r + 0.00002) / Math.sqrt(l2) - 1;
          p.x += dx * excess;
          p.z += dz * excess;
        } else {
          // A very fast heading change can put a secondary probe just inside
          // a corner. Keep the body on the same side it approached from.
          const px = c.x - ob.x,
            pz = c.z - ob.z;
          if (w - Math.abs(px) < d - Math.abs(pz)) p.x += (Math.sign(px) || 1) * (w + r + 0.00002) - x;
          else p.z += (Math.sign(pz) || 1) * (d + r + 0.00002) - z;
        }
        moved = true;
      }
    }
    if (!moved) break;
  }
  return hit;
}
export function barrier(c, p, blocks, angle = c.angle, pad = 0) {
  return testProfile(c, p, blocks, angle, pad, false);
}
export function slideCat(p, c) {
  return testProfile(c, p, solids, c.angle, 0, true);
}

// Top of a horizontal capsule under a paw. A standing calf or a swinging
// forearm cannot act like a staircase. Contact falls off at the rounded edges.
export function supportHeight(game, c, base) {
  if (
    base >= bed.h - 0.018 &&
    Math.abs(c.x - bed.x) < bed.w * 0.5 + 0.02 &&
    Math.abs(c.z - bed.z) < bed.d * 0.5 + 0.076
  ) {
    base = Math.max(base, pillowTop(c));
  }
  const top = bedHeight(game, c, base);
  c.onOwner = top > base + 0.025;
  c.ride = -1;
  if (top > 0.245) return top;
  let h = top;
  for (let i = 0; i < game.robots.length; i++) {
    const p = game.robots[i];
    if (Math.abs(p.x - c.x) > 0.5 || Math.abs(p.z - c.z) > 0.5) continue;
    const y = vacuumTop(c, p, 0.151);
    if (y > h) {
      h = y;
      if (y > 0.139 && c.y < y + 0.046 && c.vy <= 0) c.ride = i;
    }
  }
  return h;
}
export function bedHeight(game, c, base) {
  if (game.owner.stand > 0.43 || base < bed.h - 0.06 || dist(c, game.owner) > 1.38) return base;
  let top = base;
  for (const { a, b, radius: r, support } of game.person.capsules) {
    if (!support || Math.abs(b.y - a.y) > dist(a, b) * 0.85 + 0.02) continue;
    const dx = b.x - a.x,
      dz = b.z - a.z;
    const t = clamp(((c.x - a.x) * dx + (c.z - a.z) * dz) / (dx * dx + dz * dz + 0.000001));
    const d = Math.hypot(c.x - a.x - dx * t, c.z - a.z - dz * t);
    if (d > r + 0.098) continue;
    const y = a.y + (b.y - a.y) * t;
    const height = y + Math.sqrt(Math.max(0, r * r - Math.max(0, d - 0.044) ** 2));
    if (height > base + 0.372 || (c.y + 0.15 < height && !c.ground)) continue;
    top = Math.max(top, base + (height - base) * (1 - step(r * 0.52, r + 0.098, d)));
  }
  return top;
}

function move(game, c, dx, dz, bias = 0) {
  const fromX = c.x,
    fromZ = c.z;
  if (game.mode === 'free' && c === game.player) {
    pushPoint.x = fromX + dx;
    pushPoint.z = fromZ + dz;
    slideCat(pushPoint, c);
    c.x = pushPoint.x;
    c.z = pushPoint.z;
  } else {
    const axis = track(c.s, c.lane);
    const push = -axis.dz * dx + axis.dx * dz;
    const lateral = Math.abs(push) < 0.38 * Math.hypot(dx, dz) && bias ? bias * Math.hypot(dx, dz) : push;
    const next = clamp(c.lane + lateral, -1.126, 1.126);
    if (c.lane === next) return 0;
    const p = track(c.s, next);
    if (barrier(c, p, solids)) return 0;
    c.lane = next;
    c.x = p.x;
    c.z = p.z;
  }
  return Math.hypot(c.x - fromX, c.z - fromZ);
}

// A low bed need not hide a cat on top, but do not reach across the
// nightstand toward a cat on the floor behind it.
export function clearReach(o, c, blocks = solids) {
  const ray = { x: o.x, y: 1.01, z: o.z, tx: c.x, ty: c.y + 0.322, tz: c.z };
  return !blocks.some((b) => blocked(ray, b, 0.071));
}

// The reach is a telegraph. Only the moving palm segment can tag a cat.
// Test against the same three volumes used for physical separation before
// the contact solver moves them apart. A dresser may obscure the lower arm.
export function palmContact(person, side, c, blocks = solids) {
  const i = side === 1 ? 15 : 23;
  const wrist = person.joints[i],
    tip = person.joints[side === 1 ? 25 : 26];
  const dx = tip.x - wrist.x,
    dy = tip.y - wrist.y,
    dz = tip.z - wrist.z;
  const inv = 1 / Math.max(0.000001, dx * dx + dy * dy + dz * dz);
  const sx = sin(c.angle),
    sz = cos(c.angle);
  for (let j = 0; j < 3; j++) {
    const x = c.x + sx * ends[j],
      y = c.y + (j === 0 ? 0.282 : 0.215) * (1 - 0.54 * c.nap),
      z = c.z + sz * ends[j];
    const t = clamp(((x - wrist.x) * dx + (y - wrist.y) * dy + (z - wrist.z) * dz) * inv);
    const px = wrist.x + t * dx,
      py = wrist.y + t * dy,
      pz = wrist.z + t * dz;
    if ((px - x) ** 2 + (py - y) ** 2 * 0.72 + (pz - z) ** 2 > (axes[j] + 0.042) ** 2) continue;
    const elbow = person.joints[i - 1];
    const reach = { x: elbow.x, y: elbow.y, z: elbow.z, tx: x, ty: y, tz: z };
    if (!blocks.some((b) => blocked(reach, b, 0.038))) return true;
  }
  return false;
}

function personContact(game, c) {
  const o = game.owner;
  if (dist(o, c) > 1.55 || c.onOwner || (o.sit < 0.11 && c.y >= bed.h - 0.041)) return;
  const sx = sin(c.angle),
    sz = cos(c.angle);
  let depth = 0,
    nx = 0,
    nz = 0;
  for (const { a, b, radius: r } of game.person.capsules) {
    if (c.y > Math.max(a.y, b.y) + r - 0.012 || c.y + 0.395 < Math.min(a.y, b.y) - r) continue;
    const dx = b.x - a.x,
      dy = b.y - a.y,
      dz = b.z - a.z;
    const scale = 1 / (dx * dx + dy * dy + dz * dz + 0.000001);
    for (let i = 0; i < 3; i++) {
      const h = i === 0 ? 0.282 : 0.215;
      let x = c.x + sx * ends[i] - a.x,
        y = c.y + h * (1 - 0.54 * c.nap) - a.y,
        z = c.z + sz * ends[i] - a.z;
      const t = clamp((x * dx + y * dy + z * dz) * scale);
      x -= t * dx;
      y -= t * dy;
      z -= t * dz;
      const sum = axes[i] + r;
      const overlap = sum * sum - y * y * 0.72;
      if (overlap <= x * x + z * z) continue;
      const l = Math.hypot(x, z) || 0.0001;
      const f = Math.sqrt(overlap) - l;
      if (f > depth) {
        depth = f;
        nx = x / l;
        nz = z / l;
      }
    }
  }
  if (depth < 0.0006) return;
  const force = Math.min(depth + 0.00015, 0.058);
  move(game, c, nx * force, nz * force, c.lane < 0 ? -1 : 1);
  const strike = Math.max(0, (nx * sx + nz * sz) * c.speed);
  if (c.contact <= 0 && strike > 0.7) {
    c.contact = 0.36;
    c.speed *= 0.67;
    c.stumble = Math.max(0.15, c.stumble);
    o.recoil = 0.91;
    o.surprise = Math.max(o.surprise, 0.5);
    if (c === game.player) game.event('brush', { strength: clamp(strike / 4) });
  }
}
function pairContact(game, a, b) {
  const y = a.y - b.y;
  if (Math.abs(y) > 0.319 || Math.abs(a.x - b.x) > 0.652 || Math.abs(a.z - b.z) > 0.652) return;
  const sx = sin(a.angle),
    sz = cos(a.angle),
    tx = sin(b.angle),
    tz = cos(b.angle);
  let depth = 0,
    nx = 0,
    nz = 0;
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      const x = a.x + sx * ends[i] - b.x - tx * ends[j];
      const z = a.z + sz * ends[i] - b.z - tz * ends[j];
      const h = y + 0.042 * ((i === 0) - (j === 0));
      const r = axes[i] + axes[j] + 0.016;
      const extent = r * r - h * h * 0.51;
      if (x * x + z * z >= extent) continue;
      const len = Math.hypot(x, z);
      const d = Math.sqrt(extent) - len;
      if (d > depth) {
        const sign = a.lane > b.lane ? 1 : -1;
        nx = len > 0.0001 ? x / len : sz * sign;
        nz = len > 0.0001 ? z / len : -sx * sign;
        depth = d;
      }
    }
  }
  if (depth < 0.0005) return;
  const sign = a.lane > b.lane ? 1 : -1;
  const need = Math.min(0.069, depth + 0.00001);
  const share = a === game.player ? 0.64 : 0.5;
  const moved = move(game, b, -nx * need * share, -nz * need * share, -sign);
  const rest = need - moved;
  const other = move(game, a, nx * rest, nz * rest, sign);
  if (other < rest - 0.001) move(game, b, -nx * (rest - other), -nz * (rest - other), -sign);
  if (a.contact > 0 || b.contact > 0) return;
  const closing = (sx * a.speed - tx * b.speed) * nx + (sz * a.speed - tz * b.speed) * nz;
  if (closing < 0.37) return;
  const j = Math.min(0.63, closing * 0.33);
  a.contact = b.contact = 0.229;
  a.speed = Math.max(0, a.speed - (sx * nx + sz * nz) * j);
  b.speed = Math.max(0, b.speed + (tx * nx + tz * nz) * j);
  a.side += sign * j * 0.46;
  b.side -= sign * j * 0.46;
  a.lean -= sign * j * 0.29;
  b.lean += sign * j * 0.29;
  if (a === game.player) game.event('brush', { strength: clamp(closing / 5) });
}

export function resolveActors(game, dt) {
  const cats = game.cats;
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < cats.length; i++) {
      const a = cats[i];
      if (a.finish) continue;
      for (let j = i + 1; j < cats.length; j++) if (!cats[j].finish) pairContact(game, a, cats[j]);
      personContact(game, a);
    }
  }
  for (const c of cats) {
    if (c.finish) continue;
    // Use distance actually travelled, including corners and blocked movement.
    const s = Math.min(
      0.068,
      Math.hypot(c.x - c.beforeX - (c.carriedX || 0), c.z - c.beforeZ - (c.carriedZ || 0))
    );
    c.travel = damp(c.travel ?? c.speed, s / dt, 22, dt);
    c.phase = stridePhase(c, s, dt);
  }
}
