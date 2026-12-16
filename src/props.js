import * as T from 'three';
import { group, batch, mesh, box } from './mesh.js';
import { TAU, PI, sin, cos, rng } from './math.js';
import { canvasTex } from './graphics.js';
import { furnish } from './furnishings.js';
import { mapId } from './level.js';

const lacquer = [0xad4837, 0x49717b, 0xd99745, 0x354762, 0x49906b, 0x844d66];

function label(variant) {
  const ink = ['#b04023', '#1c485d', '#50806e'][variant];
  const food = ['SALMON', 'TUNA', 'CHICKEN'][variant];
  return canvasTex(768, 176, (c, w, h) => {
    c.fillStyle = ink;
    c.fillRect(0, 0, w, h);
    const beige = '#efe4bc';
    c.fillStyle = beige;
    for (const y of [6, 12, h - 15, h - 9]) c.fillRect(0, y, w, 2);
    c.fillRect(19, 31, 119, 114);
    c.fillRect(581, 31, 142, 114);
    c.fillRect(256, 26, 252, 123);
    c.fillStyle = ink;
    c.fillRect(259, 29, 246, 117);
    c.fillStyle = beige;
    c.beginPath();
    c.ellipse(382, 88, 98, 63, 0, 0, TAU);
    c.fill();
    c.fillStyle = ink;
    c.textAlign = 'center';
    c.font = 'bold 22px Georgia,serif';
    c.fillText('MOON', 382, 55);
    c.font = '900 26px Georgia,serif';
    c.fillText(food, 382, 85);
    c.font = 'bold 13px system-ui';
    c.fillText('CAT   FOOD', 382, 106);
    c.fillText('150 g', 382, 128);
    c.font = 'bold 11px system-ui';
    c.fillText('INGREDIENTS', 78, 48);
    c.fillText('NUTRITION', 650, 48);
    const r = rng(6784);
    for (const left of [27, 589]) for (let y = 55; y < 139; y += 7) c.fillRect(left, y, r(69, 104), 2.61);
    c.fillStyle = beige;
    for (let i = 151; i < 219; i += 3) c.fillRect(i, 65, Math.max(0.36, r(0.4, 3)), 58);
    c.save();
    c.translate(539, 92);
    c.rotate(0.11);
    c.beginPath();
    c.ellipse(0, 0, 19, 13, 0, 0, TAU);
    c.fill();
    c.beginPath();
    c.moveTo(-12, 0);
    c.lineTo(-30, -12);
    c.lineTo(-30, 13);
    c.fill();
    c.restore();
    c.fillStyle = 'rgba(38,28,15,.12)';
    for (let j = 0; j < 6400; j++) c.fillRect(r(0, w), r(0, h), 1.4, 1);
  });
}
function tin(d, a, variant) {
  d.tins ??= [];
  const m = (d.tins[variant] ??= d.g.material({ tex: label(variant), gloss: 0.259 }));
  mesh(a, new T.CylinderGeometry(0.087, 0.087, 0.117, 24, 1, true), m, 0, 0.064, 0).rotation.y = PI;
  const nickel = 0xb4b0a3;
  d.c(a, nickel, 0, 0.063, 0, 0.085, 0.085, 0.126, 'metal', 28);
  for (const y of [0.006, 0.122]) {
    d.c(a, 0xe3d3ae, 0, y, 0, 0.089, 0.089, 0.008, 'metal', 28);
    d.c(a, 0x888983, 0, y + 0.003, 0, 0.081, 0.081, 0.004, 'metal', 28);
  }
  for (const r of [0.074, 0.069, 0.05])
    d.c(
      a,
      r === 0.069 ? 0x8f897b : 0xc1bcad,
      0,
      0.127 + (r < 0.052 ? 0.001 : 0),
      0,
      r,
      r,
      0.001,
      'metal',
      24
    );
  d.o(a, 0x6d6658, 0, 0.13, -0.026, 0.016, 0.001, 0.023, 'metal', 12);
  d.tube(
    a,
    0xd7cbb5,
    [
      [0.003, 0.132, 0.013],
      [-0.016, 0.135, -0.017],
      [-0.012, 0.135, -0.041],
      [0.009, 0.135, -0.047],
      [0.018, 0.135, -0.023],
      [0.003, 0.132, 0.013],
    ],
    0.004,
    'metal',
    5,
    12
  );
  d.c(a, 0xb8b3a9, 0, 0.134, 0.011, 0.007, 0.008, 0.006, 'metal', 12);
}
export function pencil(d, parent, index) {
  const a = group(parent);
  d.c(a, lacquer[index % 6], 0, 0, 0, 0.008, 0.008, 0.211, 'plain', 6);
  d.c(a, 0xe7c293, 0, 0.115, 0, 0.002, 0.008, 0.019, 'wood', 6);
  d.c(a, 0x333239, 0, 0.126, 0, 0.0001, 0.002, 0.006, 'plain', 6);
  d.c(a, 0xdbc78f, 0, -0.092, 0, 0.0084, 0.0084, 0.02, 'metal', 8);
  d.c(a, 0xb85b4c, 0, -0.107, 0, 0.0078, 0.0078, 0.011, 'plain', 8);
  return a;
}
export function stationery(d, parent) {
  const p = group(parent);
  for (let i = 0; i < 7; i++) {
    const o = pencil(d, p, i);
    const f = (i * TAU) / 7,
      tilt = 0.179 + 0.119 * sin(4.625 * i);
    o.position.set(cos(f) * 0.031, 0.139 + 0.017 * cos(4.2 * i), sin(f) * 0.031);
    o.rotation.set(tilt * sin(f), 0, -tilt * cos(f));
  }
  return batch(p);
}
function flowers(d, a, k) {
  const r = rng(824 + k * 26);
  const hues = [
    [0xffb38a, 0xe27a57],
    [0xe1dcd0, 0xf9f6e9],
    [0xbf6177, 0xeac4b5],
  ][k];
  for (let i = 0; i < 5; i++) {
    const angle = 2.412 * i;
    const x = 0.104 * cos(angle),
      z = 0.104 * sin(angle),
      y = 0.58 + r(-0.061, 0.107);
    d.tube(
      a,
      0x546d37,
      [
        [0, 0.372, 0],
        [x * 0.21, 0.449, z * 0.22],
        [x * 0.78, 0.5, z * 0.781],
        [x, y, z],
      ],
      0.0037,
      'plain',
      4,
      5
    );
    const bloom = group(a, x, y, z, angle);
    bloom.rotation.x = r(-0.68, 0.67);
    for (let j = 0; j < 6; j++) {
      const leaf = group(bloom, 0, 0, 0, (j * TAU) / 6);
      d.o(leaf, hues[(i + j) % 2], 0.024, -0.002, 0, 0.031, 0.009, 0.018, 'fabric', 6).rotation.z =
        0.5 + r(-0.13, 0.13);
    }
    d.o(bloom, 0xbd8431, 0, 0.006, 0, 0.018, 0.012, 0.018, 'fabric', 7);
    for (const s of [-1, 1]) {
      const leaf = group(a, x * 0.689, 0.516 + 0.023 * s, z * 0.665, angle + 0.831 * s);
      d.o(leaf, s > 0 ? 0x516631 : 0x637a41, 0.022, 0.019, 0, 0.052, 0.005, 0.015, 'plain', 6).rotation.z =
        0.412;
    }
  }
}
function carton() {
  // Three packages share one atlas. Each row holds front, end and lid panels.
  return canvasTex(966, 669, (c, w) => {
    const r = rng(4464);
    for (let k = 0; k < 3; k++) {
      const paper = ['#b85a42', '#3f716b', '#37486e'][k];
      const ink = ['#fff0d0', '#fef6dc', '#f6e8d0'][k],
        accent = ['#dc906a', '#96bea8', '#909dc6'][k];
      c.save();
      c.translate(0, k * 223);
      c.fillStyle = paper;
      c.fillRect(0, 0, w, 223);
      c.strokeStyle = accent;
      c.fillStyle = accent;
      c.lineWidth = 2;
      for (let i = 0; i < 68; i++) {
        const x = r(0, w),
          y = r(9, 212),
          a = r(-0.6, 0.6);
        c.beginPath();
        if (k === 2) {
          for (let rad = 6; rad < 31; rad += 8) {
            c.moveTo(x + rad, y);
            c.arc(x, y, rad, 0, PI);
          }
          c.stroke();
        } else {
          for (let j = 0; j < (k === 1 ? 2 : 5); j++) {
            const z = a + (j * TAU) / 5,
              xx = x + cos(z) * 13,
              yy = y + sin(z) * 13;
            c.moveTo(xx, yy);
            c.ellipse(xx, yy, 11, 4.5, z, 0, TAU);
          }
          c.fill();
        }
      }
      c.fillStyle = paper;
      c.fillRect(46, 46, 271, 131);
      c.strokeStyle = ink;
      c.strokeRect(54, 53, 255, 117);
      c.fillStyle = ink;
      c.textAlign = 'center';
      c.font = 'italic bold 45px Georgia,serif';
      c.fillText(['Pomelo', 'Botanica', 'Nocturne'][k], 181, 110);
      c.font = 'bold 14px system-ui,sans-serif';
      c.fillText('1 8 0    •    S O F T    T I S S U E S', 181, 139);
      c.fillRect(400, 39, 144, 146);
      c.fillStyle = paper;
      c.font = 'bold 16px Georgia,serif';
      c.fillText('2 PLY     180', 472, 63);
      for (let y = 78; y < 113; y += 6) c.fillRect(411, y, r(82, 121), 2);
      for (let x = 413; x < 531; x += r(3, 5)) c.fillRect(x, 126, r(1, 3), 41);
      c.fillStyle = ink;
      c.beginPath();
      c.ellipse(772, 111, 138, 53, 0, 0, TAU);
      c.fill();
      c.fillStyle = '#564238';
      c.beginPath();
      c.ellipse(772, 111, 121, 38, 0, 0, TAU);
      c.fill();
      c.fillStyle = 'rgba(44,22,19,.111)';
      for (let i = 0; i < 3700; i++) c.fillRect(r(0, w), r(0, 223), 1.5, 1.5);
      c.restore();
    }
  });
}
function tissue(d, a, k) {
  const mat = (d.carton ??= d.g.material({ tex: carton(), gloss: 0.168 }));
  const geo = box(a, mat, 0, 0.063, 0, 0.314, 0.126, 0.182, 0.005, 1).geometry;
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const [left, span] = [
      [371, 201],
      [371, 201],
      [593, 358],
      [371, 201],
      [8, 347],
      [8, 347],
    ][Math.floor(i / (uv.count / 6))];
    uv.setXY(i, (left + span * uv.getX(i)) / 966, 1 - (k * 223 + 19 + (1 - uv.getY(i)) * 185) / 669);
  }
  // Double folded tissue. Both plies converge through the aperture.
  for (let side of [-1, 1]) {
    const flap = new T.PlaneGeometry(0.149, 0.107, 14, 7);
    const pts = flap.attributes.position;
    for (let i = 0; i < pts.count; i++) {
      const x = pts.getX(i),
        y = pts.getY(i) + 0.0535;
      const pleat = 0.113 * sin(149 * x + 0.25 * k) + 0.093 * cos(267 * x + 0.16 * y);
      pts.setXYZ(
        i,
        x + y * (0.12 * k - 0.166 + side * 0.062),
        y * (0.859 + 0.215 * sin(34 * x + k) + pleat * 0.153),
        0.002 * side + y * (pleat + 0.18 * sin(49 * x) + side * (y * 2.39 + 0.032))
      );
    }
    flap.computeVertexNormals();
    d.obj(mesh(a, flap, d.vmat.paper, 0, 0.121, 0), side < 0 ? 0xfffaf2 : 0xfffdf7);
  }
}
function mug(d, a, k) {
  const colour = [0xf7ebd9, 0x6d9e97, 0xca7647][k];
  d.lathe(
    a,
    colour,
    0,
    0,
    0,
    [
      [0.002, 0.002],
      [0.059, 0.002],
      [0.066, 0.008],
      [0.072, 0.031],
      [0.081, 0.156],
      [0.078, 0.16],
      [0.074, 0.16],
      [0.071, 0.157],
      [0.06, 0.039],
      [0.001, 0.03],
    ],
    'tile'
  );
  d.c(a, 0x5d341f, 0, 0.131, 0, 0.073, 0.062, 0.009);
  d.tube(
    a,
    colour,
    [
      [0.074, 0.131, 0],
      [0.107, 0.137, 0],
      [0.125, 0.1, 0],
      [0.112, 0.058, 0],
      [0.072, 0.034, 0],
    ],
    0.012,
    'tile',
    7
  );
  d.c(a, 0xdab482, 0, 0.151, 0, 0.0828, 0.0828, 0.004, 'metal', 22);
  if (!k)
    for (let j = 0; j < 3; j++)
      d.c(a, 0x568286, 0, 0.06 + j * 0.009, 0, 0.0764 + 0.0007 * j, 0.0764 + 0.0007 * j, 0.004, 'tile', 22);
}

