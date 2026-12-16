import { curve as cubic, mod, mix, dist, sin } from './math.js';
export const bounds = { xmin: -4.6, xmax: 16.5, zmin: -10.4, zmax: 11 };
export const start = { x: 0, z: 5.15 };
export const bed = { x: 13.66, z: 0.27, w: 3.48, d: 2.15, h: 0.59 };
export const desk = { x: 13.42, z: 4.61, w: 3.65, d: 1.06, h: 0.655 };
export const table = { x: 0.34, z: -4.15, w: 1.88, d: 1.2, h: 0.39 };
export const lineZ = 4.76;
export const walls = [];
export const solids = [];
const wall = (x1, z1, x2, z2, name = '墙', h = 3.04, base = 0, color = 0) => {
  const horiz = z1 === z2;
  const data = {
    x: (x1 + x2) * 0.5,
    z: (z1 + z2) * 0.5,
    w: horiz ? Math.abs(x2 - x1) : 0.18,
    d: horiz ? 0.18 : Math.abs(z2 - z1),
    name,
    h,
    base,
    horiz,
    color,
    wall: true,
  };
  walls.push(data);
  if (base < 1.5) solids.push(data);
};
wall(-4.6, -10.4, -3.46, -10.4);
wall(3.34, -10.4, 16.5, -10.4);
wall(-3.46, -10.4, 3.34, -10.4, '落地窗');
wall(16.5, -10.4, 16.5, -3.85);
wall(16.5, -3.85, 16.5, -0.91, '卧室窗户');
wall(16.5, -0.91, 16.5, 11);
wall(-4.6, 11, 8.15, 11);
wall(8.15, 11, 12.58, 11, '书房窗户');
wall(12.58, 11, 16.5, 11);
wall(-4.6, -10.4, -4.6, 11);
wall(5.3, -10.4, 5.3, -9.94);
wall(5.3, -6.11, 5.3, -1.91);
wall(5.3, 0.4, 5.3, 6.35);
wall(5.3, 10.15, 5.3, 11);
wall(5.3, -5.65, 11.48, -5.65);
wall(15.3, -5.65, 16.5, -5.65);
wall(8.27, -5.65, 8.27, 3.92, '墙', 3.04, 0, 1);
wall(5.3, 3.92, 8.95, 3.92);
wall(10.85, 3.92, 11.66, 3.92);
wall(11.66, 3.92, 15.2, 3.92, '书房窗台', 0.535);
wall(11.66, 3.92, 15.2, 3.92, '过梁', 3.04, 2.48);
wall(15.2, 3.92, 16.5, 3.92);
wall(-4.6, 1.48, -2.38, 1.48);
wall(2.51, 1.48, 5.3, 1.48);
wall(-2.38, 1.48, 2.51, 1.48, '过梁', 3.04, 2.53);
wall(5.3, -9.94, 5.3, -6.11, '过梁', 3.04, 2.52);
wall(5.3, 6.35, 5.3, 10.15, '过梁', 3.04, 2.52);
wall(11.48, -5.65, 15.3, -5.65, '过梁', 3.04, 2.52);
wall(8.95, 3.92, 10.85, 3.92, '过梁', 3.04, 2.38);
wall(5.3, -1.91, 5.3, 0.4, '过梁', 3.04, 2.4);
function block(name, x, z, w, d, h, extra = {}) {
  const data = { name, x, z, w, d, h, ...extra };
  solids.push(data);
  return data;
}
block('茶几', table.x, table.z, table.w, table.d, table.h, { key: 'table' });
block('床', bed.x, bed.z, bed.w, bed.d, bed.h, { key: 'bed' });
block('书桌', desk.x, desk.z, desk.w, desk.d, desk.h, { key: 'desk' });
block('床头板', 15.43, 0.27, 0.16, 2.33, 1.24);
block('床头柜', 15.07, -1.47, 0.7, 0.77, 0.53);
block('床头柜', 15.07, 2.05, 0.7, 0.77, 0.53);
block('床尾凳', 10.15, -0.19, 0.86, 1.84, 0.42);
block('衣柜', 8.82, -2.96, 0.94, 3.45, 2.56);
block('床头灯', 15.07, 2.05, 0.35, 0.35, 1.12);
block('床头灯', 15.07, -1.47, 0.35, 0.35, 1.12);
block('矮柜', 10.32, -5.21, 1.77, 0.62, 0.74);
block('沙发', 2.98, -4.05, 1.08, 3.31, 0.52);
block('靠背', 3.41, -4.05, 0.27, 3.31, 1.02);
block('单人沙发', -2.61, -3.06, 1.12, 1.3, 0.5);
block('靠背', -3.05, -3.06, 0.29, 1.3, 0.86);
block('电视柜', -4.11, -5.62, 0.74, 3.82, 0.48);
block('电视', -4.22, -5.62, 0.22, 2.82, 1.96);
block('五斗柜', -4.14, -0.17, 0.7, 2.16, 0.77);
block('餐边柜', 4.84, -4.28, 0.64, 2.29, 0.88);
block('柜子', 7.39, -9.92, 2.97, 0.68, 0.78);
block('矮柜', 10.4, -6.04, 1.8, 0.46, 0.62);
block('书架', 15.98, 7.53, 0.78, 4.2, 2.59);
block('书柜', 7.68, 4.38, 3.65, 0.74, 2.28);
block('办公椅', 15, 5.68, 0.77, 0.78, 1.08);
block('沙发凳', 8.32, 6.08, 1.48, 1.13, 0.45);
block('矮柜', 6.92, 10.52, 2.1, 0.72, 0.72);
block('餐桌', -2.66, 6.24, 1.56, 2.21, 0.78);
block('餐椅', -1.63, 6.11, 0.57, 0.68, 0.54);
block('餐椅', -3.71, 6.13, 0.57, 0.68, 0.54);
block('橱柜', -2.44, 10.53, 4.22, 0.76, 0.9);
block('冰箱', 0.55, 10.4, 1.05, 0.96, 2.18);
block('边柜', 4.86, 4.15, 0.64, 3.28, 0.85);
block('书柜', 7.8, 0.34, 0.63, 5.8, 2.25);
export const pots = [
  [-3.63, -9.3, 0.38],
  [4.19, -9.87, 0.35],
  [4.45, -0.48, 0.29],
  [-3.68, 2.65, 0.31],
  [15.7, -9.47, 0.33],
  [6.28, -6.21, 0.27],
  [15.62, -4.68, 0.31],
  [9.1, 2.83, 0.26],
  [15.76, 10, 0.31],
  [5.79, 4.83, 0.24],
  [2.51, 10.23, 0.27],
  [6.2, -4.87, 0.28],
];
for (const [x, z, r] of pots) block('大型绿植', x, z, r * 1.48, r * 1.48, 1.22);
export const standLamps = [
  [-3.28, -7.8],
  [3.44, -6.27],
  [2.81, 0.68],
  [-3.74, 8.7],
  [15.64, -6.6],
  [8.76, 0.94],
  [7.12, 5.46],
  [10.04, 10.48],
];
for (const [x, z] of standLamps) block('落地灯', x, z, 0.3, 0.3, 1.65);
export const hazards = [
  block('快递箱', -0.48, -0.25, 0.94, 0.63, 0.4, { kind: 'box' }),
  block('靠垫', 1.76, -6.73, 0.76, 0.73, 0.26, { kind: 'cushion' }),
  block('书堆', 6.56, -8.72, 0.76, 0.7, 0.33, { kind: 'books' }),
  block('洗衣篮', 13.97, -4.22, 1.01, 0.72, 0.47, { kind: 'basket' }),
  block('快递箱', 11.14, 8.07, 1.12, 0.97, 0.48, { kind: 'box' }),
  block('书堆', 6.88, 9.08, 0.75, 0.85, 0.31, { kind: 'books' }),
  block('靠垫', 2.71, 7.83, 0.76, 0.72, 0.25, { kind: 'cushion' }),
  block('快递箱', 6.68, 1.44, 0.77, 0.8, 0.55, { kind: 'box' }),
];
export const vacuumRoutes = [
  { x: 9.62, z: -8.12, dx: 0, dz: 1.32, speed: 1.62 },
  { x: 4.08, z: 8.33, dx: 0, dz: 1.22, speed: 1.27 },
];
export const vacuums = (t) =>
  vacuumRoutes.map(({ x, z, dx, dz, speed }, i) => ({
    name: '扫地机器人',
    x: x + dx * sin(t * speed + i),
    z: z + dz * sin(t * speed + i),
    w: 0.66,
    d: 0.66,
    h: 0.23,
    robot: true,
  }));
