import * as T from 'three';
import { makeBedding } from './bedding.js';
import { group, plane, mesh, batch } from './mesh.js';
import { tatami, pillowX } from './surfaces.js';
import { floorMaterial } from './environment.js';
import { bed, table, mapId, course } from './level.js';
import { furnish } from './furnishings.js';
import { PI, TAU, cos, sin, step, pick } from './math.js';
import { schoolDetail, schoolFurniture } from './school.js';

const hpi = PI * 0.5,
  cream = 0xf4e9d1,
  bronze = 0xc6874e,
  slate = 0x424949,
  walnut = 0x774329;
function cushion(d, p, colour, x, y, z, w, h, b, rx, ry, rz) {
  return d.cushion(p, x, y, z, w, h, b, colour, rx, ry, rz);
}
function cloth(d, p, w, h, n, m, colour, fn) {
  const g = new T.PlaneGeometry(w, h, n, m);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const v = fn(pos.getX(i), pos.getY(i), i);
    pos.setXYZ(i, ...v);
  }
  g.computeVertexNormals();
  return d.obj(mesh(p, g, d.vmat.drape), colour);
}
export function curtains(d, p, w, bottom, wall) {
  const colour = mapId === 0 ? 0x656077 : mapId === 2 ? 0xe2ded1 : 0xcccbb3;
  const size = Math.min(w * 0.245, mapId === 0 ? 0.915 : 0.763);
  if (mapId === 1) {
    // Paper-and-cedar sliding panels partially overlap the garden glazing.
    const a = group(p, 0, 0, 0.081),
      h = 2.73 - bottom,
      wide = Math.min(w * 0.283, 1.561);
    for (const s of [-1, 1]) {
      const x = s * (w * 0.5 - wide * 0.5);
      d.b(a, 0xf3e5c6, x, bottom + h * 0.5, 0.001, wide, h, 0.038, 0, 'paper');
      for (let i = 0; i <= 5; i++)
        d.b(
          a,
          0x96552b,
          x + wide * (i / 5 - 0.5),
          bottom + h * 0.5,
          0.036,
          i === 0 || i === 5 ? 0.047 : 0.019,
          h,
          0.047,
          0,
          'wood'
        );
      for (let i = 0; i <= 8; i++)
        d.b(a, 0x94572d, x, bottom + (h * i) / 8, 0.036, wide, 0.022, 0.051, 0, 'wood');
      d.b(a, 0x774322, x, bottom + 0.164, 0.041, wide, 0.338, 0.068, 0.009, 'wood');
    }
    d.b(a, 0xaf7442, 0, 2.806, 0, w + 0.18, 0.125, 0.193, 0, 'wood');
    return;
  }
  if (mapId === 3) {
    const blind = group(p, 0, 2.647, 0.112);
    for (let j = 0; j < (wall.position.z < -10 ? 3 : 9); j++) {
      const o = d.b(blind, 0xddd7bd, 0, -0.072 * j, 0, w, 0.012, 0.117);
      o.rotation.x = 0.294;
    }
    for (const x of [-0.41, 0.41]) d.c(blind, 0x887f63, x * w, -0.163, 0, 0.006, 0.006, 0.493, 'plain', 5);
    if (wall.position.z < -10) return;
  }
  for (const side of [-1, 1]) {
    const phase = d.r(0, 5),
      height = mapId === 3 ? 2.219 : 2.817;
    const curtain = group(p, side * (w * 0.5 - size * 0.38), 2.863 - height / 2, 0.222);
    cloth(d, curtain, size, height, 56, 19, colour, (x, y) => {
      const v = 0.5 - y / height;
      const u = x / size + 0.5;
      const ripples = sin(u * 41.73 + phase + v * 0.61) + 0.38 * sin(u * 91.7 + v * 2.578);
      const tied = mapId === 2 ? 0.414 * sin(v * 2.571) ** 4 : 0.137 * v;
      return [
        x * (1.097 - tied) + tied * side * size * 0.46,
        y + 0.024 * sin(u * 22.811 + phase) * v ** 5,
        ripples * (0.058 + 0.031 * v) * (1 - 0.65 * tied) + 0.041 * cos(v * 5.678 + phase),
      ];
    });
    if (mapId === 2)
      d.b(curtain, 0xc29b63, 0.079 * side, -0.37, 0.054, size * 0.852, 0.081, 0.144, 0.037, 'fabric');
  }
}

