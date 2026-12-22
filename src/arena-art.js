import { moveThreat } from './moves.js';
import { items, itemSpan } from './tiles.js';
import { PI, TAU, sin, cos } from './math.js';

export const paint = ['#65e3ff', '#fda9d2', '#ffe591', '#ff8738'];
function disc(c, r, color) {
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  c.fillStyle = color;
  c.fill();
}
function circle(c, r, w, color, a = 0, b = TAU) {
  c.strokeStyle = color;
  c.lineWidth = w;
  c.beginPath();
  c.arc(0, 0, r, a, b);
  c.stroke();
}

// Shared floor painting. Gameplay coordinates use metres in both renderers.
export function court(c, w, h, map) {
  c.save();
  c.translate(w / 2, h / 2);
  c.scale(w / 1024, h / 1024);
  const tone = paint[map];
  c.shadowColor = tone;
  c.shadowBlur = w * 0.009;
  circle(c, 467, 3.1, tone);
  c.shadowBlur = 0;
  for (let i = 0; i < 48; i++) {
    const mark = i % 12 === 0;
    circle(
      c,
      478,
      mark ? 8 : 3,
      mark ? '#fffceded' : tone + '89',
      ((i - 0.4) * TAU) / 48,
      ((i + 0.4) * TAU) / 48
    );
    if (mark) {
      c.save();
      c.rotate((i * TAU) / 48);
      for (const d of [440, 450]) {
        c.beginPath();
        c.moveTo(d + 6, -11);
        c.lineTo(d, 0);
        c.lineTo(d + 6, 11);
        c.lineWidth = 3;
        c.strokeStyle = '#fffbdf';
        c.stroke();
      }
      c.restore();
    }
  }
  c.globalAlpha = 0.17;
  circle(c, 113, 2.4, tone);
  c.setLineDash([20, 9]);
  circle(c, 124, 3, tone);
  c.setLineDash([]);
  c.rotate(-0.247);
  c.fillStyle = tone;
  for (let i = 0; i < 4; i++) {
    const a = (i - 1.5) * 0.676;
    c.beginPath();
    c.ellipse(sin(a) * 77, -cos(a) * 67, 13, 21, a * 0.62, 0, TAU);
    c.fill();
  }
  c.beginPath();
  c.moveTo(-54, 29);
  c.bezierCurveTo(-35, -36, -3, -41, 25, -18);
  c.bezierCurveTo(71, 20, 63, 72, 22, 56);
  c.bezierCurveTo(-12, 39, -21, 73, -49, 56);
  c.quadraticCurveTo(-62, 46, -54, 29);
  c.fill();
  c.restore();
}

export function petal(c, shade) {
  c.fillStyle = shade;
  c.beginPath();
  c.moveTo(0, 10);
  c.bezierCurveTo(11, 2, 12, -10, 2, -13);
  c.lineTo(0, -9);
  c.lineTo(-2, -13);
  c.bezierCurveTo(-12, -10, -11, 2, 0, 10);
  c.fill();
}

export function flower(c, w, h) {
  c.save();
  c.translate(w / 2, h / 2);
  c.scale(w / 256, h / 256);
  disc(c, 110, '#fa80b923');
  circle(c, 108, 3, '#ffdcee');
  circle(c, 96, 1, '#ffbddd');
  for (let i = 0; i < 5; i++) {
    c.save();
    c.rotate((i * TAU) / 5);
    c.translate(0, -41);
    c.scale(2.6, 3.2);
    petal(c, '#ffc3dfbc');
    c.restore();
  }
  for (let i = 0; i < 18; i++) {
    c.save();
    c.rotate((i * TAU) / 18);
    c.translate(0, -105);
    c.scale(0.627, 0.804);
    petal(c, '#fff3f7');
    c.restore();
  }
  disc(c, 8, '#fff3c5');
  c.restore();
}

