import { mix } from './math.js';

// Segment against a vertical obstacle, from ground to its top surface.
// Allow for the width of the lens or fingertips along the entire ray.
export function blocked(q, b, pad = 0.062) {
  const left = b.x - b.w * 0.5 - pad,
    right = b.x + b.w * 0.5 + pad;
  if (Math.max(q.x, q.tx) < left || Math.min(q.x, q.tx) > right) return false;
  const bottom = b.z - b.d * 0.5 - pad,
    top = b.z + b.d * 0.5 + pad;
  if (Math.max(q.z, q.tz) < bottom || Math.min(q.z, q.tz) > top) return false;
  // A parallel ray already passed the extent tests on that axis. The full
  // segment is valid there, including a ray exactly on the boundary.
  const vx = q.tx - q.x,
    vz = q.tz - q.z;
  const ax = vx ? (left - q.x) / vx : 0,
    bx = vx ? (right - q.x) / vx : 1;
  const az = vz ? (bottom - q.z) / vz : 0,
    bz = vz ? (top - q.z) / vz : 1;
  const enter = Math.max(0, Math.min(ax, bx), Math.min(az, bz));
  const leave = Math.min(1, Math.max(ax, bx), Math.max(az, bz));
  if (enter > leave) return false;
  const h = mix(q.y, q.ty, q.y > q.ty ? leave : enter);
  return h < b.h + pad * 0.869;
}
