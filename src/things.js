import * as T from 'three';
import { group, batch, mesh, plane } from './mesh.js';
import { canvasTex, V } from './graphics.js';
import { clamp, PI, TAU, sin, cos, rng, pick } from './math.js';
import { track, trackLength, breakables, floorAt } from './level.js';

function propModel(d, kind) {
  const a = group();
  if (kind === 'tissue') {
    d.b(a, 0xdb642c, 0, 0.088, 0, 0.381, 0.178, 0.222, 0.014);
    d.b(a, 0xe9a341, 0, 0.031, 0, 0.384, 0.045, 0.225, 0.007);
    d.b(a, 0xfde9c7, 0, 0.117, 0.112, 0.167, 0.055, 0.008, 0.004);
    d.o(a, 0x663c2c, 0, 0.179, 0, 0.129, 0.006, 0.046);
    const tissue = d.b(a, 0xfff4e8, 0, 0.224, 0.008, 0.154, 0.105, 0.011, 0.004);
    tissue.rotation.set(0.11, -0.22, 0.09);
    d.b(a, 0xfff1d7, -0.046, 0.265, -0.015, 0.117, 0.066, 0.01, 0.004).rotation.set(-0.53, 0, 0.34);
  } else if (kind === 'vase') {
    d.lathe(
      a,
      0x80c0b6,
      0,
      0,
      0,
      [
        [0.081, 0.002],
        [0.097, 0.017],
        [0.145, 0.113],
        [0.148, 0.204],
        [0.131, 0.269],
        [0.068, 0.351],
        [0.066, 0.438],
        [0.079, 0.456],
        [0.063, 0.459],
        [0.052, 0.418],
      ],
      'tile'
    );
    d.c(a, 0x23504f, 0, 0.417, 0, 0.057, 0.057, 0.005);
    d.c(a, 0xe9b963, 0, 0.441, 0, 0.072, 0.068, 0.024, 'metal');
    for (let i of [0, 1]) d.c(a, 0xf2e4b7, 0, 0.167 + 0.039 * i, 0, 0.15, 0.15, 0.021);
    for (let i = 0; i < 5; i++) {
      const x = 0.131 * cos(i * 4.784),
        z = 0.113 * sin(i * 4.784),
        y = 0.57 + 0.086 * sin(i * 2.21);
      d.rod(a, 0x619450, [0, 0.425, 0], [x, y, z], 0.006);
      for (let k = 0; k < 5; k++)
        d.o(
          a,
          i % 2 ? 0xff9a62 : 0xffefc1,
          x + 0.031 * cos((k * TAU) / 5),
          y + 0.021 * sin((k * TAU) / 5),
          z + 0.023 * sin((k * TAU) / 5),
          0.025,
          0.023,
          0.026,
          'plain',
          8
        );
      d.o(a, 0xe88f30, x, y, z, 0.025, 0.028, 0.024, 'plain', 8);
    }
  } else if (kind === 'mug') {
    d.lathe(
      a,
      0xf1cc86,
      0,
      0,
      0,
      [
        [0.058, 0],
        [0.086, 0.023],
        [0.099, 0.199],
        [0.087, 0.202],
        [0.08, 0.065],
      ],
      'tile'
    );
    d.c(a, 0x694231, 0, 0.153, 0, 0.086, 0.082, 0.015);
    d.tube(
      a,
      0xf8d99f,
      [
        [0.087, 0.168, 0],
        [0.142, 0.17, 0],
        [0.15, 0.094, 0],
        [0.074, 0.047, 0],
      ],
      0.015
    );
    d.c(a, 0xeb7646, 0, 0.1, 0, 0.096, 0.094, 0.037);
  } else if (kind === 'tin') {
    d.c(a, 0xc34932, 0, 0.084, 0, 0.109, 0.105, 0.157, 'tile');
    for (let y of [0.012, 0.161]) d.c(a, 0xedc895, 0, y, 0, 0.113, 0.113, 0.017, 'metal');
    d.o(a, 0xfdf1c6, 0, 0.09, 0.094, 0.073, 0.052, 0.024);
    d.o(a, 0x9e6142, 0, 0.09, 0.117, 0.029, 0.023, 0.005);
    d.o(a, 0x8b7660, 0.017, 0.176, 0, 0.041, 0.012, 0.024, 'metal');
  } else {
    for (let j = 0; j < 4; j++) {
      d.lathe(
        a,
        j % 2 === 0 ? 0xd8e2df : 0xf0deba,
        0.018 * sin(j * 2.9),
        0.03 * j,
        0.018 * cos(j * 2.91),
        [
          [0.096, 0],
          [0.147, 0.02],
          [0.2, 0.057],
          [0.19, 0.064],
          [0.121, 0.032],
          [0.002, 0.022],
        ],
        'tile'
      );
      d.c(a, 0xbe684a, 0, 0.064 + 0.03 * j, 0, 0.207, 0.204, 0.008);
    }
  }
  return batch(a);
}
function fishModel(d) {
  const a = group();
  d.o(a, 0xffb71a, 0, 0, 0, 0.116, 0.061, 0.036, 'metal', 14);
  d.c(a, 0xffbd25, -0.117, 0, 0, 0.066, 0.017, 0.087, 'metal', 3).rotation.z = PI * 0.5;
  for (let s of [-1, 1]) d.o(a, 0x6f341a, 0.054, 0.015, s * 0.032, 0.009, 0.009, 0.006, 'plain', 8);
  d.o(a, 0xffed94, 0, 0.026, 0.026, 0.034, 0.009, 0.009, 'glow', 8);
  d.o(a, 0xffdf6c, -0.02, -0.044, 0.01, 0.023, 0.024, 0.008, 'plain', 8);
  return batch(a);
}
function marks(d) {
  return canvasTex(256, 256, (c, w, h) => {
    c.strokeStyle = '#ffe09a';
    c.lineWidth = 19;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(54, 157);
    c.lineTo(128, 82);
    c.lineTo(202, 157);
    c.stroke();
    c.beginPath();
    c.moveTo(54, 226);
    c.lineTo(128, 151);
    c.lineTo(202, 226);
    c.stroke();
  });
}