export function bedFrame(d, p) {
  const { x, z, w, h, d: depth } = bed;
  makeBedding(d);
  const a = group(p, x, 0, z);
  const hospital = mapId === 3;
  const base = [0x583927, 0x754523, 0x775138, 0x9ea8a9][mapId];
  const fabric = [0x506782, 0xcb9f6a, 0x717977, 0x6c9997][mapId];
  const material = hospital ? 'metal' : 'wood';
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      d.b(
        a,
        base,
        s * (w * 0.5 - 0.125),
        h * 0.263,
        t * (depth * 0.5 - 0.14),
        0.122,
        h * 0.53,
        0.109,
        0.012,
        material
      );
      if (hospital)
        d.o(a, slate, s * (w * 0.5 - 0.125), 0.051, t * (depth * 0.5 - 0.14), 0.057, 0.062, 0.055);
    }
    d.b(a, base, 0, h - 0.283, s * (depth * 0.5 - 0.064), w, 0.158, 0.11, 0.026, material);
  }
  d.b(a, base, 0, h - 0.342, 0, w - 0.05, 0.085, depth - 0.052, 0.02, material);
  d.b(a, 0xe7e3d7, 0, h - 0.155, 0, w - 0.031, 0.213, depth - 0.036, 0.089, 'fabric', 3);
  d.b(a, base, w * 0.5 + 0.046, 0.59, 0, 0.12, 1.116, depth + 0.011, 0.053, material);
  if (!hospital) {
    for (let j = 0; j < 7; j++) {
      const zz = depth * ((j + 0.5) / 7 - 0.5);
      cushion(d, a, fabric, w * 0.5 - 0.042, 0.875, zz, 0.096, 0.46, depth / 7 - 0.011);
      d.o(a, 0x3d3b3c, w * 0.5 - 0.096, 0.876, zz, 0.012, 0.016, 0.016, 'fabric', 8);
    }
  } else {
    for (const side of [-1, 1]) {
      d.rod(a, 0xa9b9b9, [-1.426, 0.359, side * 0.94], [-1.426, 0.866, side * 0.94], 0.031, 0.031, 'metal');
      d.rod(a, 0xa9b9b9, [-0.648, 0.359, side * 0.94], [-0.648, 0.866, side * 0.94], 0.031, 0.031, 'metal');
      d.rod(a, 0xa9b9b9, [-1.426, 0.856, side * 0.94], [-0.648, 0.856, side * 0.94], 0.033, 0.033, 'metal');
    }
  }
  // Analytic folds wrap over the mattress edge and tuck under the duvet.
  const wide = w * 0.75,
    half = depth * 0.5;
  const blanket = group(a, -w * 0.109, h, 0);
  function fold(x, y) {
    const z = -y;
    const edge = step(half - 0.054, half + 0.197, Math.abs(z));
    const crease =
      0.009 * sin(24 * x + 3.8 * z) + 0.006 * sin(x * 11.1 - z * 17) + 0.004 * cos(39 * z + 6 * x);
    const gather = 0.009 * sin(19.325 * x + 0.02) * step(0.527, 0.99, Math.abs(z) / half);
    const scallop = edge * (0.017 * sin(19.325 * x + 0.07) + 0.018 * sin(7.04 * x - 2.13 * z));
    const roll = 0.033 * Math.exp(-(((x - wide * 0.5 + 0.128) / 0.077) ** 2));
    const extent = Math.min(Math.abs(z), half) + 0.013 + 0.058 * edge + scallop;
    return [
      x + 0.013 * sin(z * 9),
      0.009 + roll + crease + gather - 0.283 * edge + scallop,
      Math.sign(z) * extent,
    ];
  }
  cloth(d, blanket, wide, depth + 0.411, 61, 54, fabric, fold).material = d.quilt;
  for (const s of [-1, 1]) {
    const px = pillowX();
    const pillow = cushion(
      d,
      a,
      0xf5ece0,
      px,
      h + 0.021,
      s * depth * 0.23,
      0.642,
      0.157,
      depth * 0.434,
      0.012 * s,
      -0.06 * s,
      0.053
    );
    pillow.children[0].material = d.sheet;
    if (s < 0 && !hospital)
      furnish(d, a, 'pillows0', px - 0.142, h + 0.123, s * depth * 0.23, 0.67, 0.339, 0.248, -hpi);
  }
  d.g.shadow(a, 0, 0, w * 1.32, depth * 1.325, 0.011, 0.76);
}

function piano(d, a, w, h, z) {
  d.b(a, 0x252126, 0, h * 0.57, 0, w, h * 0.83, z * 0.72, 0.023, 'tile');
  d.b(a, 0x171920, 0, h, 0, w + 0.048, 0.065, z * 0.8, 0.012, 'tile');
  d.b(a, 0x292627, 0, h * 0.589, z * 0.434, w, 0.119, z * 0.31, 0.019, 'tile');
  for (let i = 0; i < 42; i++) {
    const x = ((i - 20.5) * w) / 45;
    d.b(a, 0xf7f0db, x, h * 0.663, z * 0.492, w / 45 - 0.003, 0.031, z * 0.298, 0);
    if (![2, 6].includes(i % 7))
      d.b(a, 0x141517, x + w / 90, h * 0.691, z * 0.439, w / 69, 0.043, z * 0.198, 0);
  }
  for (const s of [-1, 1])
    d.b(a, 0x161921, s * (w * 0.5 - 0.072), h * 0.281, z * 0.491, 0.094, h * 0.568, 0.094, 0.011, 'tile');
  for (let j = -1; j <= 1; j++)
    d.b(a, 0xd29d51, j * 0.067, 0.114, z * 0.445, 0.043, 0.024, 0.232, 0.008, 'metal');
  d.b(a, bronze, 0, h * 0.761, z * 0.364, 0.237, 0.031, 0.011, 0, 'metal');
  for (const s of [-1, 1]) {
    const score = group(a, 0.136 * s, h * 0.854, z * 0.404);
    score.rotation.x = -0.164;
    d.b(score, cream, 0, 0, 0, 0.267, 0.319, 0.009);
    for (let j = 0; j < 18; j++) d.b(score, 0x75665b, 0, 0.124 - 0.013 * j, 0.005, 0.222, 0.002, 0.002);
  }
}

export function westWing(d) {
  let p = d.zone();
  furnish(d, p, 'armchair', -9.86, 0, -6.02, 1.168, 1.083, 1.08, 2.264);
  d.c(p, walnut, -7.77, 0.536, -7.82, 0.38, 0.374, 0.081, 'wood', 32);
  d.c(p, walnut, -7.77, 0.231, -7.82, 0.061, 0.127, 0.514, 'wood');
  d.c(p, walnut, -7.77, 0.032, -7.82, 0.308, 0.344, 0.058, 'wood');
  for (let i = 0; i < 6; i++) d.plant(p, -5.331 - i * 0.453, 0.013, -9.949, 0.167, 0.843 + i * 0.083);
  d.shade(p, -6.137, 0, -5.114, 1.587);
  batch(p);
  p = d.zone();
  piano(d, group(p, -9.42, 0, -1.86), 1.823, 1.176, 1.671);
  cushion(d, p, 0x4c3533, -8.98, 0.418, -0.4, 0.86, 0.112, 0.43);
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      d.b(p, walnut, -8.98 + x * 0.321, 0.207, -0.4 + 0.144 * z, 0.06, 0.413, 0.059, 0, 'wood');
  d.cabinet(p, -5.08, -1.32, -hpi, 2.36, 0.83, 0.73, 0xb28452, 3, 2);
  const deck = group(p, -5.08, 0.845, -1.49, -hpi);
  d.b(deck, 0x302c2b, 0, 0.055, 0, 0.572, 0.119, 0.474, 0.02, 'wood');
  d.c(deck, 0x111114, 0, 0.126, 0, 0.198, 0.198, 0.029, 'tile', 36);
  d.c(deck, 0xb86146, 0, 0.141, 0, 0.061, 0.061, 0.014);
  d.rod(deck, cream, [0.233, 0.174, -0.152], [0.133, 0.184, 0.086], 0.011, 0.009, 'metal');
  d.frame(p, -10.744, 1.717, -1.598, hpi, 1.262, 1.025, 11);
  d.pendant(p, -7.83, 2.54, -0.671);
  batch(p);
  p = d.zone();
  for (const z of [4.23, 5.39]) {
    const machine = group(p, -10.21, 0, z, hpi);
    d.b(machine, 0xe5e1db, 0, 0.538, 0, 1.123, 1.062, 0.947, 0.044, 'tile', 2);
    d.b(machine, slate, 0, 0.891, 0.471, 1.01, 0.158, 0.023, 0.006);
    d.c(machine, 0xc4bab9, 0.347, 0.889, 0.511, 0.053, 0.053, 0.041, 'metal').rotation.x = hpi;
    d.c(machine, 0xb0b3b9, 0, 0.447, 0.468, 0.364, 0.364, 0.056, 'metal', 36).rotation.x = hpi;
    d.c(machine, 0x1a2833, 0, 0.447, 0.501, 0.312, 0.312, 0.057, 'tile', 36).rotation.x = hpi;
    d.b(machine, 0x9fc5d5, -0.318, 0.891, 0.493, 0.204, 0.061, 0.018, 0, 'glow');
  }
  const board = group(p, -7.3, 0, 7.58, hpi);
  cushion(d, board, 0xc2d2d3, 0, 0.729, 0, 1.66, 0.07, 0.62);
  for (const s of [-1, 1])
    for (const q of [-1, 1])
      d.rod(board, cream, [-s * 0.64, 0.01, q * 0.18], [s * 0.64, 0.708, q * 0.18], 0.021, 0.021, 'metal');
  d.cabinet(p, -8.19, 10.47, PI, 3.64, 1.08, 0.83, 0xacc5bd, 4, 3);
  cushion(d, p, cream, -9.02, 1.151, 10.383, 0.744, 0.139, 0.601);
  cushion(d, p, 0xb4c2cd, -9.013, 1.261, 10.354, 0.741, 0.162, 0.606);
  d.pendant(p, -7.275, 2.437, 6.054);
  batch(p);
}

