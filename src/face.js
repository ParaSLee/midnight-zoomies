import * as T from 'three';
import { canvasTex } from './graphics.js';
import { group, oval, tube, loft, mesh, batch } from './mesh.js';
import { coats, furMesh } from './fur.js';
import { rng, TAU } from './math.js';

function eyeTexture(id) {
  const r = rng(71 + id);
  return canvasTex(256, 256, (c, w, h) => {
    const col = coats[id].eyes;
    const grad = c.createRadialGradient(128, 121, 49, 128, 128, 132);
    grad.addColorStop(0, '#765322');
    grad.addColorStop(0.23, col);
    grad.addColorStop(0.7, col);
    grad.addColorStop(0.84, '#50442c');
    grad.addColorStop(1, '#13131c');
    c.fillStyle = grad;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 296; i++) {
      const a = r(0, TAU);
      c.beginPath();
      c.moveTo(128 + Math.cos(a) * r(52, 86), 128 + Math.sin(a) * r(54, 81));
      c.lineTo(128 + Math.cos(a) * 116, 128 + Math.sin(a) * 116);
      c.strokeStyle = i % 2 ? 'rgba(33,25,16,.28)' : 'rgba(255,246,155,.26)';
      c.lineWidth = r(0.5, 2);
      c.stroke();
    }
    c.fillStyle = '#0c0d17';
    c.beginPath();
    c.ellipse(128, 116, 66, 90, 0, 0, TAU);
    c.fill();
    const g = c.createLinearGradient(0, 10, 0, 224);
    g.addColorStop(0, 'rgba(1,2,9,.96)');
    g.addColorStop(0.52, 'rgba(0,0,6,.12)');
    g.addColorStop(1, 'rgba(68,39,12,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(123,171,221,.22)';
    c.beginPath();
    c.ellipse(121, 77, 83, 40, -0.18, 0, TAU);
    c.fill();
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.ellipse(88, 74, 22, 25, 0.25, 0, TAU);
    c.fill();
    c.beginPath();
    c.arc(126, 56, 9, 0, TAU);
    c.fill();
    c.fillStyle = '#fff4cf';
    c.beginPath();
    c.arc(174, 166, 7, 0, TAU);
    c.fill();
  });
}
function earMesh(s) {
  const ear = loft(20, 19, 6);
  ear.update(
    [
      [0.061, 0.022, 0.017, 0.013],
      [0.074, 0.045, 0.052, 0.031],
      [0.077, 0.075, 0.047, 0.024],
      [0.092, 0.108, 0.033, 0.019],
      [0.107, 0.148, 0.015, 0.011],
      [0.111, 0.158, 0.006, 0.004],
      [0.112, 0.161, 0.0001, 0.0001],
    ],
    (p, i, [x, y, rx, rz], c, sn, t) => {
      p[i] = s * x + c * rx;
      p[i + 1] = y + c * s * rx * 0.18;
      p[i + 2] = -sn * rz - 0.012 + t * 0.025 + c * s * rx * 0.55;
    },
    true
  );
  return ear.geo;
}
function earInside(s) {
  const ear = loft(20, 19);
  ear.update(
    [
      [0.067, 0.063, 0.003, 0.001],
      [0.081, 0.085, 0.026, 0.007],
      [0.097, 0.118, 0.016, 0.007],
      [0.11, 0.15, 0.0002, 0.001],
    ],
    (p, i, [x, y, rx, rz], c, sn, t) => {
      p[i] = s * x + c * rx;
      p[i + 1] = y + c * s * rx * 0.18;
      p[i + 2] = -sn * rz - 0.032 + t * 0.029 + c * s * rx * 0.53;
    }
  );
  return ear.geo;
}
const headCurve = [
  [-0.098, 0.002, 0.002, -0.041],
  [-0.09, 0.044, 0.05, -0.042],
  [-0.07, 0.092, 0.084, -0.022],
  [-0.04, 0.124, 0.102, -0.009],
  [-0.016, 0.132, 0.113, -0.003],
  [0.014, 0.126, 0.111, 0.002],
  [0.048, 0.111, 0.097, 0.008],
  [0.077, 0.085, 0.074, 0.01],
  [0.096, 0.05, 0.045, 0.01],
  [0.104, 0.001, 0.002, 0.012],
];
export function buildHead(cat) {
  const { g, fur, id } = cat;
  const head = group(cat.root);
  const features = group(head),
    eyes = [],
    ears = [],
    lids = [];
  const mat = (color, gloss = 0.03, emission = 0) => g.material({ color, gloss, emission, type: 'ACTOR' });
  const ink = mat(0x211a22),
    whiskers = mat(0xfff0d8, 0.18, 0.1);
  const pink = mat(0xffafab),
    nose = mat(0xfb8585, 0.32),
    freckle = mat(0x79645b);
  const eyeMat = g.material({ tex: eyeTexture(id), emission: 0.22, gloss: 0.19, type: 'ACTOR' });
  const shape = loft(52, 34, 1);
  shape.update(
    headCurve,
    (p, i, [y, w, d, z], c, s) => {
      const side = Math.abs(c);
      p[i] = w * c;
      p[i + 1] = y;
      p[i + 2] = z - s * d * (1 + 0.09 * side);
    },
    true
  );
  furMesh(head, shape.geo, fur);
  for (const s of [-1, 1]) {
    const ear = group(head);
    ears.push(ear);
    furMesh(ear, earMesh(s), fur);
    mesh(ear, earInside(s), pink);
    const eye = group(head, s * 0.057, 0.005, -0.1);
    eye.rotation.set(-0.105, -s * 0.385, s * 0.12, 'YXZ');
    eyes.push(eye);
    oval(eye, ink, 0, 0.001, 0, 0.0341, 0.033, 0.0125, 24);
    const eyeball = oval(eye, eyeMat, 0, -0.0016, -0.0034, 0.0325, 0.0305, 0.0126, 34);
    const attr = eyeball.geometry.attributes;
    for (let i = 0; i < attr.position.count; i++)
      attr.uv.setXY(i, 0.5 + attr.position.getX(i) * 0.5 + s * 0.061, 0.5 + attr.position.getY(i) * 0.49);
    const lid = tube(
      head,
      ink,
      [
        [s * 0.028, -0.003, -0.119],
        [s * 0.059, -0.008, -0.121],
        [s * 0.089, 0.003, -0.091],
      ],
      0.0028,
      6
    );
    lid.visible = false;
    lids.push(lid);
    const cheek = new T.SphereGeometry(1, 24, 16);
    cheek.scale(0.037, 0.026, 0.026);
    cheek.translate(0.025 * s, -0.0415, -0.111);
    furMesh(head, cheek, fur, 7);
    for (let j = 0; j < 3; j++) {
      const x = 0.038 + (j % 2) * 0.011,
        y = -0.033 - j * 0.008;
      oval(features, freckle, s * x, y, -0.135 + (j % 2) * 0.004, 0.00165, 0.00155, 0.00125, 8);
      tube(
        features,
        whiskers,
        [
          [s * (x + 0.001), y, -0.13],
          [s * 0.086, y + 0.002, -0.145],
          [s * 0.145, y + (1 - j) * 0.014, -0.149],
          [s * (0.181 + j * 0.006), y - 0.009 + (1 - j) * 0.028, -0.139 + j * 0.005],
        ],
        0.00068,
        4,
        8
      );
    }
    tube(
      features,
      ink,
      [
        [0, -0.051, -0.134],
        [s * 0.011, -0.059, -0.131],
        [s * 0.023, -0.058, -0.127],
      ],
      0.00165,
      6
    );
    for (let j = 0; j < 2; j++) {
      tube(
        features,
        whiskers,
        [
          [s * (0.056 + j * 0.013), 0.044, -0.081],
          [s * 0.085, 0.077, -0.088],
          [s * (0.101 + 0.018 * j), 0.09, -0.089],
        ],
        0.00047,
        4,
        6
      );
    }
  }
  const snout = new T.SphereGeometry(1, 24, 16);
  snout.scale(0.027, 0.032, 0.023);
  snout.translate(0, -0.022, -0.107);
  furMesh(head, snout, fur, 7);
  const tip = loft(22, 10);
  tip.update(
    [
      [-0.042, 0.001, 0.003],
      [-0.036, 0.009, 0.006],
      [-0.027, 0.0164, 0.008],
      [-0.023, 0.014, 0.007],
      [-0.021, 0.001, 0.002],
    ],
    (p, i, [y, w, d], c, s) => {
      p[i] = c * w;
      p[i + 1] = y;
      p[i + 2] = -0.135 - s * d;
    }
  );
  mesh(features, tip.geo, nose);
  tube(
    features,
    ink,
    [
      [0, -0.04, -0.139],
      [0, -0.048, -0.137],
      [0, -0.052, -0.134],
    ],
    0.00144
  );
  oval(features, mat(0xffd4bd, 0.05, 0.12), -0.005, -0.025, -0.142, 0.0044, 0.0013, 0.0016, 8);
  const mouth = group(head, 0, -0.059, -0.122);
  oval(mouth, ink, 0, 0, 0, 0.022, 0.017, 0.014, 20);
  oval(mouth, nose, 0, -0.009, -0.004, 0.014, 0.008, 0.012, 16);
  batch(features);
  cat.head = head;
  cat.expression = (blink, speak, earsBack, wave) => {
    eyes.forEach((eye, i) => {
      const s = i ? 1 : -1;
      eye.scale.y = 0.01 + 0.99 * (1 - blink);
      eye.visible = blink < 0.94;
      lids[i].visible = blink >= 0.94;
      ears[i].rotation.set(-0.19 * earsBack + wave * s, 0, -s * earsBack * 0.28 + wave);
    });
    mouth.visible = speak > 0.01;
    mouth.scale.y = speak;
  };
}