export const breakables = [
  ['tissue', 0.25, 1.39],
  ['vase', 1.51, -0.5],
  ['tin', -1.52, -2.17],
  ['mug', -0.3, -4.07, 0.39],
  ['plates', 0.85, -4.14, 0.39],
  ['vase', -0.22, -6.9],
  ['tissue', 2.63, -8.4],
  ['mug', 3.29, -7.57],
  ['plates', 4.87, -7.12],
  ['vase', 7.21, -7.47],
  ['tin', 8.73, -9.13],
  ['tissue', 11.09, -8.05],
  ['vase', 12.87, -4.37],
  ['tin', 14.41, -2.21],
  ['tissue', 12.99, -1.65],
  ['mug', 11.32, 0.43],
  ['vase', 14.28, 2.92],
  ['mug', 12.75, 4.77, 0.655],
  ['tin', 14.1, 4.73, 0.655],
  ['tissue', 12.96, 6.32],
  ['plates', 11.02, 7.11],
  ['vase', 8.84, 8.31],
  ['tin', 7.21, 7.52],
  ['tissue', 5.01, 9.12],
  ['mug', 3.13, 8.75],
  ['vase', 0.87, 7.77],
  ['tin', -0.86, 6.74],
  ['vase', -2.67, 6.25, 0.78],
  ['mug', -2.29, 5.64, 0.78],
  ['tissue', -1.32, 10.52, 0.9],
  ['vase', 6.49, -2],
  ['plates', 8.14, 6.1, 0.45],
  ['tin', 10.13, -0.08, 0.42],
  ['tissue', -2.56, -3.06, 0.5],
  ['mug', 4.76, 4.21, 0.85],
  ['plates', -4.0, -0.44, 0.77],
  ['vase', 9.6, 4.78],
  ['tissue', 1.86, 3.64],
  // A pair of cans between the armchair and the coffee table can trigger a chain.
  ['tin', -1.735, -3.34],
].map(([kind, x, z, y = 0], id) => ({ kind, x, y, z, id }));

