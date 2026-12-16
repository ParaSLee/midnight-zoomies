import { canvasTex } from './graphics.js';
import { sin, cos, TAU, rng, pick, clamp } from './math.js';

function speckle(c, amount) {
  const { width: w, height: h } = c.canvas;
  const pix = c.getImageData(0, 0, w, h),
    d = pix.data,
    rand = rng(723);
  for (let i = 0; i < d.length; i += 4) {
    let v = (rand() + rand() - 1) * amount;
    d[i] += v;
    d[i + 1] += v;
    d[i + 2] += v;
  }
  c.putImageData(pix, 0, 0);
}
export function wood(floor = false) {
  return canvasTex(
    1024,
    1024,
    (c, w, h) => {
      const r = rng(floor ? 113 : 43),
        planks = floor ? 16 : 3,
        px = w / planks;
      c.fillStyle = '#493129';
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < planks; i++) {
        const off = floor ? r(0, 524) : 0;
        const x = i * px;
        const lay = (start, len, k) => {
          const y = start;
          c.save();
          c.beginPath();
          c.rect(x, y, px, len);
          c.clip();
          const tone = r(-0.45, 0.46);
          const color = (l, a = 1) =>
            'rgba(' +
            Math.floor(l * 226) +
            ',' +
            Math.floor(l * 171 + tone * 9) +
            ',' +
            Math.floor(l * 118 + tone * 7) +
            ',' +
            a +
            ')';
          const grad = c.createLinearGradient(x, y, x + px, y);
          grad.addColorStop(0, color(k * 0.92));
          grad.addColorStop(0.032, color(k));
          grad.addColorStop(0.25, color(k * 1.02));
          grad.addColorStop(0.65, color(k * 0.977));
          grad.addColorStop(0.94, color(k));
          grad.addColorStop(1, color(k * 0.8));
          c.fillStyle = grad;
          c.fillRect(x, y, px, len);
          const drift = r(0, TAU),
            curl = r(0, TAU),
            knot = r(0, len);
          for (let j = 0; j < px * 1.62; j++) {
            const u = r(-0.25, 1.25),
              edge = x + u * px;
            const amp = r(0.24, 1.2),
              grain = r(0.15, 0.5);
            c.beginPath();
            for (let v = -4; v < len + 9; v += 8) {
              const hit = (v - knot) / 60,
                near = (u - 0.48) * 2;
              const wave =
                sin(drift + v * 0.013) * 1.02 +
                sin(v * 0.039 + curl + u) * 0.78 +
                grain * 0.34 * sin(v * 0.42 + u);
              const xx = edge + wave * amp + near * px * 0.31 * Math.exp(-hit * hit - near * near * 4);
              c.lineTo(xx, y + v);
            }
            c.strokeStyle =
              r() < 0.43 ? 'rgba(255,237,192,' + r(0.025, 0.15) + ')' : 'rgba(71,32,12,' + r(0.02, 0.14) + ')';
            c.lineWidth = r(0.25, 1.32);
            c.stroke();
          }
          if (floor) {
            c.fillStyle = 'rgba(53,24,13,.60)';
            c.fillRect(x, y, 0.85, len);
            c.fillRect(x, y, px, 0.96);
            c.fillStyle = 'rgba(255,226,183,.39)';
            c.fillRect(x + 0.84, y, 0.8, len);
            c.fillRect(x, y + 1, px, 0.68);
          }
          c.restore();
        };
        if (floor) {
          const k1 = r(0.725, 0.97),
            k2 = r(0.725, 0.97);
          lay(off - 1024, 512, k1);
          lay(off - 512, 512, k2);
          lay(off, 512, k1);
          lay(off + 512, 512, k2);
        } else lay(0, h, 0.99);
      }
      speckle(c, 12);
    },
    true
  );
}
export function plaster() {
  return canvasTex(
    512,
    512,
    (c, w, h) => {
      c.fillStyle = '#f4f0e8';
      c.fillRect(0, 0, w, h);
      speckle(c, 14);
    },
    true
  );
}
export function textile(type = 0) {
  return canvasTex(768, 1024, (c, w, h) => {
    const colors = [
      ['#9d342e', '#df9d73', '#e5b799', '#392c42', '#b95d43'],
      ['#535974', '#cca785', '#ddd3bc', '#2a3045', '#a19795'],
      ['#496666', '#8eb3ad', '#d5bf94', '#213b42', '#789092'],
    ][type];
    const [bg, outline, ivory, ink, accent] = colors;
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    function diamond(x, y, s, color) {
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(x - s, y);
      c.lineTo(x, y - s);
      c.lineTo(x + s, y);
      c.lineTo(x, y + s);
      c.closePath();
      c.fill();
    }
    const flower = (x, y, s) => {
      for (let j = 0; j < 8; j++)
        diamond(
          x + cos((j * TAU) / 8) * s * 0.64,
          y + sin((j * TAU) / 8) * s * 0.64,
          s * 0.38,
          j % 2 ? accent : outline
        );
      diamond(x, y, s * 0.7, ivory);
      diamond(x, y, s * 0.46, bg);
      diamond(x, y, s * 0.24, ink);
    };
    for (let i = 0; i < 9; i++)
      for (let j = 0; j < 13; j++) {
        const x = 128 + 64 * i,
          y = 128 + 64 * j;
        if (i % 2 === j % 2) flower(x, y, 14);
        else {
          diamond(x, y, 7, outline);
          diamond(x, y, 4, ink);
        }
      }
    for (const [d, t, col] of [
      [11, 10, ink],
      [21, 5, ivory],
      [29, 26, ink],
      [51, 2, accent],
      [60, 5, ivory],
      [68, 5, ink],
      [84, 3, accent],
      [92, 1, ivory],
    ]) {
      c.strokeStyle = col;
      c.lineWidth = t;
      c.strokeRect(d, d, w - d * 2, h - d * 2);
    }
    for (let i = 0; i < 22; i++) for (let y of [36, h - 36]) flower(47 + i * 32, y, 11);
    for (let i = 0; i < 29; i++) for (let x of [36, w - 36]) flower(x, 63 + i * 32, 11);
    if (type !== 1) {
      c.save();
      c.translate(w * 0.5, h * 0.5);
      c.scale(1, 1.4);
      for (const [d, col] of [
        [173, outline],
        [164, ink],
        [135, accent],
        [120, bg],
        [108, ink],
        [87, ivory],
        [80, bg],
      ])
        diamond(0, 0, d, col);
      for (let i = 0; i < 8; i++) flower(54 * cos((i * TAU) / 8), 54 * sin((i * TAU) / 8), 14);
      flower(0, 0, 32);
      c.restore();
    }
    for (let i = 0; i < h; i += 3) {
      c.fillStyle = 'rgba(0,0,0,.09)';
      c.fillRect(0, i, w, 1);
    }
    speckle(c, 47);
  });
}
export function night() {
  return canvasTex(2048, 768, (c, w, h) => {
    const r = rng(915);
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#071238');
    g.addColorStop(0.49, '#253f82');
    g.addColorStop(0.7, '#99709a');
    g.addColorStop(1, '#253254');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    function glow(x, y, sz, a, col = '196,217,255') {
      const grad = c.createRadialGradient(x, y, 0, x, y, sz);
      grad.addColorStop(0, 'rgba(' + col + ',' + a + ')');
      grad.addColorStop(0.32, 'rgba(' + col + ',' + a * 0.25 + ')');
      grad.addColorStop(1, 'rgba(' + col + ',0)');
      c.fillStyle = grad;
      c.fillRect(x - sz, y - sz, sz * 2, sz * 2);
    }
    for (let i = 0; i < 440; i++) {
      const x = r(0, w),
        y = r(0, h * 0.57),
        s = r(0.45, 1.5);
      c.fillStyle = 'rgba(225,240,255,' + r(0.32, 1) + ')';
      c.beginPath();
      c.arc(x, y, s, 0, TAU);
      c.fill();
      if (i % 3 === 0) glow(x, y, s * 6, 0.55);
    }
    const mx = 1190,
      my = 172;
    glow(mx, my, 255, 0.84);
    glow(mx, my, 126, 0.74);
    c.fillStyle = '#fff3d3';
    c.beginPath();
    c.arc(mx, my, 52, 0, TAU);
    c.fill();
    for (let i = 0; i < 18; i++) {
      let a = r(0, TAU),
        d = r(0, 37);
      c.fillStyle = 'rgba(124,158,221,.09)';
      c.beginPath();
      c.arc(mx + cos(a) * d, my + sin(a) * d, r(4, 13), 0, TAU);
      c.fill();
    }
    for (let depth = 0; depth < 4; depth++) {
      let pos = -18;
      while (pos < w) {
        const size = r(31, 101) + depth * 12,
          level = r(295 + depth * 61, 498 + depth * 47);
        const main = ['#455181', '#2b3e6f', '#182950', '#101b3a'][depth];
        c.fillStyle = main;
        c.fillRect(pos, level, size, h - level);
        c.fillRect(pos + 8, level - r(0, 22), size * 0.46, 24);
        c.fillStyle = 'rgba(4,11,42,.27)';
        c.fillRect(pos, level, size * 0.22, h - level);
        if (r() < 0.38) {
          const len = r(26, 83);
          c.fillStyle = main;
          c.fillRect(pos + 12, level - len, 3, len);
          c.fillStyle = '#ff8e6f';
          c.fillRect(pos + 12, level - len, 3, 4);
          glow(pos + 12, level - len, 14, 0.69, '255,88,78');
        }
        const sp = 8 + depth * 3;
        for (let y = level + 11; y < h; y += sp + 3)
          for (let x = pos + 6; x < pos + size - 6; x += sp)
            if (r() < 0.41) {
              const amber = r() < 0.62;
              c.fillStyle = amber
                ? pick(r, ['#d89b69', '#fff2c4', '#ffbd7d', '#ffeebe'])
                : pick(r, ['#7795dc', '#8ab7ff', '#e7f6ff']);
              c.globalAlpha = r(0.24, 1);
              c.fillRect(x, y, sp * 0.53, sp * 0.67);
              c.globalAlpha = 1;
              if (r() < 0.35) glow(x + 3, y + 4, sp * 2.25, 0.58, amber ? '255,168,74' : '107,179,255');
            }
        pos += size + r(1, 23);
      }
    }
    speckle(c, 6);
  });
}