function chair(d, a, w, h, b, school = false) {
  const frame = school ? 0x566460 : 0x73482d;
  const m = school ? 'metal' : 'wood';
  const size = school ? 0.031 : 0.059;
  for (const s of [-1, 1]) {
    for (const f of [-1, 1]) {
      d.rod(
        a,
        frame,
        [s * w * 0.428, 0, f * b * 0.43],
        [s * w * 0.401, h - 0.041, f * b * 0.369],
        size * 0.55,
        size * 0.511,
        m
      );
      d.c(a, 0x241e1b, s * w * 0.428, 0.016, f * b * 0.43, size * 0.606, size * 0.606, 0.032, 'plain', 6);
    }
    d.rod(
      a,
      frame,
      [s * w * 0.395, h - 0.089, -b * 0.362],
      [s * w * 0.395, h + 0.468, -b * 0.51],
      size * 0.529,
      size * 0.518,
      m
    );
  }
  d.b(a, school ? 0xc58642 : 0xba9362, 0, h - 0.039, 0, w, 0.082, b, 0.028, 'wood');
  d.b(a, school ? 0xb77a40 : 0xb68659, 0, h + 0.342, -b * 0.443, w, 0.224, 0.064, 0.023, 'wood').rotation.x =
    -0.139;
}
function sink(d, a, w, h, b) {
  d.b(a, 0xdacfb8, 0, h - 0.04, 0, w + 0.046, 0.089, b + 0.041, 0.018, 'tile');
  d.b(a, 0x8f9699, 0, h, 0, 0.883, 0.031, 0.539, 0.014, 'metal');
  d.b(a, slate, 0, h + 0.014, 0, 0.808, 0.019, 0.51, 0.007, 'tile');
  d.tube(
    a,
    0xc9d2cf,
    [
      [0, h, -0.288],
      [0, h + 0.309, -0.282],
      [0, h + 0.361, -0.124],
      [0, h + 0.218, 0.016],
    ],
    0.021,
    'metal'
  );
  for (const s of [-1, 1]) d.c(a, 0xdcccb3, s * 0.133, h + 0.055, -0.317, 0.039, 0.036, 0.109, 'metal');
}
function kitchen(d, a, w, h, b, kind) {
  const home = mapId === 2;
  const colours = home ? 0x4d615f : mapId === 3 ? 0xbad4c9 : 0xad7546;
  d.cabinet(a, 0, 0, 0, w, h - 0.048, b, colours, Math.max(2, Math.round(w / 0.676)), 1, 0x443831);
  if (kind === 'island') {
    d.b(a, 0xeee3cb, 0, h - 0.059, 0, w + 0.039, 0.134, b + 0.068, 0.019, 'tile');
    d.lathe(
      a,
      0xd6d6cd,
      -0.807,
      h,
      0.136,
      [
        [0.119, 0],
        [0.236, 0.119],
        [0.221, 0.133],
        [0.108, 0.027],
        [0.004, 0.026],
      ],
      'tile'
    );
    for (let i = 0; i < 7; i++)
      d.o(
        a,
        i % 2 ? 0xf09739 : 0xc44125,
        -0.807 + 0.126 * sin(i * 2.4),
        h + 0.117 + (i % 3) * 0.028,
        0.136 + 0.114 * cos(i * 2.4),
        0.072,
        0.07,
        0.07,
        'plain',
        11
      );
  } else {
    sink(d, a, w, h, b);
    if (kind !== 'kitchen') return;
    const oven = group(a, w * 0.317, 0, 0);
    d.b(oven, slate, 0, h + 0.012, 0, 1.102, 0.041, 0.651, 0.016, 'tile');
    d.b(oven, 0x1d1c1e, 0, 0.468, b * 0.5 + 0.036, 1.051, 0.774, 0.045, 0.012, 'tile');
    d.b(oven, 0x0e141c, 0, 0.386, b * 0.5 + 0.076, 0.857, 0.511, 0.041, 0.013, 'tile');
    d.rod(
      oven,
      0xc5c5bf,
      [-0.397, 0.695, b * 0.5 + 0.13],
      [0.397, 0.695, b * 0.5 + 0.13],
      0.025,
      0.025,
      'metal'
    );
    for (const s of [-1, 1])
      for (const j of [-1, 1])
        d.c(oven, 0x15151b, 0.258 * s, h + 0.043, 0.153 * j, 0.124, 0.123, 0.017, 'tile', 20);
    d.b(oven, 0xb9c1c1, 0, 2.39, -0.139, 0.62, 1.179, 0.477, 0.02, 'metal');
    d.b(oven, 0xddd8ca, 0, 1.944, -0.03, 1.171, 0.194, 0.832, 0.033, 'metal');
    for (let i = 0; i < 4; i++) {
      const x = -w * 0.395 + i * 0.272;
      d.c(a, 0xf2ebdb, x, h + 0.126, -0.052, 0.094, 0.109, 0.263, 'tile');
      d.c(a, walnut, x, h + 0.28, -0.052, 0.124, 0.122, 0.047, 'wood');
    }
  }
}
function fixture(d, p, obj) {
  const { model: kind, x, z, width: w, depth: b, h, rot, tint } = obj;
  const a = group(p, x, 0, z, rot);
  if (schoolFurniture(d, a, obj)) return;
  switch (kind) {
    case 'armchair':
    case 'sofa': {
      const lounge = kind === 'armchair';
      const name = lounge ? 'armchair' : mapId === 1 || w < 3 ? 'settee' : 'chester';
      const cushionColour = mapId === 1 ? 0xe2c098 : 0xb99579;
      furnish(d, a, name, 0, 0.008, 0, w, h + (lounge ? 0.651 : 0.512), b);
      if (!lounge) {
        furnish(d, a, 'pillows0', w * 0.282, h, -b * 0.101, 0.626, 0.391, 0.233, 0.103, cushionColour);
        furnish(d, a, 'pillows1', -w * 0.308, h, -b * 0.051, 0.508, 0.422, 0.227, -0.13);
      }
      break;
    }
    case 'fridge':
      d.b(a, 0x909796, 0, h * 0.5, 0, w, h, b - 0.09, 0.05, 'metal');
      for (let s of [-1, 1]) {
        d.b(a, 0xbfbeb2, s * w * 0.25, h * 0.693, b * 0.48, w * 0.493, h * 0.608, 0.119, 0.019, 'metal');
        d.b(a, 0x514742, 0.056 * s, h * 0.643, b * 0.566, 0.03, 0.564, 0.061, 0.011, 'tile');
      }
      d.b(a, 0xbabbb4, 0, h * 0.202, b * 0.481, w, h * 0.346, 0.136, 0.014, 'metal');
      for (let i = 0; i < 4; i++) {
        const q = group(a, -0.243 + i * 0.119, h * 0.822 - 0.14 * (i % 3), b * 0.48 + 0.069);
        q.rotation.z = d.r(-0.18, 0.18);
        d.b(q, [0xe8d39b, 0xe1ece2, 0xe5b78d, 0xffefab][i], 0, 0, 0, 0.134, 0.167, 0.009);
        d.o(q, i % 2 ? 0xba5e38 : 0x2c6864, 0, 0.066, 0.012, 0.019, 0.019, 0.007, 'plain', 8);
      }
      break;
    case 'sink':
    case 'wash':
    case 'island':
    case 'kitchen':
      kitchen(d, a, w, h, b, kind);
      break;
    case 'tv':
      d.cabinet(a, 0, 0, 0, w, h, b, tint || 0x895539, 4, 1);
      if (!d.television) d.tv(p, x, z, rot, h);
      else {
        d.b(a, 0x18181f, 0, h + 0.822, 0, 2.834, 1.412, 0.096, 0.027, 'tile');
        d.b(a, 0x242435, 0, h + 0.822, 0.05, 2.769, 1.358, 0.009, 0.002, 'tile');
        for (const s of [-1, 1])
          d.rod(a, 0x272229, [s * 0.684, h + 0.139, 0], [s * 0.831, h + 0.008, 0.167], 0.025);
      }
      break;
    case 'cabinet':
    case 'sideboard':
    case 'entry':
    case 'wardrobe':
      d.cabinet(
        a,
        0,
        0,
        0,
        w,
        h,
        b,
        tint || [walnut, 0x945934, 0x996d45, 0x819490][mapId],
        Math.max(1, Math.round(w / 0.769)),
        kind === 'wardrobe' ? 1 : 2
      );
      if (kind === 'sideboard') {
        d.b(a, bronze, 0, 1.721, -b * 0.41, 1.311, 1.304, 0.068, 0.028, 'metal');
        d.b(a, 0x858b8b, 0, 1.72, -b * 0.335, 1.241, 1.234, 0.038, 0.016, 'tile');
      } else if (kind === 'entry') {
        for (let i = 0; i < 5; i++)
          cushion(
            d,
            a,
            0x876754,
            -0.79 + i * 0.393,
            0.068,
            b * 0.5 + 0.312,
            0.252,
            0.119,
            0.391,
            0,
            0.16 * sin(3.1 * i)
          );
      } else if (kind === 'wardrobe') {
        for (let n = -1; n <= 1; n++)
          d.rod(
            a,
            bronze,
            [n * 0.701, h * 0.382, b * 0.5 + 0.069],
            [n * 0.701, h * 0.623, b * 0.5 + 0.068],
            0.019,
            0.019,
            'metal'
          );
      } else if (w > 1.3) d.books(a, w * 0.28, h, 0, 3, 0.243);
      break;
    case 'shelf':
      d.shelf(a, 0, 0, 0, w, h, b, Math.max(2, Math.ceil(w / 1.26)), Math.floor(h / 0.425));
      break;
    case 'dining':
      d.table(a, 0, 0, w, h, b, 0xb48a5f);
      d.b(a, 0xb7b5a1, 0, h + 0.009, 0.011, w * 0.333, 0.014, b, 0.005, 'fabric');
      for (let s of [-1, 1]) {
        d.c(a, cream, s * w * 0.264, h + 0.023, 0.011, 0.192, 0.147, 0.038, 'tile');
        d.c(a, 0xdae1ce, s * w * 0.264, h + 0.049, 0.011, 0.161, 0.129, 0.026, 'tile');
      }
      break;
    case 'chair':
    case 'schoolChair':
      chair(d, a, w, h, b, kind === 'schoolChair');
      break;
    case 'stool':
      d.c(a, 0x9b7544, 0, h - 0.028, 0, w * 0.52, w * 0.52, 0.059, 'wood', 24);
      for (let i = 0; i < 4; i++) {
        const a0 = (TAU * i) / 4 + 0.66;
        d.rod(
          a,
          walnut,
          [cos(a0) * w * 0.49, 0, sin(a0) * w * 0.49],
          [cos(a0) * w * 0.38, h - 0.024, sin(a0) * w * 0.38],
          0.019,
          0.027,
          'wood'
        );
      }
      break;
    case 'zaisu':
    case 'bench':
      d.b(a, walnut, 0, h * 0.535, 0, w, 0.101, b, 0.026, 'wood');
      for (let s of [-1, 1])
        d.b(a, walnut, s * w * 0.384, h * 0.28, 0.006, 0.081, h * 0.563, b * 0.737, 0.013, 'wood');
      cushion(d, a, kind === 'zaisu' ? 0x486463 : 0x968678, 0, h * 0.793, 0, w, h * 0.418, b);
      if (kind === 'zaisu') {
        d.b(a, walnut, 0, h + 0.123, -b * 0.47, w * 0.9, 0.491, 0.061, 0.024, 'wood').rotation.x = -0.17;
        cushion(d, a, 0x486463, 0, h + 0.211, -b * 0.411, w * 0.79, 0.254, 0.079, -0.17);
      }
      break;
    case 'bonsai':
      d.c(a, 0x8d8b79, 0, 0.164, 0, 0.505, 0.38, 0.293, 'tile', 13);
      furnish(d, a, 'taro', 0, 0.196, 0, 1.632, 1.431, 1.717);
      break;
    case 'altar':
      d.b(a, walnut, 0, h * 0.5, 0, w, h, b, 0.026, 'wood');
      d.lathe(
        a,
        0x434548,
        -0.622,
        h,
        0,
        [
          [0.133, 0],
          [0.193, 0.108],
          [0.142, 0.311],
          [0.083, 0.386],
          [0.091, 0.512],
          [0.07, 0.517],
        ],
        'tile'
      );
      d.plant(a, 0.523, h, 0.042, 0.155, 0.81);
      d.frame(a, 0, 1.591, -0.263, 0, 0.923, 1.651, 11);
      break;
    case 'screen':
      for (let j = -1; j <= 1; j++) {
        const panel = group(a, w * j * 0.332, 0, 0, j === 0 ? 0.113 : -0.113);
        d.b(
          panel,
          mapId === 3 ? 0x84b7bb : 0xe8d6b6,
          0,
          h * 0.517,
          0,
          w / 3,
          h * 0.922,
          b * 0.17,
          0,
          'fabric'
        );
        for (const s of [-1, 1])
          d.b(panel, mapId === 3 ? slate : walnut, (s * w) / 6, h * 0.5, 0, 0.04, h, b * 0.34);
        if (mapId === 1)
          for (let k = 0; k < 5; k++)
            d.b(panel, walnut, 0, 0.24 + 0.357 * k, 0.005, w * 0.334, 0.025, b * 0.191);
      }
      break;
    case 'fireplace':
      fireplace(d, a, w, h, b);
      break;
    case 'piano':
      piano(d, a, w, h, b);
      break;
    case 'arcade':
      d.b(a, 0x343741, 0, h * 0.5, -0.184, w, h, b * 0.786, 0.043, 'tile');
      d.b(a, 0xb14835, 0, 0.876, 0.531, w, 0.282, 0.437, 0.024, 'tile');
      d.b(a, 0x217381, 0, 1.46, 0.373, w * 0.82, 0.701, 0.034, 0.012, 'glow');
      for (let s of [-1, 1]) {
        d.c(a, 0xe6b564, 0.238 * s, 1.043, 0.619, 0.022, 0.022, 0.137, 'metal');
        d.o(a, 0xb3213a, 0.238 * s, 1.139, 0.619, 0.054, 0.054, 0.054, 'tile');
      }
      break;
    case 'pool':
      d.table(a, 0, 0, w, h, b, walnut);
      d.b(a, 0x1c665d, 0, h + 0.006, 0, w - 0.1, 0.021, b - 0.1, 0, 'fabric');
      for (const s of [-1, 1]) {
        d.b(a, walnut, s * (w * 0.5 - 0.051), h + 0.058, 0, 0.103, 0.094, b, 0.02, 'wood');
        d.b(a, walnut, 0, h + 0.058, s * (b * 0.5 - 0.05), w, 0.094, 0.102, 0.019, 'wood');
        for (let j = -1; j <= 1; j++)
          d.c(a, 0x1a1e25, j * w * 0.483, h + 0.105, s * (b * 0.5 - 0.088), 0.076, 0.077, 0.017);
      }
      for (let i = 0; i < 12; i++)
        d.o(
          a,
          pick(d.r, d.bookColors),
          d.r(-1.31, 1.33),
          h + 0.064,
          d.r(-0.511, 0.566),
          0.049,
          0.049,
          0.049,
          'tile',
          10
        );
      d.rod(a, 0xead6ab, [-1.471, h + 0.084, -0.81], [0.37, h + 0.064, 0.363], 0.014, 0.009, 'wood');
      break;
    default:
      throw Error('Missing furniture ' + kind);
  }
}