export function laser(c, w, h) {
  c.save();
  c.translate(w / 2, h / 2);
  c.scale(w / 128, h / 128);
  const glow = c.createRadialGradient(0, 0, 1, 0, 0, 63);
  glow.addColorStop(0, '#fff4b5');
  glow.addColorStop(0.081, '#ff3935');
  glow.addColorStop(0.22, '#fa063be6');
  glow.addColorStop(1, '#ff000000');
  disc(c, 64, glow);
  disc(c, 5, '#ffffe2');
  for (let i = 0; i < 4; i++) circle(c, 49, 2.3, '#ff5267', (i * PI) / 2 + 0.38, (i * PI) / 2 + 1.176);
  c.restore();
}
export function halo(c, w, h) {
  c.save();
  c.translate(w / 2, h / 2);
  c.scale(w / 128, h / 128);
  circle(c, 51, 2, '#fff9');
  for (let i = 0; i < 3; i++) circle(c, 55, 4, '#fff', (i * TAU) / 3 - 0.85, (i * TAU) / 3 + 0.85);
  c.beginPath();
  c.moveTo(0, -64);
  c.lineTo(9, -49);
  c.lineTo(-9, -49);
  c.closePath();
  c.fillStyle = '#fff';
  c.fill();
  c.restore();
}

export function ballPaint(c, w, h) {
  c.fillStyle = '#f46521';
  c.fillRect(0, 0, w, h);
  c.strokeStyle = '#3e231c';
  c.lineWidth = w * 0.013;
  for (let i = 0; i < 4; i++) {
    c.beginPath();
    c.moveTo((w * i) / 4, 0);
    c.lineTo((w * i) / 4, h);
    c.stroke();
  }
  for (const s of [-1, 1]) {
    c.beginPath();
    for (let i = 0; i <= w; i++) c.lineTo(i, h * (0.5 + s * 0.263 * cos((i / w) * TAU)));
    c.stroke();
  }
  c.fillStyle = '#9e371455';
  for (let i = 0; i < 80; i++)
    for (let j = 0; j < 39; j++) c.fillRect((i * w) / 80 + (j % 2) * 3, (j * h) / 39, 2, 2);
}

export function canvasFight(view, g, t) {
  const a = g.field;
  const c = view.ctx;
  if (!view.markings) {
    const make = (fn, w = 256) => {
      const img = document.createElement('canvas');
      img.width = img.height = w;
      fn(img.getContext('2d'), w, w, g.map);
      return img;
    };
    view.markings = { zone: make(court, 768), light: make(laser, 128), blossom: make(flower) };
  }
  const size = (a.radius * 1024) / 467;
  c.save();
  c.globalAlpha = 0.83;
  c.drawImage(view.markings.zone, a.x - size / 2, a.z - size / 2, size, size);
  c.translate(a.px, a.pz);
  if (g.map === 0) {
    c.globalAlpha = a.delay ? 0.2 : 1;
    c.drawImage(view.markings.light, -0.36, -0.36, 0.72, 0.72);
  } else if (g.map === 1) {
    c.rotate(t * 0.43);
    c.drawImage(view.markings.blossom, -0.63, -0.63, 1.26, 1.26);
  } else {
    c.drawImage(view.shadow, -0.3, -0.231, 0.61, 0.61);
    circle(c, g.map === 2 ? 0.376 : 0.219, 0.018, '#ffbc50');
    if (g.map === 3) {
      c.globalAlpha = 1;
      c.rotate(a.travel * 6);
      disc(c, 0.166, '#ff742b');
      circle(c, 0.166, 0.011, '#622829');
      c.lineWidth = 0.015;
      c.beginPath();
      c.moveTo(-0.17, 0);
      c.lineTo(0.17, 0);
      c.moveTo(0, -0.17);
      c.lineTo(0, 0.17);
      c.stroke();
      circle(c, 0.15, 0.012, '#54262b', 0.43, 1.17);
    }
  }
  c.restore();
  if (g.map === 2) view.tile(items, 14, a.px, a.pz, a.angle, itemSpan(14));
  for (const q of g.cats) {
    if (q.wave) {
      const u = q.wave / 0.429;
      c.save();
      c.globalAlpha = Math.min(1, u * 2.24);
      c.translate(q.waveX, q.waveZ);
      circle(c, q.waveRadius * (1 - u * u), 0.055 * u, q.waveColor);
      c.restore();
    }
    if (q.out) continue;
    c.save();
    c.translate(q.x, q.z);
    c.rotate(-q.angle);
    if (q !== g.player && (q.windup > 0 || q.fury >= 100 || (moveThreat(q) > 0 && moveThreat(q) < 0.38))) {
      circle(c, 0.356, 0.038, q.windup || q.move ? '#ff6445' : '#ffad12', -PI + 0.48, -0.48);
    }
    if (q.guard > 0.05 || q.puff >= 80) circle(c, 0.316, 0.017, q.puff >= 80 ? '#ddb5ff' : '#b1f2ff');
    c.restore();
  }
}
