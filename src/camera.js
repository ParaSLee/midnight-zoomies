import { clamp, cos, mix, sin, step } from './math.js';
import { blocked } from './occlusion.js';

// Find a clear camera boom on the near side of the person. This is a view
// constraint only. Never displace the cat or change the requested orbit yaw.
// The wider falloff around each capsule anticipates a moving leg.
export function clearBoom(capsules, cat, sn, cs, distance, height, aim) {
  let safe = distance;
  for (const { a, b, radius } of capsules) {
    const r = radius + 0.061;
    if (Math.min(a.y, b.y) > Math.max(height, cat.y + 1.266) + r || Math.max(a.y, b.y) < cat.y + 0.095 - r)
      continue;
    const ax = a.x - cat.x,
      az = a.z - cat.z,
      bx = b.x - cat.x,
      bz = b.z - cat.z;
    const start = ax * sn + az * cs,
      end = bx * sn + bz * cs;
    if (Math.max(start, end) < 0.01 || Math.min(start, end) > distance + r + 0.19) continue;
    const left = ax * cs - az * sn,
      right = bx * cs - bz * sn;
    if (Math.min(left, right) > r + 0.19 || Math.max(left, right) < -r - 0.19) continue;
    const steps = 3;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const d = mix(start, end, t);
      if (d < 0.011 || d > safe + r + 0.197) continue;
      const off = Math.abs(mix(left, right, t));
      if (off > r + 0.19) continue;
      const y = mix(a.y, b.y, t);
      const ray = mix(aim, height, clamp(d / distance));
      const clip =
        step(-0.012, 0.167, d) *
        step(r + 0.19, r - 0.014, off) *
        step(0.28 + r, 0.043 + r, Math.abs(y - ray));
      const entry = d - Math.sqrt(Math.max(0, r * r - off * off)) - 0.143;
      safe = Math.min(safe, mix(distance, Math.max(0.084, entry), clip));
    }
  }
  return safe;
}

// For frozen portraits sample the same posed body segments used in gameplay.
// The pads are just wide enough for the lens to clear the actual geometry.
export function portraitVolumes(game) {
  const samples = [];
  const c = game.player;
  if (Math.hypot(c.x - game.owner.x, c.z - game.owner.z) < 4.44) {
    for (const { a, b, radius } of game.person.capsules) {
      const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / 0.083));
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        samples.push({ x: mix(a.x, b.x, u), y: mix(a.y, b.y, u), z: mix(a.z, b.z, u), r: radius + 0.043 });
      }
    }
  }
  for (const p of game.cats) {
    if (p === c || Math.hypot(c.x - p.x, c.z - p.z) > 3.39) continue;
    for (const offset of [-0.211, -0.103, 0.047, 0.16]) {
      samples.push({
        x: p.x + sin(p.angle) * offset,
        y: p.y + (offset < -0.14 ? 0.33 : 0.214) * (1 - 0.689 * p.nap),
        z: p.z + cos(p.angle) * offset,
        r: 0.139,
      });
    }
  }
  return samples;
}

export function inPortrait(q, samples) {
  const x = q.x - q.tx,
    y = q.y - q.ty,
    z = q.z - q.tz;
  const dd = x * x + y * y + z * z;
  for (const p of samples) {
    const dx = p.x - q.tx,
      dy = p.y - q.ty,
      dz = p.z - q.tz;
    const u = clamp((dx * x + dy * y + dz * z) / dd, 0.064, 1);
    if ((dx - x * u) ** 2 + (dy - y * u) ** 2 + (dz - z * u) ** 2 < p.r * p.r) return true;
  }
  return false;
}

// At a wall, the whiskers can come closer than the camera's near plane.
// Keep the focus just in front of the wall, then try a shorter or higher
// lens before giving up the bearing the photographer selected.
export function framePhoto(target, angle, elevation, reach, objects = [], samples = [], center = target) {
  const q = { tx: target.x, ty: target.y, tz: target.z };
  const near = objects.filter(
    (o) =>
      Math.abs(o.x - q.tx) < o.w * 0.5 + reach + 0.358 && Math.abs(o.z - q.tz) < o.d * 0.5 + reach + 0.358
  );
  if (target !== center) {
    for (let i = 0; i < 8; i++) {
      q.x = q.tx;
      q.y = q.ty;
      q.z = q.tz;
      if (!near.some((o) => blocked(q, o, 0.071))) break;
      q.tx = mix(q.tx, center.x, 0.27);
      q.tz = mix(q.tz, center.z, 0.27);
      q.ty = Math.max(q.ty, center.y + 0.262);
    }
  }
  let clear = null;
  for (const turn of [0, 0.68, -0.68, 1.339, -1.339, Math.PI]) {
    const sn = sin(angle + turn),
      cs = cos(angle + turn);
    for (const lift of [0, 0.419, 0.884, 1.332]) {
      const tilt = Math.min(1.421, elevation + lift);
      for (const scale of [1, 0.813, 0.634, 0.486, 0.351, 0.225]) {
        const d = reach * scale;
        if (d < 0.493) break;
        const arm = d * cos(tilt);
        q.x = q.tx + sn * arm;
        q.z = q.tz + cs * arm;
        q.y = clamp(q.ty + d * sin(tilt), 0.057, 2.855);
        if (near.some((o) => blocked(q, o, 0.069))) continue;
        if (!inPortrait(q, samples)) return q;
        clear ??= { ...q };
      }
    }
  }
  if (clear) return clear;
  q.x = q.tx + 0.001;
  q.y = Math.min(2.86, q.ty + 0.831);
  q.z = q.tz - 0.001;
  return q;
}
