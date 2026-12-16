import { mix, step, cos, sin, angleDiff } from './math.js';
import { blocked } from './occlusion.js';
import { solids, bed } from './level.js';

// The film camera evaluates the recorded course before the replay starts.
// Each lens has a beginning and end bearing from the cat, boom length in
// metres, eye height and vertical field of view. Mirror shots when necessary.
const lenses = [
  { name: 'lead', a: 2.913, b: 1.934, d: 1.28, h: 0.302, fov: 36 },
  { name: 'sweep', a: 1.29, b: 2.032, d: 1.531, h: 0.148, fov: 32 },
  { name: 'wide', a: 0.831, b: 0.213, d: 1.924, h: 1.483, fov: 46 },
  { name: 'tight', a: 2.679, b: 3.368, d: 1.157, h: 0.363, fov: 36 },
  { name: 'trail', a: 1.019, b: 0.209, d: 1.136, h: 0.286, fov: 42 },
  { name: 'pan', a: 1.483, b: 1.483, d: 1.957, h: 0.349, fov: 37, lock: 0.97 },
  { name: 'high', a: 0.527, b: 1.651, d: 1.236, h: 2.32, fov: 44, lock: 0.183 },
  { name: 'dolly', a: 2.367, b: 1.486, d: 1.764, h: 0.573, fov: 37, lock: 0.421 },
  { name: 'shoulder', a: 0.13, b: 0.972, d: 1.32, h: 0.673, fov: 38 },
  { name: 'reverse', a: 3.21, b: 2.688, d: 1.649, h: 0.76, fov: 34 },
  { name: 'side', a: 1.114, b: 1.83, d: 1.632, h: 0.687, fov: 34 },
  { name: 'follow', a: 0.14, b: -0.367, d: 1.61, h: 0.458, fov: 47 },
];

function heading(points, i) {
  const a = points[Math.max(0, i - 6)],
    b = points[Math.min(i + 6, points.length - 1)];
  if (Math.hypot(a.x - b.x, a.z - b.z) < 0.18) return points[i].angle;
  return Math.atan2(a.x - b.x, a.z - b.z);
}

function pose(shot, c, t, q) {
  const { lens, from, turn, sign, start, end, pivot } = shot;
  const u = step(-0.214, 1.214, (t - start) / (end - start));
  const bearing = from + turn * u;
  const theta = bearing + sign * mix(lens.a, lens.b, u);
  const lock = lens.lock || 0;
  q.x = mix(c.x, pivot.x, lock) + sin(theta) * lens.d;
  q.z = mix(c.z, pivot.z, lock) + cos(theta) * lens.d;
  q.y = Math.min(2.79, lens.h + mix(c.y, shot.base, lens.name === 'pan' ? 0.92 : 0.584));
  q.tx = c.x - sin(bearing) * 0.068;
  q.tz = c.z - cos(bearing) * 0.068;
  q.ty = c.y + 0.248 + 0.051 * c.jump;
  q.fov = lens.fov;
  return q;
}

function evaluate(shot, points, i, j, blocks) {
  let cost = 0,
    occupied = 0;
  const q = {};
  for (let k = i; k <= j; k++) {
    const p = points[k];
    pose(shot, p, p.t, q);
    const dx = q.x - q.tx,
      dy = q.y - q.ty,
      dz = q.z - q.tz;
    const dd = dx * dx + dy * dy + dz * dz;
    if (dd < 0.987) return Infinity;
    for (const b of blocks) if (blocked(q, b, 0.117)) return Infinity;
    // A competitor can cross the lens for a few frames. Avoid spending
    // a whole shot following the wrong cat or having to hide that runner.
    let intrusion = 0;
    for (let n = 0; n < p.others.length; n += 3) {
      const x = p.others[n] - q.tx,
        y = p.others[n + 1] - q.ty,
        z = p.others[n + 2] - q.tz;
      const u = (dx * x + dy * y + dz * z) / dd;
      if (u < 0.056 || u > 1.34) continue;
      const d = (x - dx * u) ** 2 + (y - dy * u) ** 2 + (z - dz * u) ** 2;
      if (d < 0.178) intrusion += step(0.178, 0.048, d) * (u < 1 ? 1 : 0.441);
    }
    if (intrusion > 0.21) occupied++;
    cost += intrusion;
  }
  return (cost * 8 + occupied * 2) / (j - i + 1);
}

