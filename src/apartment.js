import { otherHomes, westWing, decorateObstacle, curtains, bedFrame } from './interiors.js';
import { setEnvironment, floorMaterial, windowMaterial } from './environment.js';
import { furnish } from './furnishings.js';
import { rugs } from './surfaces.js';
import { group, plane, batch } from './mesh.js';
import { canvasTex, V } from './graphics.js';
import { Decor, hpi } from './decor.js';
import {
  bounds,
  mapId,
  course,
  walls,
  solids,
  pots,
  standLamps,
  table,
  desk,
  hazards,
  lineZ,
  vacuumRoutes,
} from './level.js';
import * as tex from './textures.js';
import { sin, cos, TAU, PI, pick } from './math.js';

const warm = 0xffb766;
const plaster = 0xd7c8b6;
const wood = 0x985f36;

export class Apartment extends Decor {
  constructor(g) {
    super(g);
    this.root = group(g.scene);
    this.shading = { value: null };
    this.rotors = [];
    setEnvironment(g);
    this.sky = windowMaterial(g);
    this.rugs = [0, 1, 2].map((k) =>
      g.material({
        tex: tex.textile(k),
        type: 'RUG GROUND',
        uniforms: { floorShadow: this.shading },
        gloss: 0,
      })
    );
    this.bones();
    if (!mapId) {
      this.living();
      this.gallery();
      this.bedroom();
      this.study();
      this.kitchen();
      westWing(this);
      this.lamp(-8, 2.48, -7.22, 0x87baff, 3.25, 6.3);
      this.lamp(-8, 2.367, -1.42, warm, 2.89, 6.16);
      this.lamp(-8, 2.31, 6.447, 0xffd3ad, 3.639, 7.1);
    } else {
      otherHomes(this);
    }
    this.install();
    this.shading.value = tex.shadowAtlas(solids, this.lights, bounds);
  }
  zone() {
    return group(this.root);
  }
  bones() {
    const p = this.zone();
    const { xmin, xmax, zmin, zmax } = bounds;
    const cx = (xmin + xmax) * 0.5,
      cz = (zmin + zmax) * 0.5;
    for (const r of rugs[mapId]) this.rug(p, ...r);
    plane(p, floorMaterial(this), cx, 0, cz, xmax - xmin + 0.17, zmax - zmin + 0.17, -hpi);
    this.b(p, 0xe1ddcf, cx, 3.085, cz, xmax - xmin + 0.19, 0.17, zmax - zmin + 0.19, 0, 'plaster');
    for (let b of walls) {
      const { x, z, w, d, h, base, horiz } = b;
      const ry = horiz ? 0 : hpi,
        len = horiz ? w : d;
      const wall = group(p, x, 0, z, ry);
      if (b.name.includes('窗') && h > 2) {
        this.window(wall, len, b.name === '落地窗' ? 0.08 : 0.54);
        continue;
      }
      const accent = (x > 12 && z === 3.92 && h > 2) || (x === 8.27 && z <= 4);
      const baseTint = [accent ? 0x73828a : plaster, 0xf2e4c9, 0xe5e3da, 0xe1e3dc][mapId];
      this.b(wall, baseTint, 0, (h + base) / 2, 0, len, h - base, 0.18, 0, 'plaster');
      if (base === 0 && mapId === 3 && h > 2) {
        this.b(wall, 0x40817f, 0, 0.551, 0, len, 1.102, 0.191);
        this.b(wall, 0x26565a, 0, 1.103, 0, len, 0.041, 0.226);
      }
      if (base === 0 && mapId === 1 && h > 2) {
        this.b(wall, 0x744625, 0, 2.36, 0, len, 0.106, 0.241, 0, 'wood');
        this.b(wall, 0x623924, 0, 0.071, 0, len, 0.142, 0.248, 0, 'wood');
        const n = Math.ceil(len / 2.217);
        for (let j = 0; j <= n; j++)
          this.b(wall, 0x82502d, len * (j / n - 0.5), 1.491, 0, 0.083, 2.98, 0.274, 0, 'wood');
      } else if (base === 0) {
        this.b(wall, 0xebd6b7, 0, 0.077, 0, len, 0.155, 0.225, 0.009);
        this.b(wall, 0xfce9cd, 0, 0.162, 0, len, 0.023, 0.24, 0.006);
        this.b(wall, 0x90644a, 0, 0.014, 0, len, 0.028, 0.24);
      }
      if (h > 2.9) {
        this.b(wall, 0xe8d8c1, 0, 2.931, 0, len, 0.14, 0.249, 0.011);
        this.b(wall, 0xffe5c3, 0, 2.935, 0, len, 0.087, 0.29, 0.012);
      } else if (base === 0) {
        this.b(wall, wood, 0, h - 0.026, 0, len, 0.067, 0.355, 0.011, 'wood');
      }
      if (base > 1.5) {
        const low = Math.abs(x - desk.x) < 0.2 && Math.abs(z - desk.z) < 1 ? 0.51 : 0;
        for (const s of [-1, 1])
          this.b(
            wall,
            0x875339,
            s * (len * 0.5 - 0.039),
            (base + low) * 0.5,
            0,
            0.126,
            base - low,
            0.262,
            0.012,
            'wood'
          );
        this.b(wall, 0x96613e, 0, base + 0.038, 0, len + 0.053, 0.119, 0.253, 0.014, 'wood');
      }
    }
    batch(p);
  }
  window(p, w, bottom) {
    const a = group(p, 0, 0, 0);
    const h = 2.78 - bottom;
    this.b(a, plaster, 0, bottom * 0.5, 0, w, bottom, 0.18, 0, 'plaster');
    this.b(a, plaster, 0, 2.884, 0, w, 0.252, 0.18, 0, 'plaster');
    const sp = group(a);
    if (p.position.z === bounds.zmax || p.position.x === bounds.xmax) sp.rotation.y = PI;
    plane(sp, this.sky, 0, bottom + h * 0.5, -0.018, w, h);
    const frame = 0x302731;
    this.b(a, 0xc6a784, 0, bottom, 0, w, 0.082, 0.33, 0.015);
    for (let y of [bottom + 0.069, 2.74]) this.b(a, frame, 0, y, 0, w, 0.073, 0.19);
    const n = w > 5 ? 5 : 3;
    for (let j = 0; j <= n; j++) this.b(a, frame, (j / n - 0.5) * w, bottom + h * 0.5, 0, 0.071, h, 0.126);
    this.b(a, frame, 0, 2.29, 0, w, 0.048, 0.103);
    curtains(this, sp, w, bottom, p);
    this.rod(
      sp,
      0xae8045,
      [-w * 0.5 - 0.12, 2.89, 0.18],
      [w * 0.5 + 0.12, 2.89, 0.18],
      0.027,
      0.027,
      'metal',
      12
    );
  }
  rug(p, k, x, z, w, d) {
    this.b(p, 0xad7953, x, 0.004, z, w, 0.009, d, 0.003);
    return k === 1 && w > d
      ? plane(p, this.rugs[k], x, 0.0102, z, d, w, -hpi, hpi)
      : plane(p, this.rugs[k], x, 0.0102, z, w, d, -hpi);
  }
  cushion(p, x, y, z, w, h, d, color, rx = 0, ry = 0, rz = 0) {
    const q = group(p, x, y, z);
    q.rotation.set(rx, ry, rz, 'YXZ');
    const a = this.b(q, color, 0, 0, 0, w, h, d, Math.min(w, h, d) * 0.44, 'fabric', 3);
    a.scale.set(1, 1.06, 1);
    return q;
  }
  sofa(p, x, z, ry, w, col, back = 0.94) {
    const a = group(p, x, 0, z, ry);
    for (const s of [-1, 1])
      for (const z of [-0.4, 0.4])
        this.b(a, 0x503220, s * (w / 2 - 0.117), 0.09, z, 0.107, 0.18, 0.107, 0.014, 'wood');
    this.b(a, col, 0, 0.238, 0, w, 0.31, 1.065, 0.077, 'fabric', 2);
    this.b(a, col, 0, back * 0.5 + 0.11, -0.408, w, back - 0.16, 0.279, 0.084, 'fabric', 2);
    for (const s of [-1, 1]) {
      this.b(a, col, s * (w / 2 - 0.127), 0.453, 0.055, 0.275, 0.479, 0.992, 0.117, 'fabric', 3);
    }
    const n = w > 2 ? 3 : 1,
      sz = (w - 0.44) / n;
    for (let j = 0; j < n; j++) {
      const cx = (j - (n - 1) / 2) * sz;
      this.b(a, col, cx, 0.424, 0.099, sz - 0.024, 0.2, 0.875, 0.082, 'fabric', 3);
      this.cushion(a, cx, 0.692, -0.216, sz - 0.033, 0.57, 0.252, col, -0.16);
    }
    if (n > 1) {
      this.cushion(a, -0.983, 0.729, 0.088, 0.515, 0.523, 0.262, 0xe79a45, -0.25, -0.45, -0.16);
      this.cushion(a, 0.832, 0.721, 0.007, 0.62, 0.522, 0.24, 0xefdbb7, -0.32, 0.24, 0.28);
      this.cushion(a, 1.032, 0.754, 0.222, 0.43, 0.438, 0.196, 0xb24b35, -0.31, 0.47, 0.04);
    } else this.cushion(a, -0.071, 0.697, 0.04, 0.426, 0.4, 0.21, 0xe1ad62, -0.36, 0.17, 0.31);
    return a;
  }
  table(p, x, z, w, h, d, col = 0xcc8448) {
    const a = group(p, x, 0, z);
    this.b(a, col, 0, h - 0.032, 0, w, 0.064, d, 0.025, 'wood', 2);
    this.b(a, 0x694029, 0, h - 0.076, 0, w - 0.13, 0.045, d - 0.13, 0.009, 'wood');
    for (let i of [-1, 1])
      for (let j of [-1, 1]) {
        let x = i * (w / 2 - 0.097),
          z = j * (d / 2 - 0.094);
        this.b(a, 0x54301e, x, h * 0.5 - 0.046, z, 0.079, h - 0.09, 0.079, 0.012, 'wood');
        this.g.shadow(a, x, z, 0.32, 0.32, 0.014, 0.45);
      }
    return a;
  }
  remote(p) {
    const remote = group(p, course.remote.x, table.h + 0.019, course.remote.z, 0.4);
    this.b(remote, 0x201e26, 0, 0, 0, 0.093, 0.029, 0.221, 0.012);
    this.o(remote, 0xff6554, 0, 0.016, -0.077, 0.015, 0.006, 0.015, 'glow');
    for (let i = -1; i <= 1; i++)
      for (let j = 0; j < 3; j++)
        this.b(remote, 0xb6bbc4, i * 0.026, 0.014, j * 0.032 - 0.011, 0.013, 0.006, 0.016, 0.002);
  }
  tv(p, x, z, rot, base = 0.48, mounted = false) {
    const tv = group(p, x, mounted ? 0.948 : base - 0.485, z, rot);
    if (mounted) tv.scale.setScalar(0.752);
    this.b(tv, 0x181723, 0, 1.297, 0, 2.86, 1.454, 0.13, 0.027, 'tile');
    this.b(tv, 0x242337, 0, 1.308, 0.065, 2.794, 1.38, 0.011, 0.005, 'tile');
    this.aqua = canvasTex(560, 288, (c) => tex.aquarium(c, 0));
    this.lastTvTime = -1;
    this.television = plane(
      tv,
      this.g.material({ tex: this.aqua, type: 'FLAT', emission: 1.31 }),
      0,
      1.308,
      0.073,
      2.794,
      1.38
    );
    this.television.userData.keep = true;
    this.television.visible = false;
    const light = tv.localToWorld(V(0, 1.25, 0.5));
    this.blueLight = this.g.light(light.x, light.y, light.z, 0x4cdeff, 0, 4.66);
    if (!mounted)
      for (let s of [-1, 1]) this.rod(tv, 0x272229, [s * 0.684, 0.584, 0], [s * 0.831, 0.488, 0.167], 0.025);
    this.b(tv, 0xff5f37, 0.82, 0.596, 0.069, 0.028, 0.011, 0.009, 0, 'glow');
  }
  workstation(p) {
    const { x, z, w, h, d } = desk;
    const a = this.table(p, x, z, w, h, d);
    this.b(a, 0x38404f, 0.16, h + 0.006, 0, 1.17, 0.012, 0.54, 0.005, 'fabric');
    this.b(a, 0x1b1b24, 0.02, h + 0.029, 0.016, 0.71, 0.051, 0.263, 0.01);
    for (let j = 0; j < 5; j++)
      for (let i = 0; i < 14; i++)
        this.b(
          a,
          0x666572,
          (i - 6.5) * 0.049 + 0.023,
          h + 0.064,
          (j - 2) * 0.049 + 0.016,
          0.043,
          0.021,
          0.041,
          0.004
        );
    this.o(a, 0x988e88, 0.522, h + 0.029, 0.029, 0.068, 0.037, 0.097);
    const screen = group(a, 1.58, h, 0.017, -hpi);
    this.b(screen, 0x24222d, 0, 0.037, 0, 0.48, 0.062, 0.389, 0.015, 'metal');
    this.b(screen, 0x343343, 0, 0.263, 0, 0.082, 0.4, 0.079, 0.012);
    this.b(screen, 0x171925, 0, 0.54, 0, 0.96, 0.602, 0.066, 0.024, 'tile');
    this.pcOff = tex.monitor();
    this.pcMessage = tex.catKeys();
    this.pc = this.g.material({ tex: this.pcOff, type: 'FLAT', emission: 1.54 });
    plane(screen, this.pc, 0, 0.551, 0.037, 0.92, 0.527);
    this.g.glow(screen, 0x75a6ff, 0, 0.554, 0.098, 1.6, 0.44);
    this.lamp(x + 1.17, h + 0.584, z - 0.031, 0x77aaff, 1.45, 2.39);
    const pile = this.books(a, -1.42, h, -0.032, 3, 0.279);
    furnish(this, a, 'notebook', -1.409, h + pile.userData.height, -0.031, 0.234, 0.032, 0.285, 0.223);
    furnish(this, a, 'succulent', 1.109, h, -0.248, 0.222, 0.306, 0.212, -0.438);
    furnish(this, a, 'notes', -0.938, h, 0.172, 0.473, 0.022, 0.254, 0.142);
  }
  living() {
    const p = this.zone();
    furnish(this, p, 'chester', 2.98, 0.006, -4.05, 3.31, 1.02, 1.116, -hpi);
    furnish(this, p, 'armchair', -2.61, 0.006, -3.06, 1.201, 1.127, 1.119, hpi);
    furnish(this, p, 'pillows1', 2.88, 0.475, -3.127, 0.593, 0.487, 0.209, -hpi);
    this.table(p, table.x, table.z, table.w, table.h, table.d);
    this.books(p, 0.54, 0.39, -4.39, 2, 0.256);
    this.remote(p);
    this.cabinet(p, -4.11, -5.62, hpi, 3.82, 0.48, 0.74, 0x994f2b, 4, 1);
    this.tv(p, -4.22, -5.62, hpi);
    this.cabinet(p, -4.14, -0.17, hpi, 2.16, 0.77, 0.7, 0x996440, 3, 3);
    this.shade(p, -4.06, 0.77, 0.29, 0.47, 0.84);
    this.lamp(-3.74, 1.26, 0.28, warm, 1.63, 3.52);
    this.cabinet(p, 4.84, -4.28, -hpi, 2.29, 0.88, 0.64, 0xb28358);
    this.plant(p, 4.82, 0.88, -3.6, 0.125, 1.15);
    this.books(p, 4.87, 0.88, -4.53, 5);
    this.frame(p, -4.43, 1.84, -0.13, hpi, 1.14, 1.45, 12);
    for (let j = 0; j < 4; j++) {
      this.frame(p, 5.15, 1.818, -4.987 + j * 0.653, -hpi, 0.565, 0.626, j);
    }
    this.pendant(p, 0.44, 2.48, -4.21, 5);
    this.lamp(0.44, 2.28, -4.21, 0xffc684, 2.87, 5.9);
    this.lamp(-0.21, 1.78, -9.68, 0x5e90ff, 3.41, 6.58);
    batch(p);
  }
  gallery() {
    const p = this.zone();
    const a = this.cabinet(p, 7.39, -9.92, 0, 2.97, 0.78, 0.68, 0x965835);
    this.books(a, -1.045, 0.78, 0, 3);
    this.plant(a, 0.94, 0.78, 0, 0.102, 0.93);
    this.cabinet(p, 10.4, -6.04, PI, 1.8, 0.62, 0.46);
    this.frame(p, 7.412, 1.835, -10.23, 0, 2.029, 1.097, 4);
    this.frame(p, 16.35, 1.697, -9.007, -hpi, 1.255, 1.283, 5);
    this.frame(p, 16.35, 1.965, -7.834, -hpi, 0.679, 0.736, 6);
    this.frame(p, 16.35, 1.246, -7.834, -hpi, 0.679, 0.514, 13);
    this.frame(p, 10.23, 1.61, -5.84, PI, 1.07, 1.19, 7);
    this.wallLamp(p, 5.87, 1.73, -10.24, 0);
    this.wallLamp(p, 9.15, 1.73, -10.24, 0);
    this.wallLamp(p, 11.97, 1.73, -10.24, 0);
    this.wallLamp(p, 7.69, 1.67, -5.82, PI);
    this.lamp(13.68, 2.32, -8.04, 0xffd7a1, 2.36, 5.12);
    this.b(p, 0x514039, 13.68, 2.97, -8.04, 0.37, 0.067, 0.37, 0.031, 'metal');
    this.c(p, 0xffdead, 13.68, 2.92, -8.04, 0.132, 0.132, 0.068, 'glow');
    this.shelf(p, 7.8, 0.34, -hpi, 5.8, 2.25, 0.63, 6, 4);
    this.lamp(6.61, 2.36, -0.58, 0xffad6b, 2.25, 4.71);
    batch(p);
  }
  bedroom() {
    const p = this.zone();
    bedFrame(this, p);
    for (let z of [-1.47, 2.05]) {
      this.cabinet(p, 15.07, z, -hpi, 0.77, 0.53, 0.7, 0x96512c, 1, 2);
      this.shade(p, 15.07, 0.53, z, 0.47, 0.82);
      this.lamp(14.77, 1.04, z, warm, 2.15, 4.25);
    }
    this.cabinet(p, 8.82, -2.96, hpi, 3.45, 2.56, 0.94, 0x895533, 4, 1);
    this.cabinet(p, 10.32, -5.21, 0, 1.77, 0.74, 0.62, 0xa66639, 2, 3);
    this.frame(p, 10.21, 1.79, -5.48, 0, 0.91, 1.06, 14);
    this.frame(p, 16.33, 1.85, 0.19, -hpi, 1.53, 1.28, 15);
    this.cushion(p, 10.15, 0.27, -0.19, 0.86, 0.32, 1.84, 0xc68653);
    furnish(this, p, 'notebook', 10.177, 0.433, 0.413, 0.329, 0.038, 0.375, 0.273);
    furnish(this, p, 'library', 10.036, 0.74, -5.28, 0.322, 0.392, 0.287);
    this.b(p, 0x77402e, 10.15, 0.083, -0.19, 0.712, 0.13, 1.72, 0.012, 'wood');
    for (let i of [-1, 1]) {
      const o = group(p, 11.16, 0, -1.72 + i * 0.144, 0.19 * i);
      this.o(o, 0xcca082, 0, 0.037, 0, 0.163, 0.036, 0.08, 'fabric');
      this.o(o, 0xd7af94, 0.069, 0.068, 0, 0.106, 0.062, 0.081, 'fabric');
      this.o(o, 0x996e5a, 0, 0.06, 0, 0.06, 0.026, 0.064, 'fabric');
    }
    this.lamp(13.57, 2.31, -2.77, 0x97b9ff, 1.84, 5.19);
    this.lamp(12.91, 2.68, 2.6, 0xffc780, 1.53, 4.03);
    batch(p);
  }
  study() {
    const p = this.zone();
    this.shelf(p, 15.98, 7.53, -hpi, 4.2, 2.59, 0.78, 4, 5);
    this.shelf(p, 7.68, 4.38, 0, 3.65, 2.28, 0.74, 4, 4);
    this.cabinet(p, 6.92, 10.52, PI, 2.1, 0.72, 0.72, 0x9d6746);
    this.plant(p, 7.6, 0.72, 10.45, 0.122, 0.84);
    this.shade(p, 6.37, 0.72, 10.51, 0.53, 0.92);
    this.lamp(6.31, 1.32, 10.21, warm, 1.71, 3.9);
    this.workstation(p);
    furnish(this, p, 'settee', 8.32, 0.009, 6.08, 1.658, 0.866, 1.037);

    const chair = group(p, 15.265, 0, 5.938, 0.44);
    this.c(chair, 0x292632, 0, 0.243, 0, 0.052, 0.071, 0.476, 'metal');
    this.cushion(chair, 0, 0.52, 0, 0.72, 0.155, 0.696, 0x454250);
    this.cushion(chair, 0, 0.848, 0.281, 0.711, 0.659, 0.163, 0x47424e, 0.16);
    for (let i = 0; i < 5; i++) {
      const u = (i * TAU) / 5,
        dx = 0.312 * sin(u),
        dz = 0.312 * cos(u);
      this.rod(chair, 0x292632, [0, 0.122, 0], [dx, 0.072, dz], 0.031, 0.025, 'metal');
      this.o(chair, 0x292632, dx, 0.046, dz, 0.043, 0.049, 0.043);
    }
    this.pendant(p, 11.36, 2.43, 8.22);
    this.lamp(11.36, 2.33, 8.22, 0xffb16b, 2.61, 5.3);
    this.lamp(10.52, 1.86, 10.51, 0x7cb0ff, 2.65, 5.1);
    batch(p);
  }
  kitchen() {
    const p = this.zone();
    const a = this.table(p, -2.66, 6.24, 1.56, 0.78, 2.21);
    this.b(a, 0xdba462, 0, 0.785, 0, 0.57, 0.013, 2.22, 0, 'fabric');
    for (let s of [-1, 1]) {
      const ch = group(p, -2.67 + s * 1.04, 0, 6.13, s * hpi);
      this.b(ch, 0xa9693f, 0, 0.46, 0, 0.57, 0.107, 0.61, 0.046, 'wood');
      for (let i of [-1, 1])
        for (let j of [-1, 1])
          this.b(ch, 0x684329, i * 0.233, 0.25, j * 0.233, 0.049, 0.49, 0.054, 0.009, 'wood');
      this.b(ch, 0x8f5231, 0, 0.689, 0.265, 0.614, 0.51, 0.086, 0.027, 'wood');
    }
    furnish(this, p, 'wicker', -2.431, 0.791, 5.677, 0.486, 0.116, 0.357, 0.373);
    furnish(this, p, 'apple', -2.517, 0.84, 5.671, 0.167, 0.153, 0.168);
    furnish(this, p, 'apple', -2.314, 0.84, 5.707, 0.161, 0.147, 0.162);
    this.cabinet(p, -2.44, 10.53, PI, 4.22, 0.9, 0.76, 0x477072, 6, 2);
    this.b(p, 0xede0c9, -2.44, 0.903, 10.53, 4.25, 0.088, 0.807, 0.014, 'tile');
    for (let i = 0; i < 6; i++) {
      this.b(p, 0x577579, -4.126 + i * 0.669, 2.216, 10.57, 0.652, 0.78, 0.52, 0.022);
      this.b(p, 0xd8ad6c, -4.126 + i * 0.669, 1.952, 10.29, 0.124, 0.018, 0.055, 0.006, 'metal');
    }
    this.b(p, 0x373843, -3.91, 1.164, 10.51, 0.737, 0.428, 0.485, 0.033, 'metal');
    this.b(p, 0x161522, -3.964, 1.166, 10.26, 0.533, 0.292, 0.013, 0.006, 'tile');
    furnish(this, p, 'teapot', -2.958, 0.951, 10.512, 0.224, 0.201, 0.327, 0.951);
    furnish(this, p, 'cup', -2.564, 0.951, 10.43, 0.136, 0.091, 0.177, 0.482);
    furnish(this, p, 'succulent', -0.694, 0.951, 10.592, 0.296, 0.337, 0.307);
    this.b(p, 0xd0caba, 0.55, 1.09, 10.4, 1.05, 2.18, 0.96, 0.08, 'tile', 2);
    this.b(p, 0x4c4447, 0.55, 1.343, 9.92, 0.981, 0.035, 0.035, 0.014);
    for (let i of [1, 1.656]) this.b(p, 0x736867, 0.199, i, 9.872, 0.037, 0.318, 0.092, 0.013, 'metal');
    for (let j = 0; j < 4; j++)
      this.b(
        p,
        pick(this.r, this.bookColors),
        0.41 + 0.127 * j,
        1.78 + 0.14 * (j % 2),
        9.91,
        0.115,
        0.186,
        0.017
      ).rotation.z = this.r(-0.31, 0.24);
    this.cabinet(p, 4.86, 4.15, -hpi, 3.28, 0.85, 0.64, 0x855437, 4, 3);
    this.plant(p, 4.819, 0.85, 3.04, 0.16, 0.88);
    this.books(p, 4.824, 0.85, 5.21, 3);
    this.frame(p, 5.17, 1.924, 4.13, -hpi, 1.28, 1.33, 8);
    this.frame(p, 3.641, 1.66, 1.66, 0, 0.903, 1.2, 10);
    this.frame(p, -4.43, 1.81, 5.53, hpi, 1.06, 1.35, 9);
    this.wallLamp(p, 2.86, 1.65, 10.85, PI);
    this.pendant(p, -2.67, 2.21, 6.24, 1);
    this.lamp(-2.63, 2.1, 6.14, 0xffab55, 2.83, 4.76);
    this.lamp(0.16, 2.76, 4.79, 0xffd08b, 4.28, 6.36);
    this.lamp(-0.15, 2.32, 1.25, 0xffba6e, 2.06, 4.58);
    this.lamp(3.73, 2.4, 8.01, 0xffbc7b, 1.85, 4.9);
    batch(p);
  }
  install() {
    const g = this.g,
      p = this.zone();
    for (let [x, z, r] of pots)
      this.plant(p, x, 0, z, r, this.r(0.87, 1.28), pick(this.r, [0x985337, 0x92684c, 0xd69e62, 0xd5c4a2]));
    for (let [x, z] of standLamps) {
      this.shade(p, x, 0, z, 1.45);
      this.lamp(x, 1.44, z, 0xffaf5c, 2.64, 4.62);
    }
    for (const b of hazards) {
      let { x, z, h, w, d, kind } = b;
      const a = group(p, x, 0, z, this.r(-0.061, 0.061));
      if (decorateObstacle(this, a, b)) continue;
      if (kind === 'box') {
        furnish(this, a, 'parcel', 0, 0.004, 0, d, h, w, hpi);
        if ((Math.floor(Math.abs(x + z) * 4) + mapId) % 3 === 1) continue;
        this.b(a, 0xb38a52, 0, h * 0.5, 0, w * 0.098, h + 0.005, d + 0.006, 0, 'tile');
        this.b(a, 0xf7ddae, w * 0.262, h * 0.54, d * 0.5, w * 0.29, h * 0.44, 0.01, 0.005);
        this.b(a, 0x72472b, w * 0.261, h * 0.615, d * 0.5 + 0.008, w * 0.181, 0.014, 0.012);
        for (let j = 0; j < 10; j++) {
          this.b(
            a,
            0x563019,
            w * (0.166 + j * 0.021),
            h * 0.48,
            d * 0.5 + 0.009,
            this.r(0.004, 0.016),
            h * 0.14,
            0.014
          );
        }
        for (let j = 0; j < 3; j++)
          this.b(a, 0x7e4b24, -w * 0.33, h * (0.7 - 0.126 * j), d * 0.5 + 0.01, w * 0.191, 0.022, 0.011);
      } else if (kind === 'books') {
        const n = Math.max(3, Math.round(h / 0.052));
        const pile = this.books(a, 0, 0, 0, n, d * 0.769);
        pile.scale.set((w / d) * 1.051, (h - 0.037) / pile.userData.height, 0.907);
        furnish(this, a, 'notebook', 0.012, h - 0.037, 0.011, w * 0.581, 0.037, d * 0.863, 0.194);
      } else if (kind === 'basket') {
        furnish(this, a, mapId === 1 ? 'weave' : 'wicker', 0, 0, 0, w, h, d, 0.017);
        if (mapId === 3) {
          furnish(this, a, 'soccer', -0.113, h - 0.147, 0.025, 0.337, 0.336, 0.341);
          furnish(this, a, 'gridiron', 0.146, h - 0.112, -0.128, 0.311, 0.197, 0.199, 0.522);
        } else if (x < 0) {
          this.cushion(a, 0, h - 0.027, -0.05, w * 0.828, 0.137, d * 0.74, 0xbfaf9e, 0.086, 0.018, 0.06);
        }
      } else {
        this.cushion(a, 0, h * 0.5, 0, w, h, d, 0xdb9347, 0.044, 0.063, 0.07);
        this.o(a, 0x864526, 0, h + 0.002, 0, 0.032, 0.009, 0.032);
      }
    }
    batch(p);
    const line = (this.startLine = this.zone());
    const start = g.material({ tex: tex.checker(), type: 'FLAT', emission: 1.21 });
    start.polygonOffset = true;
    start.polygonOffsetFactor = -1;
    start.polygonOffsetUnits = -1;
    plane(line, start, 0, 0.0008, lineZ, 4.65, 0.176, -hpi);
    for (let s of [-1, 1]) {
      this.b(line, 0xffb434, 0, 0.00045, lineZ + s * 0.127, 4.65, 0.001, 0.012, 0, 'glow');
      g.glow(line, 0xffb344, s * 2.306, 0.024, lineZ, 0.56, 0.51);
    }
    batch(line);
    this.vacuumModels = vacuumRoutes.map(() => {
      const a = this.zone();
      this.c(a, 0x23222b, 0, 0.081, 0, 0.326, 0.306, 0.146, 'metal', 36);
      this.c(a, 0xc0c1c4, 0, 0.16, 0, 0.315, 0.325, 0.061, 'tile', 36);
      this.c(a, 0x565660, 0, 0.207, 0.092, 0.112, 0.112, 0.055, 'metal', 24);
      this.c(a, 0xef724a, 0, 0.236, 0.092, 0.094, 0.094, 0.011);
      this.b(a, 0x86fff7, 0, 0.196, -0.149, 0.118, 0.009, 0.03, 0.004, 'glow');
      g.shadow(a, 0, 0, 1.02, 1.02, 0.016, 0.79);
      return batch(a);
    });
  }
  screens(game, t) {
    this.startLine.visible = game.mode === 'race';
    this.rotors.forEach((rotor, i) => (rotor.rotation.y = -(1.09 + 0.3 * i) * t));
    this.pc.uniforms.surfaceTex.value = game.display === 'cat' ? this.pcMessage : this.pcOff;
    this.television.visible = game.tv;
    this.g.uniforms.lightColors.value[this.blueLight]
      .set(0.31, 0.87, 1)
      .multiplyScalar(game.tv ? 3.65 + sin(t) * 0.48 : 0);
    if (game.tv && (t - this.lastTvTime > 0.066 || this.lastTvTime > t)) {
      this.lastTvTime = t;
      tex.aquarium(this.aqua.image.getContext('2d'), t);
      this.aqua.needsUpdate = true;
    }
  }
  robots(pts) {
    pts.forEach((pt, i) => {
      const q = this.vacuumModels[i];
      q.position.set(pt.x, 0, pt.z);
      q.rotation.y = pt.angle;
    });
  }
}
