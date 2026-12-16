import * as T from 'three';
import { canvasTex } from './graphics.js';
import { group, plane, mesh } from './mesh.js';
import { furnish } from './furnishings.js';
import { floorMaterial } from './environment.js';
import { TAU, PI, sin, cos, pick } from './math.js';

const edge = 0x344550,
  iron = 0x799396,
  wood = 0xb68046,
  ivory = 0xe7e9df,
  red = 0xc7472e,
  white = 0xf3f5ee,
  hpi = PI * 0.5;
function chalkboard(d, p) {
  const a = group(p, -4.513, 2.012, -8.124);
  const tex = canvasTex(1216, 400, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, '#1d403c');
    gr.addColorStop(0.61, '#32534a');
    gr.addColorStop(1, '#244b45');
    c.fillStyle = gr;
    c.fillRect(0, 0, w, h);
    for (let j = 0; j < 178; j++) {
      c.fillStyle = 'rgba(210,218,225,0.012)';
      c.fillRect(d.r(-200, w), d.r(0, h), d.r(25, 255), d.r(2, 49));
    }
    c.strokeStyle = 'rgba(241,242,195,.87)';
    c.lineWidth = 3;
    c.font = 'bold 39px serif';
    c.fillStyle = '#fef2be';
    c.fillText('抛物线与运动轨迹', 55, 69);
    c.strokeRect(35, 18, 352, 74);
    c.fillStyle = '#f2eee4';
    c.font = 'italic 40px serif';
    c.fillText('y = ax² + bx + c', 53, 157);
    c.fillText('h(t) = v₀ t − ½ gt²', 52, 225);
    c.fillStyle = '#cde8ee';
    c.font = '31px serif';
    c.fillText('思考    起跳后，何时达到最高点？', 54, 301);
    c.font = 'italic 33px serif';
    c.fillText('O', 597, 351);
    c.fillText('t', 1149, 351);
    c.fillText('h', 582, 66);
    c.beginPath();
    c.moveTo(625, 358);
    c.lineTo(625, 34);
    c.lineTo(617, 49);
    c.moveTo(563, 316);
    c.lineTo(1162, 316);
    c.lineTo(1147, 308);
    c.stroke();
    c.beginPath();
    c.moveTo(625, 316);
    c.quadraticCurveTo(872, -171, 1119, 316);
    c.stroke();
    c.setLineDash([10, 8]);
    c.beginPath();
    c.moveTo(623, 72);
    c.lineTo(872, 72);
    c.lineTo(872, 316);
    c.stroke();
    c.fillStyle = '#ffbf96';
    c.font = 'italic 31px serif';
    c.fillText('P', 887, 62);
    c.beginPath();
    c.arc(872, 72, 6, 0, TAU);
    c.fill();
    for (let i = 0; i < 15000; i++) {
      c.fillStyle = i % 2 ? 'rgba(50,84,70,.55)' : 'rgba(220,232,225,.05)';
      c.fillRect(d.r(0, w), d.r(0, h), 2, 2);
    }
  });
  d.b(a, edge, 0, 0, 0, 4.267, 1.422, 0.101, 0.019, 'metal');
  plane(a, d.g.material({ tex }), 0, 0, 0.052, 4.17, 1.352);
  d.b(a, iron, 0, -0.72, 0.081, 4.302, 0.051, 0.177, 0.012, 'metal');
  d.b(a, wood, 1.15, -0.658, 0.091, 0.236, 0.081, 0.118, 0.014, 'wood');
  for (let j = 0; j < 3; j++)
    d.c(
      a,
      [ivory, red, 0xf9e38f][j],
      -0.271 + j * 0.183,
      -0.68,
      0.107,
      0.014,
      0.014,
      0.127,
      'plain',
      7
    ).rotation.z = hpi;
}
function signs(d, p) {
  const list = [
    ['三年二班', 'CLASS  3 – 2', 0, -8.098, 0],
    ['医务室', 'INFIRMARY', 22.411, -5.159, PI],
    ['美术教室', 'ART STUDIO', 0.083, 2.592, PI],
    ['电脑教室', 'COMPUTER LAB', 20.622, 4.923, PI],
    ['体育馆', 'GYMNASIUM', 9.446, -12.447, 0],
    ['东门厅', 'EAST HALL', 24.588, -8.451, PI],
    ['图书馆', 'LIBRARY', 9.819, -8.448, PI],
    ['南连廊', 'SOUTH WING', 0.063, 9.907, PI],
    ['阅览室', 'READING ROOM', 11.207, 10.258, 0],
    ['体育馆', 'GYMNASIUM', 22.331, -12.794, PI],
  ];
  const tex = canvasTex(640, 144 * list.length, (c, w) => {
    list.forEach(([cn, en], i) => {
      const y = i * 144;
      c.fillStyle = i === 1 ? '#1b875b' : i === 4 || i === 9 ? '#9a3725' : '#185269';
      c.fillRect(0, y, w, 144);
      c.fillStyle = '#fbf8eb';
      c.textAlign = 'center';
      c.font = 'bold 78px sans-serif';
      c.fillText(cn, w * 0.5, y + 86);
      c.font = '28px sans-serif';
      c.fillText(en, w * 0.5, y + 125);
    });
  });
  const mat = d.g.material({ tex, emission: 0.22 });
  list.forEach(([, , x, z, r], i) => {
    const a = group(p, x, 2.722, z, r);
    d.b(a, white, 0, 0, 0, 1.38, 0.334, 0.051, 0.011, 'metal');
    const q = plane(a, mat, 0, 0, 0.028, 1.331, 0.294);
    const uv = q.geometry.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - (i + 0.99 - 0.98 * uv.getY(k)) / list.length);
  });
}
function wallClock(d, p, x, z, ry) {
  const a = group(p, x, 2.336, z, ry);
  d.c(a, edge, 0, 0, 0, 0.328, 0.322, 0.08, 'tile', 40).rotation.x = hpi;
  d.c(a, white, 0, 0, 0.043, 0.296, 0.296, 0.013, 'plain', 40).rotation.x = hpi;
  for (let j = 0; j < 12; j++) {
    const tick = group(a);
    tick.rotation.z = (TAU * j) / 12;
    d.b(tick, edge, 0, 0.253, 0.053, j % 3 ? 0.012 : 0.023, 0.048, 0.008);
  }
  for (const [i, angle] of [-1.572, 2.81].entries()) {
    const hand = group(a);
    hand.rotation.z = angle;
    d.b(hand, i ? red : edge, 0, i ? 0.087 : 0.054, 0.066, 0.018, i ? 0.261 : 0.194, 0.009);
  }
}
function court(d, p) {
  const q = group(p, 10.386, 0, -16.533);
  plane(q, floorMaterial(d, 'oak', 0xffdea9, 0.548), 0, 0.008, 0, 34.464, 7.78, -hpi);
  const w = 29.67,
    b = 6.943;
  for (const s of [-1, 1]) {
    d.b(q, ivory, 0, 0.011, s * b * 0.5, w, 0.011, 0.072);
    d.b(q, ivory, s * w * 0.5, 0.011, 0, 0.068, 0.011, b);
    d.b(q, 0x1b6480, s * (w * 0.5 - 1.93), 0.013, 0, 3.789, 0.011, 3.157, 0, 'fabric');
    const l = group(q, s * (w * 0.5 - 3.801), 0.019, 0);
    for (const k of [-1, 1]) {
      d.b(l, white, s * 1.898, 0, 1.56 * k, 3.839, 0.011, 0.063);
      d.b(l, white, 0, 0, 0.773 * k, 0.059, 0.011, 1.564);
    }
    ring(d, l, white, 1.514, 0.064, 0, 0.003, 0);
    ring(d, l, ivory, 3.051, 0.064, s * 2.655, 0.004, 0);
  }
  d.b(q, white, 0, 0.012, 0, 0.069, 0.012, b);
  ring(d, q, red, 1.871, 0.113, 0, 0.019, 0);
  ring(d, q, white, 1.677, 0.053, 0, 0.02, 0);
  // Gym roof beams and padded sections on the edge of the court.
  for (let x = -14; x <= 15; x += 4.621) {
    d.b(q, edge, x, 2.911, 0, 0.17, 0.167, 7.819, 0, 'metal');
    d.b(q, iron, x, 2.827, 0, 0.379, 0.024, 7.819, 0, 'metal');
  }
  for (let i = 0; i < 10; i++) {
    const x = -4.088 + i * 0.88;
    d.b(q, i % 2 ? 0x2f6980 : 0x254960, x, 0.599, -3.716, 0.856, 1.165, 0.174, 0.045, 'fabric');
  }
}
function ring(d, a, c, r, size, x, y, z) {
  const q = d.obj(mesh(a, new T.RingGeometry(r - size, r, 48), d.vmat.plain, x, y, z), c);
  q.rotation.x = -hpi;
}
function notice(d, p, x, z, ry) {
  const a = group(p, x, 1.771, z, ry);
  d.b(a, iron, 0, 0, 0, 3.71, 1.53, 0.092, 0.025, 'metal');
  d.b(a, 0xb88650, 0, 0, 0.05, 3.63, 1.453, 0.02, 0, 'wood');
  for (let j = 0; j < 7; j++) {
    const k = group(a, (j - 3) * 0.474, 0.076 * sin(j * 8), 0.067);
    k.rotation.z = d.r(-0.132, 0.146);
    d.b(k, j % 3 ? ivory : 0xffeaad, 0, 0, 0, 0.428, 0.874, 0.012);
    for (let i = 0; i < 8; i++)
      d.b(k, i ? edge : red, 0, 0.336 - 0.061 * i, 0.011, d.r(0.172, 0.357), i ? 0.008 : 0.042, 0.004);
    d.b(k, pick(d.r, d.bookColors), 0, -0.268, 0.011, 0.336, 0.202, 0.004);
    d.o(k, red, 0, 0.389, 0.024, 0.015, 0.015, 0.012, 'plain', 6);
  }
}
export function schoolDetail(d, p) {
  chalkboard(d, p);
  signs(d, p);
  wallClock(d, p, -2.852, 2.627, PI);
  wallClock(d, p, 26.071, -4.787, 0);
  court(d, p);
  notice(d, p, 3.241, -12.457, 0);
  notice(d, p, -3.895, 9.926, PI);
  notice(d, p, 15.564, -12.457, 0);
  for (let k = 0; k < 4; k++) {
    d.frame(p, -5.608 + k * 1.101, 1.748, 2.969, 0, 0.883, 1.183, [14, 13, 5, 15][k]);
    d.frame(p, 2.834 + k * 1.053, 1.82, 2.628, PI, 0.888, 1.142, [7, 4, 6, 12][k]);
  }
  for (const [z, xs] of [
    [-0.21, [-3.56, 3.111, 12.123, 20.527, 24.676]],
    [-5.431, [-3.56, 3.111, 12.051]],
    [-10.537, [-4.956, 1.429, 8.992, 14.981, 20.227, 25.25]],
    [-16.288, [-2.164, 2.531, 7.21, 11.931, 16.374, 21.051, 25.663]],
    [6.548, [-3.663, 3.564, 11.42, 20.763, 25.047]],
    [12.825, [-3.311, 2.516, 9.064, 15.523, 21.412, 26.063]],
  ]) {
    for (const x of xs) {
      const a = group(p, x, z < -13 ? 2.733 : 2.851, z);
      d.b(a, iron, 0, 0.041, 0, 2.184, 0.093, 0.39, 0, 'metal');
      for (const s of [-1, 1]) {
        d.b(a, white, 0, 0, s * 0.082, 2.041, 0.042, 0.086, 0, 'glow');
        d.c(a, iron, s * 0.943, 0.128, 0, 0.016, 0.016, 0.265, 'metal', 6);
      }
    }
  }
  for (const s of [-1, 1]) {
    const q = group(p, 23.969, 1.834, -4.777);
    d.b(q, white, 0, 0, 0, 1.06, 1.063, 0.041, 0.016);
    d.b(q, 0x269362, 0, 0, 0.027, s === 1 ? 0.719 : 0.238, s === 1 ? 0.238 : 0.72, 0.021);
  }
}