export function painting(id) {
  return canvasTex(512, 640, (c, w, h) => {
    const r = rng(920 + id);
    const palettes = [
      ['#f0c590', '#cf6041', '#f3ddbc', '#7f3635', '#333345', '#181b34'],
      ['#ee9b5e', '#a2473b', '#ffca75', '#71434e', '#242b43', '#1b1e31'],
      ['#f2e1c8', '#da986b', '#eb5133', '#649393', '#28505c', '#143749'],
    ];
    const p = palettes[id % 3];
    c.fillStyle = p[0];
    c.fillRect(0, 0, w, h);
    const x = r(140, 380),
      y = r(105, 290);
    c.fillStyle = p[2];
    c.beginPath();
    c.arc(x, y, r(74, 117), 0, TAU);
    c.fill();
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.moveTo(0, h);
      for (let j = -10; j < w + 22; j += 10)
        c.lineTo(j, 300 + 72 * i + sin(i * 2.2 + j * 0.009) * 76 + sin(j * 0.029 + i * 0.5) * 12 + r(-2, 2));
      c.lineTo(w, h);
      c.closePath();
      c.fillStyle = p[[1, 3, 4, 5][i]];
      c.fill();
    }
    if (id % 2 === 0) {
      c.fillStyle = p[5];
      c.save();
      c.translate(r(60, 340), 490);
      c.beginPath();
      c.ellipse(0, 0, 49, 89, 0.26, 0, TAU);
      c.fill();
      c.beginPath();
      c.moveTo(-28, -83);
      c.lineTo(-19, -137);
      c.lineTo(5, -116);
      c.lineTo(32, -116);
      c.lineTo(64, -143);
      c.lineTo(60, -78);
      c.quadraticCurveTo(10, -24, -28, -83);
      c.fill();
      c.restore();
    } else {
      c.strokeStyle = p[5];
      c.lineWidth = 5;
      for (let i = 0; i < 6; i++) {
        c.beginPath();
        const x = r(64, 445),
          y = r(39, 217),
          s = r(9, 26);
        c.moveTo(x - s, y - s * 0.36);
        c.lineTo(x, y);
        c.lineTo(x + s, y - s * 0.52);
        c.stroke();
      }
    }
    speckle(c, 21);
  });
}
export function monitor() {
  return canvasTex(768, 420, (c, w, h) => {
    const bg = c.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#26375f');
    bg.addColorStop(1, '#765376');
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#f8ead0';
    c.font = 'bold 112px monospace';
    c.textAlign = 'center';
    c.fillText('00:03', 385, 236);
    c.fillStyle = '#abc6f9';
    c.font = '24px sans-serif';
    c.fillText('Good night', 385, 292);
    c.fillStyle = '#ffffff58';
    c.fillRect(0, 0, w, 17);
    for (let i = 0; i < 256; i++) {
      c.fillStyle = 'rgba(198,226,255,' + ((i % 4) * 0.035 + 0.038) + ')';
      c.fillRect(0, i * 2, w, 1);
    }
  });
}
export function checker() {
  return canvasTex(1024, 64, (c, w, h) => {
    c.fillStyle = '#ffb527';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffedb2';
    c.fillRect(0, 2, w, 4);
    c.fillRect(0, h - 6, w, 4);
    for (let i = 0; i < 40; i++) {
      c.fillStyle = '#392324';
      c.fillRect(i * 25.6, 7 + (i % 2) * 25, 25.6, 25);
    }
  });
}
export function shadowAtlas(blocks, lamps) {
  return canvasTex(1536, 1536, (c, w, h) => {
    const k = w / 22;
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, w, h);
    c.translate(4.9 * k, 10.7 * k);
    c.scale(k, k);
    for (const b of blocks) {
      let { x, z, w, d, h } = b;
      let legs = ['茶几', '餐桌', '书桌', '餐椅'].includes(b.name);
      let small = b.name === '落地灯' || b.name === '大型绿植';
      if (b.name === '电视' || b.name === '靠背' || b.name === '床头灯') continue;
      const passes = 12;
      for (let i = passes; i > 0; i--) {
        let f = i / passes;
        let m = f * f * clamp(h * 0.61, 0.14, 0.75) * (legs ? 0.62 : 1);
        c.beginPath();
        c.roundRect(x - w / 2 - m, z - d / 2 - m, w + m * 2, d + m * 2, m + (small ? 0.12 : 0.025));
        c.fillStyle = 'rgba(6,6,14,' + (legs ? 0.035 : small ? 0.083 : b.wall ? 0.061 : 0.126) + ')';
        c.fill();
      }
      if (b.wall) continue;
      let near = lamps
        .map(({ x: a, z: b, y: l }) => ({ dx: x - a, dz: z - b, l, dst: Math.hypot(x - a, z - b) }))
        .sort((a, b) => a.dst - b.dst);
      for (let { dx, dz, l, dst } of near.slice(0, 2)) {
        if (dst < 0.45 || dst > 4.62) continue;
        const mult = clamp(h / Math.max(0.62, l - h), 0.1, 1.32) * 0.82;
        const len = Math.hypot(w, d) * 0.4;
        const r = Math.min(1.35, dst * mult) * 0.78;
        const alpha = (legs ? 0.013 : 0.028) * Math.min(1, (4.62 - dst) / 2);
        for (let i = 1; i <= 12; i++) {
          let f = i / 12;
          let a = (dx / dst) * r * f,
            b = (dz / dst) * r * f;
          let m = f * 0.19 + len * 0.08;
          c.beginPath();
          c.roundRect(x - w / 2 + a - m, z - d / 2 + b - m, w + m * 2, d + m * 2, m + 0.055);
          c.fillStyle = 'rgba(17,19,35,' + alpha + ')';
          c.fill();
        }
      }
    }
  });
}

