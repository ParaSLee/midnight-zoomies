import * as T from 'three';
import { Body } from 'cannon-es';
import { propModel, pencil, stationery } from './props.js';
import { group, batch, mesh, plane } from './mesh.js';
import { resolve } from './navigation.js';
import { solids, trackMarkers, bounds } from './level.js';
import { canvasTex, V } from './graphics.js';
import { clamp, PI, TAU, sin, cos, rng, pick } from './math.js';
import { track, trackLength, breakables, floorAt } from './level.js';

const aimRotation = new T.Quaternion();

// A curved chip with an irregular rim, an inside glaze and exposed edges.
// All chips and droplets are allocated up front and recycled.
function chip(random) {
  const radius = random(0.029, 0.078);
  const count = Math.floor(random(4, 7));
  const pos = [],
    index = [];
  for (let i = 0; i < count; i++) {
    const a = (TAU * (i + random(-0.28, 0.28))) / count;
    const x = cos(a) * radius * random(0.71, 1.14);
    const z = sin(a) * radius * random(0.45, 0.88);
    const y = x * x * 3;
    pos.push(x, y, z, x, y + 0.008, z);
    const j = i * 2,
      k = (j + 2) % (count * 2);
    index.push(j, j + 1, k, k, j + 1, k + 1);
    if (i > 0 && i < count - 1) index.push(0, j, k, 1, k + 1, j + 1);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  const broken = geo.toNonIndexed();
  broken.computeVertexNormals();
  broken.setAttribute(
    'uv',
    new T.Float32BufferAttribute(new Float32Array(broken.attributes.position.count * 2), 2)
  );
  geo.dispose();
  return broken;
}
function fishModel(d) {
  // A small stamped brass tag with a rolled rim, a forked tail and engraved gills.
  const a = group();
  const shape = new T.Shape();
  shape.moveTo(0.115, 0.002);
  shape.bezierCurveTo(0.082, 0.055, 0.01, 0.078, -0.084, 0.014);
  shape.lineTo(-0.146, 0.054);
  shape.quadraticCurveTo(-0.12, 0, -0.146, -0.054);
  shape.lineTo(-0.084, -0.014);
  shape.bezierCurveTo(0.003, -0.069, 0.079, -0.059, 0.115, 0.002);
  const stamp = new T.ExtrudeGeometry(shape, {
    depth: 0.019,
    curveSegments: 7,
    bevelThickness: 0.009,
    bevelSize: 0.007,
    bevelSegments: 2,
    steps: 1,
  });
  stamp.translate(0, 0, -0.0095);
  d.obj(mesh(a, stamp, d.vmat.metal), 0xf7b344);
  for (const side of [-1, 1]) {
    const z = 0.0188 * side;
    d.o(a, 0x75451d, 0.064, 0.013, z, 0.009, 0.009, 0.002, 'metal', 6);
    d.tube(
      a,
      0xac6a23,
      [
        [0.046, 0.042, z],
        [0.025, 0.008, z],
        [0.044, -0.037, z],
      ],
      0.0027,
      'metal',
      4,
      6
    );
    d.tube(
      a,
      0xffe7a5,
      [
        [-0.055, 0.024, z],
        [-0.005, 0.043, z],
        [0.036, 0.043, z],
      ],
      0.0021,
      'metal',
      4,
      6
    );
    for (let j = 0; j < 2; j++) {
      const x = j * -0.026;
      d.tube(
        a,
        0xd38926,
        [
          [x, 0.021, z],
          [x - 0.014, 0, z],
          [x, -0.021, z],
        ],
        0.002,
        'metal',
        3,
        5
      );
    }
  }
  return batch(a);
}
function marks() {
  return canvasTex(256, 256, (c) => {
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
    this.contactShadows = [];
    this.props = breakables.map((p, i) => {
      const variant = ['tin', 'mug', 'vase', 'tissue'].includes(p.kind) ? (i + Math.floor(i / 7)) % 3 : 0;
      const source = (this.samples[p.kind + variant] ??= propModel(d, p.kind, variant));
      const q = group();
      q.add(source.clone());
      if (p.kind === 'pencils') stationery(d, q);
      q.position.set(p.x, p.y + 0.013, p.z);
      q.rotation.y = this.r(-0.64, 0.68);
      this.contactShadows.push(d.g.shadow(this.propsGroup, p.x, p.z, 0.586, 0.49, p.y + 0.012, 0.64));
      this.propsGroup.add(q);
      return q;
    });
    this.gold = fishModel(d);
    this.snack = this.gold.clone();
    this.snack.visible = false;
    this.snack.scale.setScalar(0.81);
    this.g.glow(this.snack, 0xffc959, 0, 0, 0, 0.53, 0.57);
    this.treatGroup.add(this.snack);
    this.fishes = [];
    this.marks = group(this.root);
    const decalMat = d.g.material({
      tex: marks(),
      opacity: 0.57,
      type: 'FLAT',
      emission: 1.13,
      transparent: true,
      depthWrite: false,
    });
    for (let s of trackMarkers()) {
      const q = track(s, 0);
      plane(this.marks, decalMat, q.x, 0.024, q.z, 0.547, 0.62, -PI * 0.5, q.yaw);
    }
    this.shards = [];
    // Fragments are pooled so a long free-roam session stays bounded.
    for (let i = 0; i < 165; i++) {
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
        const shard = mesh(q, chip(this.r), d.vmat.tile);
        d.obj(shard, pick(this.r, [0xffe1ab, 0xf3f1dc, 0x80bcbc, 0xe1bd92]));
      } else if (i >= 145) pencil(d, q, i);
      else d.o(q, 0x6b3820, 0, 0, 0, 0.022, 0.038, 0.02, 'tile', 8);
      batch(q);
      q.visible = false;
      this.shards.push({ q, active: false });
    }
    const spill = canvasTex(256, 256, (c) => {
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
      .filter((b) => b.kind === 'mug' || b.kind === 'cup')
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
    const sparkle = canvasTex(64, 64, (c) => {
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
    this.cursors = [0, 0, 0, 0, 0];
    this.dust();
  }
  dust() {
    const pts = [];
    const { xmin, xmax, zmin, zmax } = bounds;
    for (let j = 0; j < (xmax - xmin) * (zmax - zmin) * 1.22; j++)
      pts.push(this.r(xmin, xmax), this.r(0.1, 2.85), this.r(zmin, zmax));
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
        q.scale.setScalar(0.784);
        this.g.glow(q, 0xffc653, 0, 0, 0, 0.524, 0.442);
        this.treatGroup.add(q);
        this.fishes[i] = q;
      }
      let f = game.fish[i],
        q = this.fishes[i];
      q.visible = true;
      q.position.set(f.x, f.y, f.z);
    }
    this.placeProps(game, true);
  }
  burst(p, n = 9) {
    for (let j = 0; j < n; j++) {
      const a = this.particles[this.cursor++ % this.particles.length];
      a.sp.visible = true;
      a.t = this.r(0.18, 0.347);
      a.sp.position.set(p.x, (p.y || 0) + 0.066, p.z);
      a.v = V(this.r(-0.81, 0.81), this.r(0.52, 1.73), this.r(-0.87, 0.87));
      a.sz = this.r(0.031, 0.093);
    }
  }
  placeProps(game, reset = false) {
    const camera = this.g.camera.position;
    for (let i = 0; i < this.props.length; i++) {
      const q = this.props[i],
        b = game.props[i],
        shadow = this.contactShadows[i];
      const body = game.dynamics.bodies[i];
      const close = Math.abs(b.x - camera.x) < 0.536 && Math.abs(b.z - camera.z) < 0.536;
      const clipping =
        close &&
        Math.hypot(b.x - camera.x, b.z - camera.z) < 0.548 &&
        camera.y < Math.max(body.position.y + 0.476, b.y + (b.kind === 'vase' ? 0.892 : 0.474));
      const r = b.kind === 'vase' ? 0.933 : 0.416;
      const onScreen =
        reset ||
        (!clipping &&
          Math.abs(b.x - camera.x) < 12 &&
          Math.abs(b.z - camera.z) < 12 &&
          !this.g.visibility.hidden(camera, b.x, b.z, r, body.position.y + r));
      q.visible = onScreen && !b.shattered && (game.mode !== 'menu' || b.z < -0.83);
      shadow.visible = q.visible;
      if (!q.visible) continue;
      if (game.blend < 1 && b.broken && body.sleepState !== Body.SLEEPING) {
        q.position.lerpVectors(body.previousPosition, body.position, game.blend);
        q.quaternion.copy(body.previousQuaternion).slerp(aimRotation.copy(body.quaternion), game.blend);
      } else {
        q.position.copy(body.position);
        q.quaternion.copy(body.quaternion);
      }
      q.children[0].position.y = -b.cy;
      if (q.children[1]) {
        q.children[1].visible = !b.spill;
        q.children[1].position.y = -b.cy;
      }
      const base = b.broken ? floorAt(b, body.position.y + 0.014, 0.035) : b.y;
      shadow.position.set(q.position.x, base + 0.014, q.position.z);
      shadow.opacity = 0.64 * (1 - clamp((b.y - base) * 1.36));
    }
  }
  spill(b, angle) {
    if (b.kind === 'pencils') {
      this.scatter(b, angle, 4, 7, 0.61);
      return;
    }
    this.scatter(b, angle, 3, 11, 0.79);
    const a = this.puddles.find((a) => a.b.id === b.id);
    const x = b.x - 0.137 * sin(angle),
      z = b.z - 0.137 * cos(angle);
    a.q.position.set(x, floorAt({ x, z }, b.y + 0.18, 0.036) + 0.016, z);
    a.t = 4.29;
  }
  destroy(b, angle, strength) {
    if (b.kind === 'tissue') {
      this.scatter(b, angle, 0, 10, strength);
      return;
    }
    this.props[b.id].visible = false;
    this.scatter(b, angle, 2, b.kind === 'plates' ? 24 : 15, strength);
    if (b.kind === 'vase') this.scatter(b, angle, 1, 12, strength);
    if ((b.kind === 'mug' || b.kind === 'cup') && !b.spill) this.spill(b, angle);
  }
  scatter({ x, y, z }, angle, k, n, strength = 1) {
    const start = [0, 40, 70, 132, 145][k],
      count = [40, 30, 62, 13, 20][k];
    for (let i = 0; i < n; i++) {
      let piece = this.shards[start + (this.cursors[k]++ % count)];
      const s = k === 4 ? 1 : this.r(0.67, 1.36);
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
      piece.v.multiplyScalar(strength);
      piece.spin = V(this.r(-9, 9), this.r(-9, 9), this.r(-9, 9));
      piece.life = this.r(1.77, 4);
      piece.q.scale.setScalar(s);
    }
  }
  update(game, t, dt, front = false, film = false) {
    const a = game.outing;
    this.snack.visible = !!a?.active && game.map === 1;
    if (this.snack.visible) {
      this.snack.position.set(a.px, a.py, a.pz);
      this.snack.rotation.y = t * 3.47;
    }
    this.treatGroup.visible = !film && game.mode !== 'menu';
    this.marks.visible = !film && game.mode === 'race';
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
        !this.g.visibility.hidden(cam.position, f.x, f.z, 0.39, f.y + 0.318) &&
        game.phase !== 'inspect' &&
        game.phase !== 'result';
      if (q.visible) {
        q.rotation.set(
          0,
          Math.atan2(cam.position.x - f.x, cam.position.z - f.z) + 0.594 * sin(t * 2.58 + i),
          0.076 * sin(t * 3.47 + i * 1.01)
        );
        q.position.y = f.y + 0.028 * sin(t * 3.1 + i);
      }
    }
    if (this.marks.visible)
      for (const mark of this.marks.children) {
        const pos = mark.position;
        mark.visible = !this.g.visibility.hidden(cam.position, pos.x, pos.z, 0.478, 0.048);
      }
    this.placeProps(game);
    for (const a of this.puddles) {
      a.t = Math.max(0, a.t - dt);
      a.q.visible = a.t > 0;
      if (a.t > 0) a.q.scale.setScalar(clamp((4.29 - a.t) * 2.97) * clamp(a.t * 1.3));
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
      const px = pos.x,
        pz = pos.z,
        py = pos.y;
      pos.addScaledVector(s.v, dt);
      if (s.rest < 3 && resolve(pos, { x: px, y: py, z: pz }, 0.022, solids, 0.043)) {
        if (Math.abs(px + dt * s.v.x - pos.x) > 0.001) s.v.x *= -0.41;
        if (Math.abs(pz + dt * s.v.z - pos.z) > 0.001) s.v.z *= -0.41;
      }
      const base = floorAt(pos, Math.max(py, pos.y) + 0.047, 0.032) + (s.kind === 0 ? 0.017 : 0.011);
      if (pos.y < base) {
        pos.y = base;
        s.v.y = Math.abs(s.v.y) * 0.323;
        s.v.x *= 0.72;
        s.v.z *= 0.72;
        s.spin.multiplyScalar(0.71);
        if (s.v.y < 0.44) s.rest++;
        if (s.kind === 2 && s.rest > 1) {
          rot.x *= 0.63;
          rot.z *= 0.63;
        }
        if (s.kind === 4 && s.rest > 0) {
          rot.z += (-PI * 0.5 - rot.z) * clamp(dt * 23);
          rot.x *= 0.72;
          s.spin.x *= 0.34;
          s.spin.z *= 0.34;
        }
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