export class Things {
  constructor(d) {
    this.d = d;
    this.g = d.g;
    this.root = group(d.g.scene);
    this.propsGroup = group(this.root);
    this.treatGroup = group(this.root);
    this.r = rng(7022);
    this.samples = {};
    this.props = breakables.map((p, i) => {
      if (!this.samples[p.kind]) this.samples[p.kind] = propModel(d, p.kind);
      const q = group();
      q.add(this.samples[p.kind].clone());
      q.position.set(p.x, p.y + 0.013, p.z);
      q.rotation.y = this.r(-0.64, 0.68);
      d.g.shadow(q, 0, 0, 0.601, 0.521, 0.005, 0.64);
      this.propsGroup.add(q);
      return q;
    });
    this.gold = fishModel(d);
    this.fishes = [];
    this.marks = group(this.root);
    const decalMat = d.g.material({
      tex: marks(d),
      opacity: 0.79,
      type: 'FLAT',
      emission: 1.48,
      transparent: true,
      depthWrite: false,
    });
    for (let s of [11.45, 14.18, 23.13, 25.81, 39.17, 43.57, 51.58]) {
      const q = track(s, 0);
      plane(this.marks, decalMat, q.x, 0.024, q.z, 0.736, 0.842, -PI * 0.5, q.yaw);
    }
    this.shards = [];
    // Fragments are pooled so a long free-roam session stays bounded.
    for (let i = 0; i < 145; i++) {
      let q = group(this.root);
      if (i < 40) {
        const paper = new T.PlaneGeometry(0.098, 0.142, 4, 5);
        const a = paper.attributes.position;
        for (let j = 0; j < a.count; j++) a.setZ(j, 0.018 * sin(a.getX(j) * 53 + i) * cos(a.getY(j) * 35));
        paper.computeVertexNormals();
        d.obj(mesh(q, paper, d.vmat.leaf), i % 3 ? 0xfff4e0 : 0xffffff);
      } else if (i < 70) {
        if (i % 3 === 0) {
          d.rod(q, 0x57824a, [-0.091, -0.02, 0], [0.041, 0.01, 0.002], 0.005);
          d.o(q, 0x759750, -0.038, 0, 0.008, 0.038, 0.008, 0.016);
          for (let k = 0; k < 5; k++)
            d.o(
              q,
              i % 2 ? 0xff9063 : 0xf8ce6d,
              0.047 + 0.031 * cos((k * TAU) / 5),
              0.019,
              0.023 * sin((k * TAU) / 5),
              0.029,
              0.018,
              0.022,
              'plain',
              8
            );
        } else d.o(q, i % 2 ? 0xff9453 : 0xffdf6c, 0, 0, 0, 0.034, 0.01, 0.024, 'plain', 7);
      } else if (i < 132) {
        d.c(
          q,
          pick(this.r, [0xffe1ab, 0xf3f1dc, 0x80bcbc, 0xe1bd92]),
          0,
          0,
          0,
          this.r(0.033, 0.099),
          0.028,
          0.019,
          'tile',
          3
        );
      } else d.o(q, 0x6b3820, 0, 0, 0, 0.022, 0.038, 0.02, 'tile', 8);
      batch(q);
      q.visible = false;
      this.shards.push({ q, active: false });
    }
    const spill = canvasTex(256, 256, (c, w, h) => {
      for (let i = 0; i < 36; i++) {
        const a = i * 2.388,
          near = i < 18,
          dist = near ? this.r(0, 53) : this.r(79, 120),
          r = near ? this.r(28, 53) : this.r(2, 7);
        c.fillStyle = '#743a1e';
        c.beginPath();
        c.ellipse(127 + dist * cos(a), 127 + dist * sin(a), r * 0.9, r, 0.12, 0, TAU);
        c.fill();
      }
      c.fillStyle = '#df9062';
      c.beginPath();
      c.ellipse(75, 143, 14, 3, -1.2, 0, TAU);
      c.fill();
    });
    const material = d.g.material({
      tex: spill,
      opacity: 0.82,
      transparent: true,
      depthWrite: false,
      gloss: 0.82,
    });
    this.puddles = breakables
      .filter((b) => b.kind === 'mug')
      .map((b) => {
        const q = plane(
          this.root,
          material,
          b.x,
          b.y + 0.018,
          b.z,
          0.791,
          0.705,
          -PI * 0.5,
          this.r(-1.1, 0.83)
        );
        q.visible = false;
        return { b, q, t: 0 };
      });
    this.effects = group(this.g.scene);
    this.particles = [];
    const sparkle = canvasTex(64, 64, (c, w, h) => {
      c.fillStyle = '#fff7bf';
      c.beginPath();
      c.moveTo(32, 1);
      c.quadraticCurveTo(33, 30, 60, 32);
      c.quadraticCurveTo(33, 34, 32, 63);
      c.quadraticCurveTo(31, 34, 4, 32);
      c.quadraticCurveTo(31, 30, 32, 1);
      c.fill();
    });
    const sparkleMat = new T.SpriteMaterial({
      map: sparkle,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      color: 0xffcb59,
    });
    for (let j = 0; j < 52; j++) {
      const sp = new T.Sprite(sparkleMat);
      this.effects.add(sp);
      sp.visible = false;
      this.particles.push({ sp, t: 0 });
    }
    this.cursor = 0;
    this.cursors = [0, 0, 0, 0];
    this.dust();
  }
  dust() {
    const pts = [];
    for (let j = 0; j < 563; j++) pts.push(this.r(-4, 16), this.r(0.1, 2.85), this.r(-10, 10));
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
    this.motes = new T.Points(
      geo,
      new T.PointsMaterial({
        size: 0.049,
        map: this.g.glowTexture,
        transparent: true,
        opacity: 0.57,
        depthWrite: false,
        color: 0xffc484,
        blending: T.AdditiveBlending,
      })
    );
    this.g.scene.add(this.motes);
  }
  reset(game) {
    this.r = rng(9331);
    this.cursor = 0;
    this.cursors.fill(0);
    this.treatGroup.visible = game.mode !== 'menu';
    this.marks.visible = game.mode === 'race';
    this.puddles.forEach((a) => {
      a.t = 0;
      a.q.visible = false;
    });
    for (let s of this.shards) {
      s.active = false;
      s.q.visible = false;
    }
    for (let p of this.particles) {
      p.t = 0;
      p.sp.visible = false;
    }
    for (let f of this.fishes) f.visible = false;
    for (let i = 0; i < game.fish.length; i++) {
      if (!this.fishes[i]) {
        const q = this.gold.clone();
        this.g.glow(q, 0xffb414, 0, 0, 0, 0.69, 0.71);
        this.treatGroup.add(q);
        this.fishes[i] = q;
      }
      let f = game.fish[i],
        q = this.fishes[i];
      q.visible = true;
      q.position.set(f.x, f.y, f.z);
    }
    this.props.forEach((q, i) => (q.visible = game.mode !== 'menu' || breakables[i].z < -0.83));
  }
  burst(p, n = 9) {
    for (let j = 0; j < n; j++) {
      const a = this.particles[this.cursor++ % this.particles.length];
      a.sp.visible = true;
      a.t = this.r(0.22, 0.56);
      a.sp.position.set(p.x, (p.y || 0) + 0.155, p.z);
      a.v = V(this.r(-0.81, 0.81), this.r(0.52, 1.73), this.r(-0.87, 0.87));
      a.sz = this.r(0.08, 0.188);
    }
  }
  destroy(b, angle) {
    const { kind, id } = b;
    this.props[id].visible = false;
    if (kind === 'tin') return;
    const k = kind === 'tissue' ? 0 : 2;
    this.scatter(b, angle, k, k === 0 ? 16 : kind === 'plates' ? 24 : 15);
    if (kind === 'vase') this.scatter(b, angle, 1, 12);
    if (kind === 'mug') {
      this.scatter(b, angle, 3, 11);
      this.puddles.find((a) => a.b.id === id).t = 1.97;
    }
  }
  scatter({ x, y, z }, angle, k, n) {
    const start = [0, 40, 70, 132][k],
      count = [40, 30, 62, 13][k];
    for (let i = 0; i < n; i++) {
      let piece = this.shards[start + (this.cursors[k]++ % count)];
      const s = this.r(0.67, 1.36);
      piece.active = true;
      piece.q.visible = true;
      piece.q.position.set(
        x + this.r(-0.11, 0.11),
        y + this.r(0.06, 0.26) + (k === 1 ? 0.31 : 0),
        z + this.r(-0.11, 0.11)
      );
      piece.q.rotation.set(this.r(-PI, PI), this.r(-PI, PI), this.r(-PI, PI));
      piece.size = s;
      piece.kind = k;
      piece.rest = 0;
      piece.phase = this.r(0, TAU);
      piece.v = V(
        this.r(-1.51, 1.51) - sin(angle) * 1.5,
        this.r(0.9, 3.74),
        this.r(-1.53, 1.53) - cos(angle) * 1.5
      );
      piece.spin = V(this.r(-9, 9), this.r(-9, 9), this.r(-9, 9));
      piece.life = this.r(1.77, 4);
      piece.q.scale.setScalar(s);
    }
  }
  update(game, t, dt, front = false) {
    const menu = game.mode === 'menu';
    this.motes.position.y = 0.113 * sin(t * 0.46);
    this.motes.position.x = 0.166 * cos(t * 0.361);
    if (menu) return;
    const cam = this.g.camera;
    for (let i = 0; i < game.fish.length; i++) {
      const f = game.fish[i],
        q = this.fishes[i];
      const ahead =
        f.s === undefined ? 1 : (f.s - game.player.s + (game.lap - 1) * trackLength) * (front ? -1 : 1);
      const d = Math.hypot(f.x - cam.position.x, f.z - cam.position.z);
      q.visible =
        !f.taken &&
        d > 0.71 &&
        d < 10.78 &&
        ahead > -0.24 &&
        ahead < 12.3 &&
        game.phase !== 'inspect' &&
        game.phase !== 'result';
      if (q.visible) {
        q.rotation.set(
          0,
          Math.atan2(cam.position.x - f.x, cam.position.z - f.z) + 0.48 * sin(t * 3 + i),
          0.11 * sin(t * 3.47 + i * 1.01)
        );
        q.position.y = f.y + 0.045 * sin(t * 3.1 + i);
      }
    }
    this.props.forEach((obj, i) => {
      const b = game.props[i];
      obj.visible = !b.broken && Math.hypot(cam.position.x - b.x, cam.position.z - b.z) < 12;
      if (b.kind === 'tin') {
        const can = b.broken && game.rolling.find((v) => v.id === b.id);
        if (can) {
          obj.visible = true;
          obj.position.set(can.x, can.y, can.z);
          const q = obj.children[0];
          q.position.set(-0.084, 0, 0);
          q.rotation.set(can.spin, 0, -PI * 0.5, 'XYZ');
          obj.rotation.y = can.angle;
          obj.children[1].visible = false;
          obj.scale.setScalar(clamp(can.life * 2));
        } else if (!b.broken) {
          const q = obj.children[0];
          q.position.set(0, 0, 0);
          q.rotation.set(0, 0, 0);
          obj.children[1].visible = true;
          obj.position.set(b.x, b.y + 0.013, b.z);
          obj.scale.setScalar(1);
        }
      }
    });
    for (const a of this.puddles) {
      a.t = Math.max(0, a.t - dt);
      a.q.visible = a.t > 0;
      if (a.t > 0) a.q.scale.setScalar(clamp((1.97 - a.t) * 3.5) * clamp(a.t * 1.3));
    }
    for (let s of this.shards) {
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        s.q.visible = false;
        continue;
      }
      const pos = s.q.position,
        rot = s.q.rotation;
      s.v.y -= (s.kind === 0 ? 5.36 : 11.86) * dt;
      if (s.kind === 0) {
        s.v.x += (cos(s.phase + t * 8) * 2.25 - 0.91 * s.v.x) * dt;
        s.v.z += (sin(s.phase + t * 7) * 2.25 - 0.91 * s.v.z) * dt;
        s.v.y = Math.max(s.v.y, -0.86);
      }
      pos.addScaledVector(s.v, dt);
      const base = floorAt(pos, pos.y + 0.078) + 0.028;
      if (pos.y < base) {
        pos.y = base;
        s.v.y = Math.abs(s.v.y) * 0.323;
        s.v.x *= 0.72;
        s.v.z *= 0.72;
        s.spin.multiplyScalar(0.71);
        if (s.kind === 0) {
          rot.x += (-PI * 0.5 - rot.x) * clamp(dt * 18);
          rot.y *= 0.72;
        }
      }
      rot.x += s.spin.x * dt;
      rot.y += s.spin.y * dt;
      rot.z += s.spin.z * dt;
      s.q.scale.setScalar(s.size * clamp(s.life * 2.71));
    }
    for (let p of this.particles)
      if (p.t > 0) {
        p.t -= dt;
        p.v.y -= 1.96 * dt;
        p.sp.position.addScaledVector(p.v, dt);
        p.sp.scale.setScalar(p.sz * clamp(p.t * 4));
        p.sp.visible = p.t > 0;
      }
  }
}
