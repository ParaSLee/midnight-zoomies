import { paired } from './moves.js';
import { sin, cos, clamp, step, dist, damp } from './math.js';
import { solids, bed, track, vacuumTop } from './level.js';
import { pillowTop } from './surfaces.js';
import { blocked } from './occlusion.js';
import { stridePhase } from './gait.js';
import { openPath, width, profile } from './impact.js';
import { catBump, touched } from './social.js';

// The centre and hips carry body weight. Unlike these two probes, the
// head turns and extends independently. Share it with the moving paw sweep.
const ends = [0, 0, 0.139];
const axes = [0, 0.102, 0.099];
const headBody = {};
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
        const r = radii[i] * (i === 2 ? 1 : width(c)) + pad;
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
// A secondary probe can become embedded when the body turns on a narrow
// ledge. Prefer short corrections on the original side of every partition.
// The search is only needed after a much larger correction than one stride.
function recover(p, c) {
  const from = { x: c.x, y: c.y + 0.162, z: c.z };
  const to = { ...from };
  const walls = solids.filter((b) => b.wall);
  const candidate = {};
  const isSafe = () => {
    to.x = candidate.x;
    to.z = candidate.z;
    return openPath(from, to, 0.001, walls) && !barrier(c, candidate, solids);
  };
  for (let ring = 0; ring <= 24; ring++) {
    const n = ring ? 24 : 1;
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n;
      candidate.x = c.x + cos(a) * ring * 0.078;
      candidate.z = c.z + sin(a) * ring * 0.078;
      if (!isSafe()) continue;
      testProfile(c, candidate, solids, c.angle, 0, true);
      if (!isSafe() || Math.hypot(candidate.x - c.x, candidate.z - c.z) > ring * 0.078 + 0.09) continue;
      p.x = candidate.x;
      p.z = candidate.z;
      return;
    }
  }
  p.x = c.x;
  p.z = c.z;
}
export function slideCat(p, c) {
  const dx = p.x - c.x,
    dz = p.z - c.z;
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / 0.079));
  let hit;
  for (let j = 1; j <= n; j++) {
    if (n > 1) {
      p.x = c.x + (dx * j) / n;
      p.z = c.z + (dz * j) / n;
    }
    const beforeX = p.x,
      beforeZ = p.z;
    const ob = testProfile(c, p, solids, c.angle, 0, true);
    if (!ob) continue;
    hit = ob;
    if (Math.abs(beforeX - p.x) > 0.171 || Math.abs(beforeZ - p.z) > 0.171) recover(p, c);
    break;
  }
  return hit;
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
  if (game.noOwner || game.owner.stand > 0.43 || base < bed.h - 0.06 || dist(c, game.owner) > 1.38)
    return base;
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
  if (game.field || (game.mode === 'free' && (c.human || c.excursion || c.response))) {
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
  profile(c, 0, headBody);
  for (let j = 0; j < 3; j++) {
    const x = j ? c.x + sx * ends[j] : headBody.x,
      y = j ? c.y + 0.224 - 0.13 * c.nap : headBody.y,
      z = j ? c.z + sz * ends[j] : headBody.z;
    const radius = j ? axes[j] * width(c) : headBody.r;
    const t = clamp(((x - wrist.x) * dx + (y - wrist.y) * dy + (z - wrist.z) * dz) * inv);
    const px = wrist.x + t * dx,
      py = wrist.y + t * dy,
      pz = wrist.z + t * dz;
    if ((px - x) ** 2 + (py - y) ** 2 * 0.72 + (pz - z) ** 2 > (radius + 0.042) ** 2) continue;
    const elbow = person.joints[i - 1];
    const reach = { x: elbow.x, y: elbow.y, z: elbow.z, tx: x, ty: y, tz: z };
    if (!blocks.some((b) => blocked(reach, b, 0.038))) return true;
  }
  return false;
}