export function catKeys() {
  return canvasTex(768, 420, (c, w, h) => {
    c.fillStyle = '#f09073';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#272340';
    c.fillRect(15, 15, w - 30, h - 30);
    c.textAlign = 'center';
    c.font = 'bold 68px monospace';
    c.fillStyle = '#ffd673';
    c.fillText('=^ . . ^=', 383, 171);
    c.font = 'bold 48px monospace';
    c.fillStyle = '#eeecdd';
    c.fillText('miaoOOOOooo!', 383, 256);
    c.font = '30px monospace';
    c.fillStyle = '#9dcbbf';
    c.fillText('jjjjHHHHH ////', 383, 329);
  });
}
export function aquarium(c, t) {
  const g = c.createLinearGradient(0, 0, 0, 288);
  g.addColorStop(0, '#58b6e6');
  g.addColorStop(0.5, '#296ba7');
  g.addColorStop(1, '#113761');
  c.fillStyle = g;
  c.fillRect(0, 0, 560, 288);
  c.fillStyle = 'rgba(184,250,255,.095)';
  for (let j = 0; j < 8; j++) {
    const x = j * 85 + sin(t + j) * 11;
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x + 25, 0);
    c.lineTo(x - 65, 288);
    c.lineTo(x - 138, 288);
    c.fill();
  }
  for (let i = 0; i < 31; i++) {
    const x = i * 18;
    c.fillStyle = i % 2 ? '#0d596e' : '#197584';
    c.beginPath();
    c.ellipse(x, 287, 6, 31 + 26 * sin(i * 7), 0.21 * sin(t * 1.59 + i), 0, TAU);
    c.fill();
  }
  for (let i = 0; i < 7; i++) {
    let dir = i % 2 === 0 ? 1 : -1,
      x = ((i * 167 + t * (38 + 8 * i)) % 710) - 78,
      y = 146 + 94 * sin(i * 9.54 + t * 0.97);
    c.save();
    c.translate(dir > 0 ? x : 560 - x, y);
    c.scale(dir * (0.65 + i * 0.155), 0.74 + i * 0.134);
    c.rotate(0.09 * cos(t * 4 + i));
    c.fillStyle = ['#ffc631', '#ff785f', '#ffc7a4'][i % 3];
    c.beginPath();
    c.moveTo(-17, 0);
    c.lineTo(-42, 16);
    c.lineTo(-39, -17);
    c.fill();
    c.beginPath();
    c.ellipse(0, 0, 29, 16, 0, 0, TAU);
    c.fill();
    c.fillStyle = '#fff4ce';
    c.fillRect(-8, -14, 6, 28);
    c.fillStyle = '#18283c';
    c.beginPath();
    c.arc(14, -3, 3.7, 0, TAU);
    c.fill();
    c.restore();
  }
  c.strokeStyle = '#c1eeee90';
  c.lineWidth = 1.3;
  for (let i = 0; i < 31; i++) {
    c.beginPath();
    c.arc(15 + ((i * 63) % 530) + sin(t + i) * 7, 294 - ((t * 33 + i * 17) % 304), (i % 4) + 2, 0, TAU);
    c.stroke();
  }
}