function drinkMachine(d, a, w, b, h, tint) {
  d.b(a, tint, 0, h * 0.5, -0.044, w, h, b * 0.91, 0.043, 'tile');
  d.b(a, edge, 0, h * 0.651, b * 0.435, w * 0.924, h * 0.618, 0.092, 0.024);
  d.b(a, 0x95badd, 0, h * 0.667, b * 0.485, w * 0.792, h * 0.538, 0.036, 0, 'paper');
  for (let k = 0; k < 3; k++) {
    const y = h * (0.419 + k * 0.175);
    d.b(a, 0xd9f2ff, 0, y, b * 0.512, w * 0.839, 0.029, 0.108, 0, 'glow');
    for (let j = 0; j < 7; j++) {
      const q = group(a, (j - 3) * w * 0.111, y + 0.144, b * 0.499);
      d.c(
        q,
        [red, ivory, 0x327ebc, 0xe1a84a, 0xffc19f][(3 * j + k * 2) % 5],
        0,
        0,
        0,
        0.057,
        0.057,
        0.21,
        'tile',
        9
      );
      d.c(q, white, 0, 0, 0, 0.058, 0.058, 0.042, 'tile', 9);
    }
  }
  d.b(a, edge, 0, 0.285, b * 0.451, w * 0.621, 0.272, 0.118, 0.016);
  d.b(a, iron, 0, 0.35, b * 0.516, w * 0.583, 0.102, 0.016);
  d.b(a, 0xffd683, 0.379, 0.561, b * 0.448, 0.291, 0.141, 0.043, 0, 'glow');
  d.g.glow(a, 0x9ad9ff, 0, h * 0.653, b * 0.627, 1.841, 0.189);
}
function trophies(d, a, w, b, h) {
  d.b(a, wood, 0, h * 0.5, -b * 0.41, w, h, 0.095, 0, 'wood');
  for (let i = 0; i < 3; i++) {
    const cw = w / 3;
    d.b(a, wood, (i - 1.5) * cw, h * 0.5, 0, 0.072, h, b, 0, 'wood');
    if (i === 2) d.b(a, wood, w * 0.5, h * 0.5, 0, 0.072, h, b, 0, 'wood');
    for (let j = 0; j < 3; j++) {
      const y = (j * h) / 3 + 0.034,
        x = (i - 1) * cw;
      d.b(a, wood, x, y, 0, cw, 0.065, b, 0, 'wood');
      for (const s of [-1, 1]) {
        const t = group(a, x + cw * s * 0.25, y + 0.034, 0);
        const r = d.r(0.13, 0.175),
          c = [0xeab059, 0xd6dad9, 0xc3754d][i];
        d.b(t, edge, 0, 0.06, 0, 0.316, 0.12, 0.251, 0.012);
        d.b(t, 0xe9cd80, 0, 0.06, 0.126, 0.211, 0.071, 0.01, 0, 'metal');
        d.lathe(
          t,
          c,
          0,
          0.118,
          0,
          [
            [0.092, 0],
            [0.054, 0.039],
            [0.031, 0.1],
            [0.083, 0.129],
            [r, 0.261],
            [r, 0.304],
            [r - 0.008, 0.306],
            [0.067, 0.143],
          ],
          'metal',
          14
        );
        for (const u of [-1, 1])
          d.tube(
            t,
            c,
            [
              [u * r, 0.395, 0],
              [u * (r + 0.078), 0.371, 0],
              [u * 0.074, 0.236, 0],
            ],
            0.012,
            'metal',
            5,
            7
          );
      }
    }
  }
  d.b(a, wood, 0, h - 0.047, 0, w, 0.094, b, 0, 'wood');
}
export function schoolFurniture(d, a, { model: kind, width: w, depth: b, h, tint }) {
  switch (kind) {
    case 'schoolDesk':
      d.b(a, tint, 0, h - 0.029, 0, w, 0.059, b, 0.013, 'wood');
      d.b(a, iron, 0, h - 0.106, -0.214, w * 0.878, 0.151, 0.042);
      d.b(a, iron, 0, h - 0.181, -0.021, w * 0.883, 0.02, b * 0.711);
      for (const s of [-1, 1]) {
        const x = s * w * 0.416;
        d.b(a, edge, x, 0.041, 0, 0.057, 0.052, b * 0.89);
        d.b(a, iron, x, h * 0.506, -0.061, 0.052, h * 0.907, 0.104);
        d.b(a, iron, x, h - 0.11, 0, 0.035, 0.153, b * 0.741);
      }
      {
        const use = d.r();
        if (use < 0.273) break;
        const q = group(a, d.r(-0.16, 0.114), h + 0.001, 0.021, d.r(-0.165, 0.165));
        if (use < 0.52) {
          furnish(d, q, 'notes', -0.012, 0, 0, 0.516, 0.025, 0.296, 0, 0xfceecb);
          d.rod(q, pick(d.r, d.bookColors), [0.243, 0.03, 0.074], [0.166, 0.029, -0.108], 0.008);
          d.rod(q, 0xc8924a, [0.166, 0.029, -0.108], [0.159, 0.029, -0.128], 0.008, 0.001);
        } else {
          const offset = use > 0.766 ? d.books(q, -0.197, 0, 0, 2, 0.232).userData.height : 0;
          furnish(
            d,
            q,
            'notebook',
            -0.189,
            offset,
            0,
            0.237,
            0.031,
            0.274,
            -0.157,
            pick(d.r, [0xa6bbce, 0xe6d692, 0xe9e3dc, 0xd29b97])
          );
          if (use > 0.741) {
            d.b(q, ivory, 0.193, 0.006, 0.012, 0.227, 0.01, 0.292);
            for (let j = 0; j < 7; j++) d.b(q, 0x676d6b, 0.199, 0.012, j * 0.026 - 0.096, 0.17, 0.001, 0.002);
          }
        }
      }
      break;
    case 'lockers': {
      const n = Math.ceil(w / 0.541),
        cw = w / n;
      d.b(a, edge, 0, h * 0.5, -0.014, w, h, b - 0.039);
      for (let i = 0; i < n; i++)
        for (let j = 0; j < 2; j++) {
          const q = group(a, (i - (n - 1) * 0.5) * cw, h * (j ? 0.746 : 0.266), b * 0.5);
          d.b(q, pick(d.r, [0x6e8e98, 0x507579, 0x93aca7, 0x82a4a9]), 0, 0, 0, cw - 0.012, h * 0.472, 0.049);
          for (let k = 0; k < 3; k++) d.b(q, edge, 0, h * 0.169 - 0.034 * k, 0.026, cw * 0.474, 0.016, 0.004);
          d.b(q, ivory, 0.032, 0.086, 0.026, cw * 0.243, 0.052, 0.006);
          d.b(q, edge, -cw * 0.361, 0.023, 0.033, 0.053, 0.134, 0.019);
          d.b(q, iron, -cw * 0.361, 0.022, 0.048, 0.027, 0.104, 0.025);
        }
      break;
    }
    case 'artTable':
      d.table(a, 0, 0, w, h, b, wood);
      for (const s of [-1, 1]) {
        const q = group(a, s * w * 0.294, h, 0.139, d.r(-0.148, 0.167));
        d.b(q, ivory, 0, 0.006, 0, 0.733, 0.008, 0.966);
        d.print(q, (a.position.x < 0 ? 0 : 2) + (s > 0 ? 1 : 0), 0, 0.011, 0, 0.665, 0.898, -hpi);
        d.c(q, iron, 0.473, 0.113, -0.469, 0.105, 0.084, 0.226, 'metal');
        for (let i = 0; i < 6; i++) {
          const a = (i * TAU) / 6;
          d.rod(
            q,
            wood,
            [0.475, 0.042, -0.469],
            [0.475 + 0.172 * cos(a), 0.474, -0.469 + 0.165 * sin(a)],
            0.011
          );
          d.rod(
            q,
            pick(d.r, d.bookColors),
            [0.475 + 0.165 * cos(a), 0.461, -0.469 + 0.158 * sin(a)],
            [0.475 + 0.192 * cos(a), 0.51, -0.469 + 0.184 * sin(a)],
            0.018,
            0.008
          );
        }
      }
      break;
    case 'easel': {
      for (const s of [-1, 1])
        d.rod(a, wood, [s * w * 0.466, 0, b * 0.467], [s * 0.076, h - 0.03, -0.042], 0.033, 0.039, 'wood');
      d.rod(a, wood, [0, 0, -b * 0.467], [0, h, -0.038], 0.039, 0.029, 'wood');
      d.b(a, wood, 0, 0.615, 0.212, w, 0.081, 0.273, 0.018, 'wood');
      const q = group(a, 0, 1.16, 0.181);
      q.rotation.x = -0.19;
      d.b(q, white, 0, 0, 0, w, 0.985, 0.062, 0.013);
      d.print(q, a.position.x < 0 ? 8 : 11, 0, 0, 0.033, w * 0.961, 0.952);
      break;
    }
    case 'hoop':
      d.b(a, 0x2c647b, 0, 0.287, 0, w * 0.557, 0.574, b, 0.024, 'tile');
      d.b(a, iron, 0, 1.391, -0.227, 0.19, 2.351, 0.244, 0.016, 'metal');
      d.b(a, ivory, 0, h - 0.451, 0.168, w * 0.855, 0.907, 0.063, 0.018, 'tile');
      for (const s of [-1, 1]) {
        d.b(a, red, s * 0.427, h - 0.501, 0.206, 0.043, 0.594, 0.017);
        d.b(a, red, 0, h - 0.501 + s * 0.282, 0.206, 0.861, 0.042, 0.017);
      }
      d.obj(
        mesh(a, new T.TorusGeometry(0.279, 0.019, 7, 27), d.vmat.tile, 0, h - 0.79, 0.501),
        red
      ).rotation.x = hpi;
      for (let j = 0; j < 13; j++) {
        const an = (TAU * j) / 13;
        for (const s of [-1, 1])
          d.rod(
            a,
            ivory,
            [cos(an) * 0.278, h - 0.797, 0.501 + sin(an) * 0.278],
            [0.175 * cos(an + s), h - 1.211, 0.501 + 0.175 * sin(an + s)],
            0.006,
            0.005,
            'fabric',
            5
          );
      }
      break;
    case 'bleacher':
      for (let j = 0; j < 3; j++) {
        const y = (h * (3 - j)) / 3,
          z = (b * (j - 1)) / 3;
        d.b(a, edge, 0, y * 0.489, z, w, y * 0.969, b / 3);
        d.b(a, wood, 0, y - 0.036, z, w, 0.068, b * 0.352, 0.011, 'wood');
        for (let i = 0; i < Math.floor(w / 0.563); i++)
          d.b(
            a,
            i === 4 ? ivory : j % 2 ? 0xab3b2a : 0x387497,
            i * 0.567 - w * 0.5 + 0.321,
            y + 0.018,
            z,
            0.472,
            0.055,
            (b * 0.816) / 3,
            0.024,
            'tile'
          );
      }
      break;
    case 'rack':
      for (const s of [-1, 1])
        for (const v of [-1, 1]) {
          d.b(a, iron, w * 0.464 * s, h * 0.5, b * 0.347 * v, 0.052, h, 0.052);
          for (let i = 0; i < 3; i++) {
            const y = 0.133 + i * 0.414;
            if (s === 1) d.b(a, iron, 0, y, v * b * 0.158, w, 0.032, 0.029);
            if (v === 1) d.b(a, iron, s * w * 0.464, y, 0, 0.029, 0.034, b * 0.737);
          }
        }
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 5; j++) {
          const q = group(a, (j - 2) * 0.414, 0.263 + i * 0.414, 0, 0.37 * j + 0.532 * i);
          d.o(q, i ? 0xc76832 : ivory, 0, 0, 0, 0.184, 0.184, 0.184, 'fabric', 12);
          d.c(q, edge, 0, 0, 0, 0.185, 0.185, 0.012, 'plain', 12).rotation.z = hpi;
          d.c(q, edge, 0, 0, 0, 0.185, 0.185, 0.012, 'plain', 12);
        }
      break;
    case 'vending':
      drinkMachine(d, a, w, b, h, tint || red);
      break;
    case 'trophy':
      trophies(d, a, w, b, h);
      break;
    case 'lab':
      d.table(a, 0, 0, w, h, b, ivory);
      for (const s of [-1, 1]) {
        const q = group(a, s * w * 0.25, h, -0.193);
        d.b(q, edge, 0, 0.024, 0, 0.437, 0.048, 0.26);
        d.b(q, edge, 0, 0.178, -0.047, 0.081, 0.307, 0.051);
        d.b(q, 0x171e2b, 0, 0.444, 0, 0.943, 0.545, 0.071, 0.017, 'tile');
        d.b(q, 0x284668, 0, 0.444, 0.037, 0.884, 0.487, 0.011, 0, 'paper');
        d.b(q, edge, 0, 0.016, 0.451, 0.613, 0.037, 0.199, 0.012);
        d.o(q, ivory, 0.429, 0.029, 0.462, 0.055, 0.037, 0.086, 'tile', 9);
      }
      break;
    default:
      return false;
  }
  return true;
}