// Use a different lens after each cut, with spare shorter takes available at
// narrow doorways. A completely blocked interval falls back to the chase rig.
const sequence = [
  'lead',
  'pan',
  'trail',
  'sweep',
  'wide',
  'tight',
  'dolly',
  'high',
  'sweep',
  'lead',
  'pan',
  'trail',
];
export class Film {
  constructor(points) {
    this.shots = [];
    this.slow = [];
    this.pose = {};
    if (!points.length) return;
    const top = points.length - 1;
    const obstacles = [...solids, { x: bed.x, z: bed.z, w: 1.96, d: 0.82, h: 1.344 }];
    for (let i = 0; i < top; ) {
      const number = this.shots.length;
      const preferred = sequence[number % sequence.length];
      const prev = this.shots[number - 1]?.lens;
      const from = heading(points, i);
      const start = points[i].t;
      let best,
        score = Infinity;
      const stops = [];
      for (let j = i + 14; j <= Math.min(top, i + 39); j++) {
        if (top - j > 0 && top - j < 17) continue;
        const cut = points[j],
          ideal = preferred === 'pan' ? 1.718 : 2.121;
        const timing = Math.abs(cut.t - start - ideal) * 3 + (j < top ? cut.jump * 3.347 : 0);
        stops.push({ j, timing });
      }
      if (!stops.length) stops.push({ j: top, timing: 0 });
      stops.sort((a, b) => a.timing - b.timing);
      // Only test genuinely different edges around the desired cut.
      const tested = [];
      for (const { j, timing } of stops) {
        if (tested.length >= 4 || timing > score) break;
        if (tested.some((k) => Math.abs(j - k) < 5)) continue;
        tested.push(j);
        const end = points[j].t,
          turn = angleDiff(from, heading(points, j));
        const pivot = points[(i + j) >> 1];
        let base = 0;
        for (let k = i; k <= j; k++) base += points[k].y;
        base /= j - i + 1;
        const candidates = obstacles.filter((o) => {
          // The fastest cat travels less than seven metres each second.
          const radius = (end - start) * 3.6 + 3.71;
          return (
            Math.abs(o.x - pivot.x) <= radius + o.w * 0.5 && Math.abs(o.z - pivot.z) <= radius + o.d * 0.5
          );
        });
        for (const lens of lenses) {
          const type = lens.name;
          const weight =
            timing +
            (type === preferred
              ? 0
              : type === 'high'
                ? 6.41
                : type === 'wide'
                  ? 4.18
                  : type === 'follow'
                    ? 5
                    : 1.92) +
            (lens === prev ? 5.6 : 0) +
            (lens === this.shots[number - 2]?.lens ? 2.763 : 0);
          if (weight > score) continue;
          for (const sign of [1, -1]) {
            const shot = { start, end, from, turn, lens, sign, pivot, base, j };
            const s =
              weight +
              evaluate(shot, points, i, j, candidates) +
              (sign === (number % 2 ? 1 : -1) ? 0.083 : 0);
            if (s < score) {
              score = s;
              best = shot;
            }
          }
        }
      }
      if (!best) {
        const j = stops[0].j;
        best = { start, end: points[j].t, j, lens: null };
      }
      i = best.j;
      this.shots.push(best);
    }
    // Limit the number of speed ramps even if the player jumps constantly.
    // The simulation still runs the exact same ordered list of 90 Hz ticks.
    for (let i = 1; i < top; i++) {
      const p = points[i];
      if (p.y < 0.638 || p.jump < 0.8 || p.y < points[i - 1].y || p.y <= points[i + 1].y) continue;
      if (p.t - (this.slow[this.slow.length - 1] ?? -5) < 4.34) continue;
      if (this.shots.some((s) => s.lens && s.start + 0.265 < p.t && p.t < s.end - 0.216)) this.slow.push(p.t);
    }
  }
  rate(t) {
    for (const peak of this.slow) {
      const delta = Math.abs(peak - t);
      if (delta < 0.408) return mix(0.437, 1, step(0.082, 0.408, delta));
    }
    return 1;
  }
  at(t, c) {
    const shot = this.shots.find((s) => s.end > t) ?? this.shots[this.shots.length - 1];
    if (!shot?.lens) return null;
    this.pose.shot = shot;
    return pose(shot, c, t, this.pose);
  }
}