function personContact(game, c, dt) {
  const o = game.owner;
  if (dist(o, c) > 1.55 || c.onOwner || (o.sit < 0.11 && c.y >= bed.h - 0.041)) return;
  const sx = sin(c.angle),
    sz = cos(c.angle);
  let depth = 0,
    nx = 0,
    nz = 0;
  profile(c, 0, headBody);
  let approach = 0,
    part = 'body';
  for (const { a, b, radius: r, prevA, prevB, kind } of game.person.capsules) {
    if (c.y > Math.max(a.y, b.y) + r - 0.012 || c.y + 0.469 < Math.min(a.y, b.y) - r) continue;
    const dx = b.x - a.x,
      dy = b.y - a.y,
      dz = b.z - a.z;
    const scale = 1 / (dx * dx + dy * dy + dz * dz + 0.000001);
    for (let i = 0; i < 3; i++) {
      const h = i ? 0.224 - 0.13 * c.nap : headBody.y - c.y;
      let x = (i ? c.x + sx * ends[i] : headBody.x) - a.x,
        y = c.y + h - a.y,
        z = (i ? c.z + sz * ends[i] : headBody.z) - a.z;
      const t = clamp((x * dx + y * dy + z * dz) * scale);
      x -= t * dx;
      y -= t * dy;
      z -= t * dz;
      const sum = (i ? axes[i] * width(c) : headBody.r) + r;
      const overlap = sum * sum - y * y * 0.72;
      if (overlap <= x * x + z * z) continue;
      const l = Math.hypot(x, z) || 0.0001;
      let f = Math.sqrt(overlap) - l;
      let ux = x / l,
        uz = z / l;
      // A turning head can cross the axis of a shin while the shoulders
      // are still outside. Resolve on the shoulder side instead of pulling
      // the rest of the cat through the leg.
      const bx = c.x - a.x - t * dx,
        bz = c.z - a.z - t * dz;
      if (l < 0.001 || (!i && l < sum * 0.64 && ux * bx + uz * bz < 0)) {
        const len = Math.hypot(bx, bz);
        ux = len ? bx / len : 1;
        uz = len ? bz / len : 0;
        const side = x * uz - z * ux;
        f = Math.sqrt(Math.max(0, overlap - side * side)) - x * ux - z * uz;
      }
      if (f > depth) {
        if (
          !openPath(
            { x: c.x, y: c.y + h, z: c.z },
            { x: a.x + t * dx, y: a.y + t * dy, z: a.z + t * dz },
            0.007
          )
        )
          continue;
        // Blend the actual velocities of the two ends of the contacting
        // bone. A rotating tibia or a swinging hand can touch an idle cat.
        const vx = ((a.x - prevA.x) * (1 - t) + (b.x - prevB.x) * t) / dt;
        const vz = ((a.z - prevA.z) * (1 - t) + (b.z - prevB.z) * t) / dt;
        const vy = ((a.y - prevA.y) * (1 - t) + (b.y - prevB.y) * t) / dt;
        approach = clamp((vx + sx * c.speed) * ux + (vz + sz * c.speed) * uz + Math.abs(vy) * 0.212, 0, 6);
        part = kind;
        depth = f;
        nx = ux;
        nz = uz;
      }
    }
  }
  if (depth < 0.0006) return;
  const force = Math.min(depth + 0.00015, 0.058);
  move(game, c, nx * force, nz * force, c.lane < 0 ? -1 : 1);
  if (c.personCD <= 0) {
    touched(game, c, part, nx, nz, approach);
    if (c.human) game.event('brush', { strength: clamp(approach / 4), p: c });
  }
}
const headA = {},
  headB = {};
function pairContact(game, a, b) {
  if (game.field && paired(a, b)) return;
  const y = a.y - b.y;
  if (Math.abs(y) > 0.319 || Math.abs(a.x - b.x) > 0.974 || Math.abs(a.z - b.z) > 0.974) return;
  profile(a, 0, headA);
  profile(b, 0, headB);
  const sx = sin(a.angle),
    sz = cos(a.angle),
    tx = sin(b.angle),
    tz = cos(b.angle);
  let depth = 0,
    nx = 0,
    nz = 0;
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      const x = (i ? a.x + sx * ends[i] : headA.x) - (j ? b.x + tx * ends[j] : headB.x);
      const z = (i ? a.z + sz * ends[i] : headA.z) - (j ? b.z + tz * ends[j] : headB.z);
      const h = (i ? a.y + 0.224 - 0.13 * a.nap : headA.y) - (j ? b.y + 0.224 - 0.13 * b.nap : headB.y);
      const r = (i ? axes[i] * width(a) : headA.r) + (j ? axes[j] * width(b) : headB.r) + 0.016;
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
  const share = (a.human === b.human ? 0.5 : a.human ? 0.61 : 0.39) + (width(a) - width(b)) * 0.21;
  const moved = move(game, b, -nx * need * share, -nz * need * share, -sign);
  const rest = need - moved;
  const other = move(game, a, nx * rest, nz * rest, sign);
  if (other < rest - 0.001) move(game, b, -nx * (rest - other), -nz * (rest - other), -sign);
  if (a.contact > 0 || b.contact > 0) return;
  const closing =
    (sx * a.speed - tx * b.speed + b.pushX - a.pushX) * nx +
    (sz * a.speed - tz * b.speed + b.pushZ - a.pushZ) * nz;
  catBump(game, a, b, closing, nx, nz);
  if (closing < 0.37) return;
  const j = Math.min(0.63, closing * 0.33);
  a.contact = b.contact = 0.229;
  a.speed = Math.max(0, a.speed - (sx * nx + sz * nz) * j);
  b.speed = Math.max(0, b.speed + (tx * nx + tz * nz) * j);
  a.side += sign * j * 0.46;
  b.side -= sign * j * 0.46;
  a.lean -= sign * j * 0.29;
  b.lean += sign * j * 0.29;
  if (a.human || b.human) game.event('brush', { strength: clamp(closing / 5), p: a.human ? a : b });
}

export function resolveActors(game, dt) {
  const cats = game.cats;
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < cats.length; i++) {
      const a = cats[i];
      if (a.finish) continue;
      for (let j = i + 1; j < cats.length; j++) if (!cats[j].finish) pairContact(game, a, cats[j]);
      if (!game.noOwner) personContact(game, a, dt);
    }
  }
  for (const c of cats) {
    if (c.finish) continue;
    // Use distance actually travelled, including corners and blocked movement.
    // Contact correction and recoil can slide an idle cat backwards. Don't
    // count that as a forward stride or the neck extends into the contact
    // again, separating the same pair further on every solver pass.
    const s = Math.min(
      0.068,
      dt * (c.speed + Math.abs(c.side) + 0.025),
      Math.hypot(c.x - c.beforeX - (c.carriedX || 0), c.z - c.beforeZ - (c.carriedZ || 0))
    );
    c.travel = damp(c.travel ?? c.speed, s / dt, 22, dt);
    c.phase = stridePhase(c, s, dt);
  }
}
