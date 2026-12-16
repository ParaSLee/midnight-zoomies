import * as T from 'three';
import { texture } from './rig.js';
import prints from './assets/prints.webp';
import { furnish, woodGrain, upholstery } from './furnishings.js';
import { group, mesh, box, oval, cyl, tube, rod, plane, lathe } from './mesh.js';
import { TAU, PI, sin, cos, pick, rng } from './math.js';
import * as tex from './textures.js';

export const hpi = PI * 0.5;
export class Decor {
  constructor(g) {
    this.g = g;
    // Spend the available detail on large contours. The fine bevel on a
    // switch or a book spine is well below a pixel on smaller displays.
    this.small = g.lightweight || g.compact;
    this.trim = g.lightweight ? 0.009 : 0.0047;
    this.r = rng(572001);
    this.vmat = {};
    const gmat = (k, opts) => (this.vmat[k] = g.material({ vertexColors: true, ...opts }));
    gmat('plain', {});
    gmat('drape', { type: 'CLOTH', tex: upholstery(), side: T.DoubleSide, rep: [2.1, 2.9], gloss: 0.014 });
    gmat('paper', { type: 'CLOTH', side: T.DoubleSide, emission: 0.29, gloss: 0.021 });
    gmat('fabric', { type: 'CLOTH', gloss: 0.015, tex: upholstery(), rep: [2.71, 2.71] });
    gmat('wood', { type: 'TIMBER', tex: woodGrain(), rep: [0.66, 0.79], gloss: 0.146 });
    gmat('metal', { type: 'BRUSHED', gloss: 0.85 });
    gmat('tile', { gloss: 0.44 });
    gmat('glow', { type: 'FLAT', emission: 1.38 });
    gmat('plaster', { type: 'PLASTER WALL', tex: tex.plaster(), rep: [1.6, 1.6], gloss: 0.02 });
    gmat('shade', { type: 'FLAT PARCHMENT', emission: 1.31 });
    gmat('bulb', { type: 'FLAT OPAL', emission: 1.38 });
    gmat('leaf', { side: T.DoubleSide, gloss: 0.16 });
    this.prints = g.material({ tex: texture(prints), gloss: 0.136, emission: 0.043 });
    this.bookColors = [
      0x30405d, 0xb04739, 0xe5cda4, 0x51746b, 0xd6a138, 0x283141, 0xd88651, 0xcc625c, 0x7593ac, 0x699599,
    ];
    this.lights = [];
  }
  obj(o, color) {
    o.userData.tint = color;
    return o;
  }
  b(p, c, x, y, z, w, h, d, r = 0, m = 'plain', seg = 1) {
    if (this.small) {
      if (r < this.trim) r = 0;
      else if (r < 0.038) seg = 1;
      else seg = Math.min(2, seg);
    }
    return this.obj(box(p, this.vmat[m], x, y, z, w, h, d, r, seg), c);
  }
  c(p, col, x, y, z, rt, rb, h, m = 'plain', seg = 18, open = false) {
    if (this.small) seg = Math.min(seg, Math.max(rt, rb) < 0.072 ? 12 : 22);
    return this.obj(cyl(p, this.vmat[m], x, y, z, rt, rb, h, seg, open), col);
  }
  o(p, col, x, y, z, w, h, d, m = 'plain', seg = 14) {
    if (this.small) seg = Math.min(seg, Math.max(w, h, d) < 0.12 ? 9 : 14);
    return this.obj(oval(p, this.vmat[m], x, y, z, w, h, d, seg), col);
  }
  rod(p, c, a, b, r, r2 = r, m = 'plain', s = 8) {
    if (this.small && Math.max(r, r2) < 0.04) s = Math.min(s, 6);
    return this.obj(rod(p, this.vmat[m], a, b, r, r2, s), c);
  }
  tube(p, c, a, r, m = 'plain', s = 6, n = 10) {
    if (this.small && r < 0.02) s = Math.min(s, 5);
    return this.obj(tube(p, this.vmat[m], a, r, s, n), c);
  }
  lathe(p, c, x, y, z, points, m = 'plain', s = 22) {
    if (this.small) s = Math.min(18, s);
    return this.obj(lathe(p, this.vmat[m], x, y, z, points, s), c);
  }
  lamp(x, y, z, color = 0xffb660, strength = 2.68, radius = 4.3) {
    this.lights.push({ x, y, z, color, strength, radius });
    return this.g.light(x, y, z, color, strength, radius);
  }
  // Use the same atlas for family photos, prints and the art classroom.
  // Crop to the mount's aspect ratio, leaving a gutter for anisotropic mips.
  print(parent, id, x, y, z, w, h, tilt = 0) {
    const q = plane(parent, this.prints, x, y, z, w, h, tilt);
    const uv = q.geometry.attributes.uv;
    const sx = Math.min(1, w / h),
      sy = Math.min(1, h / w);
    const focus = [
      0.752, 0.55, 0.582, 0.668, 0.5, 0.42, 0.676, 0.623, 0.48, 0.511, 0.512, 0.57, 0.5, 0.5, 0.5, 0.5,
    ][id];
    for (let i = 0; i < uv.count; i++) {
      const u = (id % 4) + focus * (1 - sx) + sx * (0.037 + 0.926 * uv.getX(i));
      const v = Math.floor(id / 4) + 0.5 + sy * (0.5 - uv.getY(i)) * 0.926;
      uv.setXY(i, u * 0.25, v * 0.25);
    }
    return q;
  }
  frame(p, x, y, z, ry, w, h, id = 0) {
    const a = group(p, x, y, z, ry);
    const wood = id < 4 ? 0x52301d : id % 3 === 0 ? 0x292b2c : id % 2 === 0 ? 0x885135 : 0xc08d58;
    const bevel = Math.min(h, w) * (id < 4 ? 0.034 : 0.027);
    const mount = bevel * (id < 4 ? 2.97 : id >= 8 && id <= 11 ? 1.31 : 2.37);
    this.b(a, wood, 0, 0, 0, w, h, 0.063, 0.009, 'wood');
    this.b(a, 0xece5d8, 0, 0, 0.031, w - 2 * bevel, h - 2 * bevel, 0.007);
    for (const side of [-1, 1]) {
      this.b(a, wood, side * (w - bevel) * 0.5, 0, 0.031, bevel, h, 0.021, 0.003, 'wood');
      this.b(a, wood, 0, side * (h - bevel) * 0.5, 0.031, w - 2 * bevel, bevel, 0.021, 0.003, 'wood');
    }
    this.print(a, id, 0, 0, 0.036, w - 2 * mount, h - 2 * mount);
    return a;
  }
  shade(p, x, y, z, h, scale = 1) {
    const a = group(p, x, y, z);
    a.scale.setScalar(scale);
    const small = h < 1,
      ht = h / scale;
    this.c(a, 0x423432, 0, 0.02, 0, 0.15, 0.17, 0.038, 'metal', 24);
    if (small) {
      this.lathe(
        a,
        0xa0603e,
        0,
        0.03,
        0,
        [
          [0.091, 0],
          [0.126, 0.07],
          [0.122, 0.18],
          [0.057, 0.25],
          [0.041, 0.31],
        ],
        'tile'
      );
    }
    this.c(a, 0x7f5131, 0, ht * 0.5, 0, 0.018, 0.018, ht, 'metal');
    this.c(a, 0xf3bc60, 0, ht - 0.18, 0, 0.048, 0.035, 0.056, 'metal');
    this.c(a, 0xffe6bb, 0, ht, 0, 0.184, 0.248, 0.32, 'shade', 32);
    for (let s of [-1, 1])
      this.c(a, 0xe7b877, 0, ht + 0.16 * s, 0, 0.22 - 0.032 * s, 0.22 - 0.032 * s, 0.012, 'plain', 32);
    for (let j = 0; j < 24; j++) {
      let ang = (TAU * j) / 24;
      this.rod(
        a,
        0xffcc87,
        [0.249 * cos(ang), ht - 0.157, 0.249 * sin(ang)],
        [0.185 * cos(ang), ht + 0.157, 0.185 * sin(ang)],
        0.00165,
        0.00155,
        'glow',
        4
      );
    }
    this.g.glow(a, 0xffaf51, 0, ht, 0, 2.7, 0.62);
    return a;
  }
  wallLamp(p, x, y, z, ry) {
    const a = group(p, x, y, z, ry);
    this.b(a, 0x563525, 0, 0, 0, 0.16, 0.51, 0.095, 0.025, 'wood');
    this.c(a, 0xffdc95, 0, 0, 0.12, 0.096, 0.096, 0.32, 'shade', 20);
    for (let s of [-1, 1]) this.c(a, 0xbd8847, 0, s * 0.168, 0.12, 0.106, 0.106, 0.042, 'metal');
    this.g.glow(a, 0xffbb61, 0, 0, 0.2, 2.1, 0.58);
    this.lamp(x + 0.37 * sin(ry), y, z + 0.37 * cos(ry), 0xffb356, 2.31, 3.54);
  }
  pendant(p, x, y, z, n = 3) {
    this.c(p, 0x2e2b2e, x, 2.96, z, 0.15, 0.15, 0.088, 'metal');
    this.c(p, 0x786054, x, (2.97 + y) / 2, z, 0.01, 0.01, 2.97 - y, 'metal');
    const a = group(p, x, y, z);
    for (let i = 0; i < n; i++) {
      const b = (TAU * i) / n,
        dx = n > 1 ? 0.38 * cos(b) : 0,
        dz = n > 1 ? 0.38 * sin(b) : 0;
      if (n > 1) this.rod(a, 0xcc904d, [0, 0.12, 0], [dx, 0.12, dz], 0.014, 0.014, 'metal');
      this.c(a, 0x3d2e27, dx, 0.094, dz, 0.052, 0.063, 0.11, 'metal');
      this.o(a, 0xffdfaf, dx, -0.02, dz, 0.109, 0.104, 0.109, 'bulb');
      this.g.glow(a, 0xffd383, dx, -0.02, dz, 0.91, 0.46);
    }
  }
  plant(p, x, y, z, r = 0.32, size = 1, col = 0xe3af81) {
    const arrangement = Math.floor(Math.abs(x * 41.67 + z * 83.273)) % 6;
    if (arrangement <= 3 || r > 0.275) {
      const fern = arrangement % 2 === 0;
      const height = fern ? r * 4.38 : r * 3.66;
      const width = fern ? r * 2.95 : r * 3.34;
      return furnish(
        this,
        p,
        fern ? 'fern' : 'taro',
        x,
        y,
        z,
        width,
        height * size,
        width,
        this.r(-3.14, 3.14)
      );
    }
    const a = group(p, x, y, z);
    a.scale.setScalar(r / 0.3);
    this.lathe(
      a,
      col,
      0,
      0,
      0,
      [
        [0.16, 0.001],
        [0.188, 0.02],
        [0.215, 0.31],
        [0.225, 0.33],
        [0.227, 0.377],
        [0.196, 0.38],
        [0.19, 0.32],
      ],
      'tile'
    );
    this.c(a, 0x402b21, 0, 0.348, 0, 0.191, 0.191, 0.016);
    this.c(a, 0x6d4931, 0, 0.325, 0, 0.226, 0.226, 0.013);
    this.c(a, 0xdb9a50, 0, 0.297, 0, 0.218, 0.218, 0.009, 'metal');
    for (let i = 0; i < 21; i++) {
      const ang = i * 2.3999,
        cs = cos(ang),
        sn = sin(ang);
      const h = this.r(0.53, 1.23) * size * (1 - (0.24 * i) / 20),
        l = (0.15 + ((0.36 + i * 0.01) * i) / 20) * this.r(0.7, 1.28);
      const w = this.r(0.038, 0.115),
        bend = (i / 20) * 0.28 + 0.04;
      let pos = [],
        uv = [],
        idx = [];
      for (let j = 0; j <= 8; j++) {
        const t = j / 8;
        let len = l * (t * t * 0.71 + 0.29 * t);
        const ww = Math.pow(sin(t * PI), 0.76) * w;
        const dh = 0.364 + h * t - bend * t * t * t;
        for (let k = -1; k <= 1; k++) {
          pos.push(cs * len - sn * k * ww, dh - (k ? 0 : ww * 0.38), sn * len + cs * k * ww);
          uv.push((k + 1) * 0.5, t);
          const u = j * 3 + k + 1;
          if (j < 8 && k < 1) idx.push(u, u + 1, u + 3, u + 3, u + 1, u + 4);
        }
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      this.obj(
        mesh(a, geo, this.vmat.leaf),
        pick(this.r, [0x4e7e4e, 0x386142, 0x87a655, 0x53804e, 0x36644b, 0x244f36])
      );
    }
    return a;
  }
  book(p, x, y, z, w = 0.24, d = 0.31, h = 0.045, col = 0xb34334, ry = 0) {
    const a = group(p, x, y + h / 2, z, ry);
    this.b(a, 0xf5dec2, 0, 0, 0, w * 0.985, h * 0.82, d * 0.96);
    for (const s of [-1, 1]) this.b(a, col, 0, s * h * 0.443, 0, w, h * 0.112, d);
    this.b(a, col, -w * 0.485, 0, 0, w * 0.052, h, d);
    this.b(a, 0xf4d899, 0, h * 0.501, 0.02, w * 0.61, 0.002, d * 0.16);
    return a;
  }
  books(p, x, y, z, count = 4, w = 0.24, scale = 1) {
    const a = group(p, x, y, z);
    for (let j = 0; j < count; j++) {
      const h = this.r(0.033, 0.075);
      this.book(
        a,
        this.r(-0.026, 0.03),
        y0(a),
        this.r(-0.026, 0.026),
        w * this.r(0.85, 1.1),
        w * this.r(1.03, 1.4),
        h,
        pick(this.r, this.bookColors),
        this.r(-0.34, 0.34)
      );
      a.userData.height = (a.userData.height || 0) + h;
    }
    function y0(a) {
      return a.userData.height || 0;
    }
    a.scale.setScalar(scale);
    return a;
  }
  cabinet(p, x, z, ry, w, h, d, col = 0xa96939, n = 3, k = 2, wood = 0x603b28) {
    const a = group(p, x, 0, z, ry);
    this.b(a, wood, 0, h * 0.5, 0, w - 0.035, h - 0.11, d - 0.05, 0.016, 'wood');
    this.b(a, col, 0, h - 0.032, 0, w, 0.067, d, 0.019, 'wood');
    for (const s of [-1, 1])
      for (const j of [-1, 1])
        this.b(
          a,
          wood,
          s * (w * 0.5 - 0.097),
          0.064,
          j * (d * 0.5 - 0.079),
          0.071,
          0.125,
          0.072,
          0.01,
          'wood'
        );
    const ch = (h - 0.164) / k,
      cw = (w - 0.092) / n;
    for (let j = 0; j < k; j++)
      for (let i = 0; i < n; i++) {
        let xx = (i - (n - 1) / 2) * cw,
          y = 0.085 + (j + 0.5) * ch;
        this.b(a, col, xx, y, d * 0.5 - 0.018, cw - 0.018, ch - 0.014, 0.055, 0.01, 'wood');
        this.b(
          a,
          0xc58c4e,
          xx,
          y + 0.012,
          d * 0.5 + 0.036,
          Math.min(cw * 0.3, 0.18),
          0.021,
          0.049,
          0.009,
          'metal'
        );
      }
    return a;
  }
  shelf(p, x, z, ry, w, h, d, n = 3, m = 5) {
    const a = group(p, x, 0, z, ry),
      wood = 0x885235;
    this.b(a, 0x3c2722, 0, h * 0.5, -d * 0.46, w, h, 0.044);
    const cw = w / n,
      ch = h / m;
    for (let i = 0; i <= n; i++) this.b(a, wood, -w * 0.5 + i * cw, h * 0.5, 0, 0.064, h, d, 0.012, 'wood');
    for (let i = 0; i <= m; i++) this.b(a, wood, 0, i * ch, 0, w, 0.065, d, 0.012, 'wood');
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const mid = -w * 0.5 + cw * (i + 0.5),
          y = j * ch + 0.034;
        if ((i * 3 + j) % 7 === 0) {
          this.b(a, 0xbe9b78, mid, y + ch * 0.33, 0.013, cw * 0.82, ch * 0.66, d * 0.81, 0.019, 'fabric');
          this.b(a, 0x60472e, mid, y + ch * 0.41, d * 0.42, 0.176, 0.056, 0.028, 0.012, 'metal');
          continue;
        }
        let xx = mid - cw * 0.5 + 0.052;
        while (xx < mid + cw * 0.5 - 0.14) {
          const b = this.r(0.043, 0.094),
            bh = ch * this.r(0.47, 0.9),
            bd = d * this.r(0.48, 0.78);
          const col = pick(this.r, this.bookColors);
          this.b(a, col, xx + b * 0.5, y + bh * 0.5, 0, b - 0.003, bh, bd);
          if (this.r() < 0.55)
            this.b(a, 0xe3bc7c, xx + b * 0.5, y + bh * 0.73, bd * 0.502, b * 0.73, 0.018, 0.004);
          xx += b;
          if (this.r() < 0.044) break;
        }
      }
    return a;
  }
}