export const rooms = [
  [-4.6, 5.3, -10.4, 1.48, '客厅'],
  [-4.6, 5.3, 1.48, 11, '餐厅'],
  [5.3, 16.5, -10.4, -5.65, '长廊'],
  [5.3, 8.27, -5.65, 3.92, '储藏室'],
  [8.27, 16.5, -5.65, 3.92, '卧室'],
  [5.3, 16.5, 3.92, 11, '书房'],
];
export function room(x, z) {
  return rooms.find(([a, b, c, d]) => x >= a && x <= b && z >= c && z <= d)?.[4] || '家';
}
export function touches(p, b, r = 0.105) {
  return Math.abs(p.x - b.x) < b.w * 0.5 + r && Math.abs(p.z - b.z) < b.d * 0.5 + r;
}
export function floorAt(p, limit = 1.45, r = 0.06) {
  let y = 0;
  for (const b of solids) if (b.h <= limit + 0.001 && b.h > y && touches(p, b, r)) y = b.h;
  return y;
}
// Build an arc-length table, so the same movement rules work on every bend.
const controls = [
  [0, 5.15],
  [0, 2],
  [0, -0.48],
  [-0.53, -3.33],
  [-0.64, -5.31],
  [0.24, -7.16],
  [2.12, -8.06],
  [5.28, -8.09],
  [9.37, -8.12],
  [11.84, -7.83],
  [13.14, -6.39],
  [13.46, -3.88],
  [13.42, -1.84],
  [13.41, 0.45],
  [13.39, 2.43],
  [13.37, 4.63],
  [13.2, 6.23],
  [11.87, 7.84],
  [9.67, 8.21],
  [5.3, 8.23],
  [2.93, 8.18],
  [0.76, 7.21],
];
const nodes = [controls.at(-1), ...controls, ...controls.slice(0, 2)],
  samples = [];
let length = 0;
for (let i = 0; i <= controls.length * 100; i++) {
  const [x, z] = cubic(nodes, (i / 100 + 1) / (nodes.length - 1));
  const pt = { x, z, s: length };
  if (i) length += dist(samples.at(-1), pt);
  pt.s = length;
  samples.push(pt);
}
export const trackLength = length;
function center(s) {
  s = mod(s, length);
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