export function propModel(d, kind, k) {
  const a = group();
  const model = (name, w, h, b, y = 0, ry = 0, tint) => furnish(d, a, name, 0, y, 0, w, h, b, ry, tint);
  switch (kind) {
    case 'tin':
      tin(d, a, k);
      break;
    case 'tissue':
      tissue(d, a, k);
      break;
    case 'vase':
      model('glaze', 0.252, 0.434, 0.252, 0, 0, [0x8fb4a4, 0xb69169, 0xa5a9b6][k]);
      flowers(d, a, k);
      break;
    case 'slender':
      model('slender', 0.145, 0.46, 0.145);
      break;
    case 'mug':
      mug(d, a, k);
      break;
    case 'plates':
      for (let j = 0; j < 4; j++) model('soup', 0.32, 0.041, 0.32, 0.022 * j, 0.17 * j);
      break;
    case 'ball':
      model('soccer', 0.218, 0.218, 0.218);
      break;
    case 'football':
      model('gridiron', 0.282, 0.17, 0.17);
      break;
    case 'teapot':
      model('teapot', 0.239, 0.229, 0.386);
      break;
    case 'apple':
      model('apple', 0.138, 0.126, 0.14);
      break;
    case 'cup':
      model('cup', 0.152, 0.096, 0.181);
      break;
    case 'pencils':
      d.lathe(
        a,
        mapId === 3 ? 0x4f776f : 0xc17b3b,
        0,
        0,
        0,
        [
          [0.002, 0],
          [0.066, 0],
          [0.068, 0.163],
          [0.064, 0.167],
          [0.061, 0.022],
          [0.002, 0.012],
        ],
        'tile',
        13
      );
      for (const y of [0.012, 0.141]) d.c(a, 0xe2c35e, 0, y, 0, 0.0695, 0.0695, 0.007, 'metal', 13);
      break;
    case 'basket':
      model('weave', 0.386, 0.19, 0.36);
      break;
    case 'radio':
      model('cassette', 0.43, 0.274, 0.12);
      break;
  }
  return batch(a);
}
