import { bounds, solids, touches } from './level.js';
import { clamp, dist } from './math.js';

// A small fixed grid lets the owner go round furniture and through doors.
const step = 0.25,
  ox = -4.5,
  oz = -10.25,
  w = 84,
  h = 85;
const clear = new Uint8Array(w * h);
const point = (k) => ({ x: ox + (k % w) * step, z: oz + Math.floor(k / w) * step });
const obstacles = solids.filter((b) => b.h > 0.27 || b.wall);
for (let k = 0; k < clear.length; k++) {
  const p = point(k);
  if (!obstacles.some((b) => touches(p, b, 0.265))) clear[k] = 1;
}
function nearest(p) {
  const i = clamp(Math.round((p.x - ox) / step), 0, w - 1),
    j = clamp(Math.round((p.z - oz) / step), 0, h - 1);
  const idx = i + j * w;
  if (clear[idx]) return idx;
  let v = idx,
    dd = Infinity;
  for (let dz = -9; dz <= 9; dz++)
    for (let dx = -9; dx <= 9; dx++) {
      const x = i + dx,
        z = j + dz,
        k = x + z * w;
      if (x < 0 || x >= w || z < 0 || z >= h || !clear[k]) continue;
      const d = dist(p, point(k));
      if (d < dd) {
        dd = d;
        v = k;
      }
    }
  return v;
}
export function visible(a, b, r = 0.01, obstaclesToCheck = obstacles) {
  const d = dist(a, b),
    steps = Math.ceil(d / 0.139);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const p = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
    for (const ob of obstaclesToCheck) if (touches(p, ob, r)) return false;
  }
  return true;
}
export function pathfind(start, end) {
  const a = nearest(start),
    b = nearest(end);
  if (a === b) return [point(b)];
  if (visible(start, point(b), 0.252)) return [point(b)];
  const parent = new Int16Array(clear.length);
  parent.fill(-1);
  const q = new Int16Array(clear.length);
  let len = 1,
    idx = 0;
  q[0] = a;
  parent[a] = a;
  while (idx < len && parent[b] < 0) {
    const cur = q[idx++];
    for (let i of [-1, 1, -w, w]) {
      let next = cur + i;
      if (clear[next] && parent[next] === -1) {
        parent[next] = cur;
        q[len++] = next;
      }
    }
  }
  if (parent[b] === -1) return [];
  const path = [];
  for (let n = b; n !== a; n = parent[n]) path.push(point(n));
  path.reverse();
  const pts = [];
  for (let i = 0; i < path.length; ) {
    let j = path.length - 1;
    const prev = pts.at(-1) || start;
    while (j > i && !visible(prev, path[j], 0.248)) j--;
    pts.push(path[j]);
    i = j + 1;
  }
  return pts;
}
export function resolve(p, prev, r, blocks, canClimb = 0.04) {
  const y = prev.y;
  let hit;
  for (let b of blocks) {
    if (y + canClimb >= b.h || !touches(p, b, r)) continue;
    const xx = b.w * 0.5 + r,
      zz = b.d * 0.5 + r;
    const dx = p.x - b.x,
      dz = p.z - b.z;
    const lastDX = prev.x - b.x,
      lastDZ = prev.z - b.z;
    if (Math.abs(lastDX) >= xx - 0.0001 && Math.abs(lastDZ) < zz - 0.0001) p.x = b.x + Math.sign(lastDX) * xx;
    else if (Math.abs(lastDZ) >= zz - 0.0001 && Math.abs(lastDX) < xx - 0.0001)
      p.z = b.z + Math.sign(lastDZ) * zz;
    else if (xx - Math.abs(dx) < zz - Math.abs(dz)) p.x = b.x + (Math.sign(dx) || 1) * xx;
    else p.z = b.z + (Math.sign(dz) || 1) * zz;
    hit = b;
  }
  p.x = clamp(p.x, bounds.xmin + 0.205, bounds.xmax - 0.205);
  p.z = clamp(p.z, bounds.zmin + 0.205, bounds.zmax - 0.205);
  return hit;
}