function fireplace(d, a, w, h, b) {
  const stone = [0x908980, 0xb6a18a, 0x998471, 0x9e9280, 0x816f61];
  d.b(a, 0x262222, 0, h * 0.5, 0, w - 0.05, h, b * 0.82);
  for (let j = 0; j < 11; j++) {
    const n = 4 + (j % 2),
      cw = w / n;
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * cw;
      if (j <= 4 && Math.abs(x) < 0.687) continue;
      d.b(
        a,
        pick(d.r, stone),
        x,
        ((j + 0.5) * h) / 11,
        b * 0.423,
        cw - 0.013,
        h / 11 - 0.016,
        0.126,
        0.014,
        'tile'
      );
    }
  }
  d.b(a, walnut, 0, 1.207, b * 0.41, w + 0.22, 0.162, 0.486, 0.025, 'wood');
  d.tv(a, 0, 0.539, 0, 0, true);
  for (let j = 0; j < 6; j++)
    d.rod(
      a,
      0x432e23,
      [-0.474, 0.167 + j * 0.032, 0.431],
      [0.49, 0.199 + j * 0.032, 0.39],
      0.038,
      0.055,
      'wood'
    );
  for (let i = 0; i < 23; i++)
    d.o(
      a,
      i % 2 ? 0xff742a : 0xffc066,
      d.r(-0.431, 0.438),
      d.r(0.112, 0.269),
      0.468,
      0.038,
      0.032,
      0.024,
      'glow',
      8
    );
  d.g.glow(a, 0xff7633, 0, 0.291, 0.532, 1.829, 0.651);
}

