import { curve as cubic, mod, mix, dist, sin, cos, step, dampAngle } from './math.js';
import { midnight } from './maps/midnight.js';
import { japan } from './maps/japan.js';
import { america } from './maps/america.js';
import { school } from './maps/school.js';

export const maps = [
  { name: '午夜公寓', location: '上海', time: '00:17', label: '雨夜霓虹', key: 'midnight', plan: midnight },
  { name: '日式住宅', location: '京都', time: '16:48', label: '和室夕照', key: 'japan', plan: japan },
  { name: '美式住宅', location: '波特兰', time: '08:26', label: '林间晨光', key: 'america', plan: america },
  { name: '放学以后', location: '学校', time: '17:36', label: '黄昏校园', key: 'school', plan: school },
];

// Keep the existing apartment record keys when reading older saves.
export const recordKey = (s) => (s.map ? maps[s.map].key + '.' : '') + 'record' + s.level + '_' + s.laps;

// Arc-length parametrisation keeps the speed uniform on long sweeping bends
// and narrow chicanes. Only build the dense lookup table for the current map.
function samplesFor(controls, steps) {
  const nodes = [controls[controls.length - 1], ...controls, ...controls.slice(0, 2)];
  const samples = [];
  let length = 0;
  for (let i = 0; i <= controls.length * steps; i++) {
    const [x, z] = cubic(nodes, (i / steps + 1) / (nodes.length - 1));
    const pt = { x, z };
    if (i) length += dist(samples[samples.length - 1], pt);
    pt.s = length;
    samples.push(pt);
  }
  return samples;
}
for (const map of maps) map.metres = Math.round(samplesFor(map.plan.controls, 16).pop().s);

let samples;
export let mapId = -1,
  course,
  trackLength,
  bounds,
  start,
  bed,
  desk,
  table,
  lineZ,
  walls,
  solids,
  pots,
  standLamps,
  hazards,
  vacuumRoutes,
  breakables,
  rooms,
  raceBlocks;

export function selectMap(id) {
  const next = Number.isInteger(id) && maps[id] ? id : 0;
  if (next === mapId) return;
  mapId = next;
  course = maps[next].plan;
  ({
    bounds,
    start,
    bed,
    desk,
    table,
    lineZ,
    walls,
    solids,
    pots,
    standLamps,
    hazards,
    vacuumRoutes,
    breakables,
    rooms,
  } = course);
  raceBlocks = solids.filter((b) => b.h < 1.19);
  samples = samplesFor(course.controls, 100);
  trackLength = samples[samples.length - 1].s;
}

// The drive moves along its rail in metres. Keep its previous position so
// the robot, passengers and the physics world all use the same displacement.
export const vacuums = (t) =>
  vacuumRoutes.map(({ x, z, dx, dz, speed }, i) => {
    const phase = t * speed * 0.485 + i;
    return {
      name: '扫地机器人',
      x: x + dx * sin(phase),
      z: z + dz * sin(phase),
      w: 0.65,
      d: 0.65,
      radius: 0.325,
      h: 0.191,
      robot: true,
      phase,
      angle: Math.atan2(-dx, -dz),
      dir: 1,
      pause: 0,
      vx: 0,
      vz: 0,
    };
  });
export function moveVacuums(robots, actor, dt) {
  for (let i = 0; i < robots.length; i++) {
    const p = robots[i],
      route = vacuumRoutes[i];
    p.vx = p.vz = 0;
    if (p.pause > 0) {
      p.pause -= dt;
      continue;
    }
    const phase = p.phase + route.speed * 0.485 * dt * p.dir;
    const x = route.x + route.dx * sin(phase),
      z = route.z + route.dz * sin(phase);
    const dx = x - p.x,
      dz = z - p.z;
    if (actor.stand > 0.4 && dist(actor, p) < 0.831 && dx * (actor.x - p.x) + dz * (actor.z - p.z) > 0) {
      p.dir *= -1;
      p.pause = 0.218;
      continue;
    }
    p.vx = dx / dt;
    p.vz = dz / dt;
    p.phase = phase;
    p.x = x;
    p.z = z;
    const sign = Math.sign(cos(phase)) * p.dir;
    p.angle = dampAngle(p.angle, Math.atan2(-route.dx * sign, -route.dz * sign), 6, dt);
  }
}
export function vacuumTop(q, p, margin = 0) {
  const d = dist(q, p);
  if (d > 0.326 + margin) return 0;
  const turret = Math.hypot(q.x - p.x - 0.092 * sin(p.angle), q.z - p.z - 0.092 * cos(p.angle));
  return p.h * step(0.326 + margin, 0.305 - margin * 0.511, d) + 0.05 * step(0.134, 0.081, turret);
}

// Interior spans may have a lintel above a window or an open passage.
export function headroom(p) {
  let top = 3;
  for (const b of walls) if (b.base > 1.5 && touches(p, b, 0.206)) top = Math.min(top, b.base);
  return top;
}
export function room(x, z) {
  return rooms.find(([a, b, c, d]) => x >= a && x <= b && z >= c && z <= d)?.[4] || maps[mapId].name;
}
export function touches(p, b, r = 0.105) {
  return Math.abs(p.x - b.x) < b.w * 0.5 + r && Math.abs(p.z - b.z) < b.d * 0.5 + r;
}
export function floorAt(p, limit = 1.45, r = 0.06) {
  let y = 0;
  for (const b of solids) if (b.h <= limit + 0.001 && b.h > y && touches(p, b, r)) y = b.h;
  return y;
}
function center(s) {
  s = mod(s, trackLength);
  let a = 0,
    b = samples.length - 1;
  while (a + 1 < b) {
    const mid = (a + b) >> 1;
    if (samples[mid].s <= s) a = mid;
    else b = mid;
  }
  const p = samples[a],
    q = samples[b],
    f = (s - p.s) / (q.s - p.s);
  return { x: mix(p.x, q.x, f), z: mix(p.z, q.z, f) };
}
export function track(s, offset = 0) {
  const p = center(s),
    a = center(s - 0.12),
    b = center(s + 0.12);
  const d = dist(a, b),
    dx = (b.x - a.x) / d,
    dz = (b.z - a.z) / d;
  return { x: p.x - offset * dz, z: p.z + offset * dx, dx, dz, yaw: Math.atan2(-dx, -dz) };
}
export function trackMarkers() {
  if (course.marks) return course.marks;
  const marks = [];
  for (let s = 4; s < trackLength - 2; s += 0.5) {
    const ahead = track(s + 2.76),
      here = track(s);
    if (ahead.dx * here.dx + ahead.dz * here.dz < 0.698 && !floorAt(here)) {
      marks.push(s);
      s += 3.33;
    }
  }
  return marks;
}

selectMap(0);