function japanese(d, p) {
  const tray = group(p, table.x + 0.006, table.h, table.z - 0.299, 0.017);
  d.b(tray, 0x46291e, 0, 0.001, 0, 1.411, 0.004, 0.575, 0.002, 'wood');
  for (const s of [-1, 1]) {
    d.b(tray, 0x41201c, s * 0.701, 0.011, 0, 0.012, 0.022, 0.591, 0.004, 'wood');
    d.b(tray, 0x41201c, 0, 0.011, s * 0.286, 1.41, 0.022, 0.014, 0.004, 'wood');
  }
  furnish(d, tray, 'cream', -0.071, 0.004, -0.043, 0.123, 0.119, 0.168, 0.181);
  furnish(d, p, 'square', 1.151, table.h, -2.831, 0.247, 0.023, 0.247, -0.12);
  for (let j = 0; j < 3; j++)
    d.o(
      p,
      [0x92a45b, 0xe2b7a7, 0xe8e1ce][j],
      1.151 + 0.066 * cos((j * TAU) / 3),
      table.h + 0.054,
      -2.831 + 0.062 * sin((j * TAU) / 3),
      0.05,
      0.041,
      0.053,
      'plain',
      10
    );
  const vase = group(p, -4.324, 0.844, -0.178, hpi);
  furnish(d, vase, 'teapot', 0, 0, 0, 0.197, 0.186, 0.313, 1.322, 0x978370);
  for (let j = 0; j < 3; j++) furnish(d, vase, 'cup', 0.301, 0.082 * j, 0.021, 0.141, 0.091, 0.15, 0.41 * j);
  furnish(d, p, 'weave', -4.98, 0.665, -8.026, 0.469, 0.156, 0.354, 0.03);
  furnish(d, p, 'glaze', -7.982, 0.867, 11.071, 0.239, 0.433, 0.24);
  const woven = floorMaterial(d, 'tatami');
  for (const [x, z, w, b] of tatami) {
    plane(p, woven, x, 0.008, z, w, b, -hpi);
    const cols = 6,
      rows = 3;
    for (let i = 0; i <= cols; i++)
      d.b(p, 0x3b5245, x + w * (i / cols - 0.5), 0.009, z, 0.042, 0.012, b, 0, 'fabric');
    for (let i = 0; i <= rows; i++) d.b(p, 0x74664d, x, 0.009, z + b * (i / rows - 0.5), w, 0.013, 0.012);
  }
  for (const [x, z] of [
    [-0.15, -2.99],
    [-13.703, -3.568],
    [0.13, 4.869],
    [-7.332, 3.585],
    [-12.22, 8.542],
  ]) {
    const lamp = group(p, x, 2.453, z);
    d.c(lamp, slate, 0, 0.32, 0, 0.011, 0.011, 0.682, 'metal');
    d.lathe(
      lamp,
      0xffe9bc,
      0,
      0,
      0,
      [
        [0.149, -0.264],
        [0.336, -0.213],
        [0.442, -0.114],
        [0.467, 0],
        [0.446, 0.115],
        [0.331, 0.217],
        [0.149, 0.266],
      ],
      'paper'
    );
    for (let j = -6; j <= 6; j++) {
      const r = 0.468 * Math.sqrt(1 - (j * 0.137) ** 2);
      d.c(lamp, 0x98623a, 0, 0.034 * j, 0, r, r, 0.006, 'wood', 28);
    }
    d.c(lamp, walnut, 0, -0.267, 0, 0.153, 0.157, 0.031);
  }
  // Wood rails and papered storage doors between the rooms.
  for (const z of [-7.58, 1.332]) {
    for (const s of [-1, 1]) {
      const q = group(p, 3.489 * s, 0, z);
      d.b(q, 0xe3dbbd, 0, 1.16, 0, 1.91, 2.298, 0.216, 0, 'fabric');
      for (const side of [-1, 1]) {
        d.b(q, walnut, side * 0.931, 1.171, 0, 0.058, 2.343, 0.248, 0, 'wood');
        d.c(q, 0x3c3028, -s * 0.69, 1.036, 0.111 * side, 0.063, 0.063, 0.033, 'metal', 20).rotation.x = hpi;
      }
    }
  }
  for (let i = 0; i <= 14; i++)
    d.b(p, 0x7b5236, -17.311 + 1.528 * i, 2.879, -9.57, 0.127, 0.236, 4.11, 0, 'wood');
  for (let i = 0; i < 7; i++) {
    const r = 0.171 + 0.05 * sin(i * 2.87);
    d.o(
      p,
      0x908b7a,
      -7.22 + 0.856 * cos(i * 0.818),
      0.056,
      -2.933 + 0.825 * sin(i * 0.818),
      r,
      0.135,
      r * 0.854,
      'tile',
      8
    );
  }
  d.shade(p, -11.663, 0.549, -2.326, 0.447, 0.659);
}
function american(d, p) {
  for (const [x, z] of [
    [-2.282, 1.817],
    [-2.282, 0.572],
    [-2.282, -0.661],
    [8.41, 2.641],
    [-3.181, 8.42],
  ]) {
    furnish(d, p, 'pendant', x, 2.149, z, 0.527, 0.545, 0.527);
    d.c(p, slate, x, 2.83, z, 0.012, 0.012, 0.37, 'metal');
    d.o(p, 0xffd18a, x, 2.162, z, 0.124, 0.059, 0.121, 'glow');
    d.g.glow(p, 0xffd193, x, 2.169, z, 1.12, 0.317);
  }
  for (const z of [-3.029, 0.571]) d.shade(p, 21.363, 0.613, z, 0.476, 0.867);
  for (let i = 0; i < 3; i++) {
    d.frame(p, 3.626, 1.771, 3.532 + 0.906 * i, hpi, 0.728, 0.812, i);
    d.frame(p, 7.547 + i * 0.879, 1.613, 6.698, 0, 0.673, 0.944, [13, 6, 4][i]);
  }
  for (const [x, z] of [
    [9.035, 10.11],
    [8.031, -11.446],
    [19.572, -2.09],
  ]) {
    furnish(d, p, 'fan', x, 2.488, z, 0.319, 0.517, 0.319);
    const blades = furnish(d, p, 'blades', x, 2.576, z, 1.463, 0.073, 1.463);
    blades.traverse((o) => (o.userData.keep = true));
    d.rotors.push(blades);
  }

  // Differentiate the entry, breakfast nook and den from a cat's height.
  d.frame(p, 0.721, 1.534, -7.41, 0, 1.536, 1.157, 5);
  d.frame(p, 3.148, 1.631, -7.413, 0, 0.856, 0.947, 10);
  d.frame(p, 5.563, 1.721, -3.538, PI, 1.884, 1.212, 12);
  d.frame(p, -3.417, 1.818, -7.629, PI, 1.043, 1.042, 9);
  d.frame(p, 23.272, 1.772, -6.547, 0, 0.926, 1.311, 3);
  for (const [x, z, yaw] of [
    [-0.631, -7.403, 0],
    [4.121, -7.405, 0],
    [3.412, 3.384, -hpi],
    [4.007, -3.558, PI],
    [22.38, -6.549, 0],
  ]) {
    const switchPlate = group(p, x, 1.139, z, yaw);
    d.b(switchPlate, 0xfcf4e9, 0, 0, 0, 0.098, 0.164, 0.017, 0.005, 'tile');
    d.b(switchPlate, 0xe4dccc, 0, 0.002, 0.014, 0.057, 0.098, 0.017, 0.005, 'tile').rotation.x = -0.135;
    d.b(switchPlate, 0x9b9b91, 0, -0.031, 0.023, 0.033, 0.004, 0.004);
  }
  // Recessed panels and a shelf follow the corridor along the run.
  for (let j = 0; j < 7; j++) {
    const x = 0.002 + j * 0.63;
    d.b(p, 0xcaba9b, x, 0.535, -7.404, 0.613, 0.73, 0.024, 0.01, 'wood');
    d.b(p, 0xeadfca, x, 0.535, -7.389, 0.54, 0.664, 0.011);
  }
  d.b(p, 0xf7ecde, 2.01, 0.945, -7.377, 4.661, 0.053, 0.094, 0.012, 'wood');
  furnish(d, p, 'notes', 7.48, table.h, -9.948, 0.426, 0.024, 0.24, 0.089);
  furnish(d, p, 'weave', 3.055, 0.954, -2.255, 0.461, 0.213, 0.65, 0.059);
  furnish(d, p, 'library', 15.073, 0.944, -15.913, 0.286, 0.33, 0.251, 0.036);
  furnish(d, p, 'notebook', 12.49, 0.471, 12.373, 0.292, 0.039, 0.342, 0.197);
  const counter = group(p, 3.194, 0, -1.61, -hpi);
  for (const s of [-1, 1]) {
    const cabinet = group(counter, s * 0.69, 1.587, 0);
    for (const j of [-1, 1]) {
      const x = j * 0.343;
      d.b(cabinet, 0x576e68, x, 0.527, 0, 0.683, 1.054, 0.401, 0.017, 'wood');
      d.b(cabinet, 0x768b7f, x, 0.527, 0.218, 0.648, 1.011, 0.047, 0.012, 'wood');
      d.b(cabinet, 0x51665d, x, 0.527, 0.247, 0.531, 0.893, 0.016, 0.006, 'wood');
      d.rod(cabinet, bronze, [j * 0.092, 0.126, 0.269], [j * 0.092, 0.316, 0.269], 0.015, 0.015, 'metal');
    }
  }
}
export function otherHomes(d) {
  const p = d.zone();
  bedFrame(d, p);
  d.table(p, table.x, table.z, table.w, table.h, table.d, mapId === 1 ? 0x854224 : 0xb27d54);
  d.remote(p);
  d.workstation(p);
  if (mapId === 1) japanese(d, p);
  else if (mapId === 2) american(d, p);
  else schoolDetail(d, p);
  batch(p);
  const zones = new Map();
  for (const ob of course.fixtures) {
    const ix = Math.floor(ob.x / 8) + ':' + Math.floor(ob.z / 8);
    if (!zones.has(ix)) zones.set(ix, d.zone());
    fixture(d, zones.get(ix), ob);
  }
  for (const q of zones.values()) batch(q);
  const fixtures =
    mapId === 1
      ? [
          [0, 4.87],
          [0.041, -3.03],
          [-13.703, -3.568],
          [-7.332, 3.585],
          [-12.22, 8.542],
          [-9.731, -9.638],
          [-2.091, -9.731],
          [-13.017, 4.974],
          [-6.39, -2.686],
          [-3.081, 8.451],
          [-15.151, -8.64],
        ]
      : mapId === 2
        ? [
            [-2.224, 0.52],
            [-3.173, 8.429],
            [0.425, 4.057],
            [1.778, -5.128],
            [-1.269, -11.137],
            [7.591, -10.29],
            [12.664, -13.688],
            [19.131, -12.668],
            [19.796, -5.993],
            [19.972, -1.449],
            [15.344, 1.633],
            [19.856, 6.629],
            [17.197, 10.299],
            [11.641, 10.448],
            [6.381, 9.681],
            [8.801, 2.456],
          ]
        : [
            [0.21, 5.189],
            [-4.23, 6.394],
            [4.501, 7.368],
            [-2.133, -2.901],
            [3.128, -3.566],
            [0.317, -7.234],
            [3.292, -10.41],
            [11.753, -10.468],
            [19.465, -10.499],
            [24.411, -10.034],
            [22.953, -6.161],
            [1.319, -16.122],
            [10.441, -16.678],
            [16.781, -16.353],
            [24.353, -16.613],
            [19.971, 0.866],
            [24.081, 2.731],
            [20.551, 7.367],
            [25.22, 8.272],
            [17.692, 12.766],
            [11.969, 12.454],
            [4.61, 12.901],
            [-1.391, 12.411],
            [11.698, 5.943],
            [11.209, -4.089],
          ];
  for (let [x, z] of fixtures)
    d.lamp(
      x,
      mapId === 1 ? 2.176 : 2.623,
      z,
      mapId === 3 ? 0xd8ebff : 0xffce8b,
      mapId === 1 ? 2.287 : 2.719,
      6.329
    );
  if (mapId === 2) d.lamp(3.818, 0.609, -9.05, 0xff943d, 2.683, 3.73);
}
function hamper(d, p, { w, h, d: b, x }) {
  const laundry = x > 10 || x < 0;
  const rim = mapId === 0 ? 0xe1d8c2 : 0x748985;
  if (!laundry || x < 0) furnish(d, p, 'weave', 0, 0, 0, w, h - 0.012, b);
  else {
    // Taper the slatted shell toward the bottom. Gaps are real so the
    // contents are visible from a floor-level camera on either side.
    d.b(p, rim, 0, 0.041, 0, w - 0.075, 0.078, b - 0.075, 0.036, 'tile');
    d.b(p, 0xa58e7b, 0, 0.181, 0, w - 0.129, 0.311, b - 0.129, 0.049, 'fabric');
    for (let j = 0; j < 4; j++) {
      const wide = j % 2 === 0,
        g = group(p, 0, 0, 0, hpi * j);
      const length = wide ? w : b,
        edge = wide ? b : w;
      const slots = Math.round(length / 0.076);
      for (let i = 0; i <= slots; i++) {
        const t = i / slots - 0.5;
        const slat = d.b(
          g,
          rim,
          (length - 0.061) * t,
          h * 0.481,
          edge * 0.5 - 0.04,
          0.039,
          h - 0.054,
          0.023,
          0.01,
          'tile',
          1
        );
        slat.rotation.x = 0.081;
        slat.rotation.z = -t * 0.16;
      }
      for (const f of [0.209, 0.587, 0.823, 1]) {
        const top = f === 1;
        const rise = (f - 0.5) * 0.04;
        d.b(
          g,
          top ? cream : rim,
          0,
          h * f - 0.029,
          edge * 0.5 - 0.035 + rise,
          length - 0.044 + 2 * rise,
          top ? 0.053 : 0.026,
          top ? 0.061 : 0.031,
          top ? 0.022 : 0.01,
          'tile'
        );
      }
    }
  }
  if (!laundry) {
    furnish(d, p, 'gridiron', -0.1, h - 0.135, -0.053, 0.375, 0.214, 0.232, 0.376);
    furnish(d, p, 'notebook', 0.182, h - 0.101, 0.092, 0.311, 0.048, 0.229, -0.124);
    return;
  }
  const blue = mapId === 2 ? 0x35586b : 0xb57542;
  for (let j = 0; j < 3; j++) {
    const t = (j - 1) * 0.1;
    cushion(
      d,
      p,
      [blue, 0xdbb7ac, 0xaec0b9][j],
      -0.019 + t,
      h - 0.141 + 0.029 * j,
      -0.034 + t * 0.11,
      w * 0.481,
      0.132,
      b * 0.421,
      -0.041,
      0.536 * j - 0.147,
      0.046 * cos(j)
    );
  }
  // Bent around the rim with shallow pleats, contrasting woven stripes
  // and a stitched hem. Keep the top aligned to the landing surface.
  const base = group(p, 0, 0, 0, mapId === 2 ? 0 : PI);
  const form = (u, v, offset = 0) => {
    const fall = step(0.393, 0.843, v);
    const fold = 0.007 * cos(u * 89) + 0.012 * sin(u * 45 + v * 0.47) + 0.006 * sin(u * 27 - v * 6.11);
    const y =
      0.021 +
      0.034 * cos(u * 11) * step(0.422, 0.132, v) -
      0.408 * Math.max(0, v - 0.364) * step(0.303, 0.49, v) +
      0.058 * u * cos(14 * u) * fall;
    const z = b * 0.5 + (v < 0.265 ? 0.881 * (v - 0.265) : 0.056 * (1 - Math.exp(-16 * (v - 0.265))));
    return [
      u + w * (-0.116 + 0.027 * fall),
      h + y + (1 - fall) * fold * 0.551,
      z + offset + fold * (0.416 + fall),
    ];
  };
  const strips = [0, 0.079, 0.108, 0.128, 0.149, 0.177, 1];
  for (let i = 0; i < strips.length - 1; i++) {
    const start = strips[i],
      length = strips[i + 1] - start;
    cloth(
      d,
      base,
      w * 0.457,
      length,
      26,
      Math.max(1, Math.ceil(length * 17)),
      i % 2 ? blue : 0xedd8b6,
      (u, v) => form(u, 1 - start - length * 0.5 + v)
    );
  }
  const hem = Array.from({ length: 14 }, (_, i) => form((i / 13 - 0.5) * w * 0.457, 0.991, 0.003));
  d.tube(base, cream, hem, 0.004, 'fabric', 4, 20);
}
export function decorateObstacle(d, a, b) {
  const { w, h, d: depth, kind } = b;
  if (kind === 'basket' && (mapId === 0 || mapId === 2)) hamper(d, a, b);
  else if (kind === 'pack') {
    const colour = pick(d.r, [0x415678, 0x8d612e, 0x964637, 0x4c695e]);
    cushion(d, a, colour, 0, h * 0.5, -0.041, w, h, depth * 0.831);
    cushion(d, a, colour, 0, h * 0.27, depth * 0.331, w * 0.821, h * 0.437, depth * 0.372);
    d.b(a, slate, 0, h * 0.427, depth * 0.511, w * 0.664, 0.026, 0.014);
    d.b(a, cream, 0.095, h * 0.26, depth * 0.519, 0.126, 0.054, 0.015);
    d.tube(
      a,
      slate,
      [
        [-0.063, h - 0.008, 0],
        [0, h + 0.074, -0.016],
        [0.063, h - 0.008, 0],
      ],
      0.016,
      'fabric'
    );
    for (const side of [-1, 1])
      d.tube(
        a,
        colour,
        [
          [side * 0.194, h - 0.047, -depth * 0.27],
          [side * 0.318, h * 0.53, -depth * 0.604],
          [side * 0.291, 0.082, -depth * 0.348],
        ],
        0.029,
        'fabric'
      );
  } else if (kind === 'skate') {
    cushion(d, a, 0x452d31, 0, h * 0.731, 0, w, 0.051, depth);
    d.b(a, 0x384455, 0, h * 0.874, 0, w * 0.859, 0.013, depth * 0.823);
    for (const x of [-0.341, 0.341])
      for (const z of [-0.154, 0.154])
        d.c(a, 0xf2c363, x, 0.066, z, 0.068, 0.068, 0.076, 'tile', 12).rotation.x = hpi;
  } else if (kind === 'mat') {
    for (let j = 0; j < 3; j++) {
      const c = j === 1 ? 0xffd88a : 0x264f85;
      cushion(d, a, c, 0, h * (0.183 + j / 3), 0, w, h * 0.347, depth);
    }
  } else return false;
  return true;
}
