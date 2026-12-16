import * as T from 'three';
import { mesh, group } from './mesh.js';
import { canvasTex, V } from './graphics.js';
import { clamp, rng, PI, cos, sin } from './math.js';

// A swipe uses three tapered arcs in the same space as the moving paw.
function arcGeo() {
  const pts = [],
    quads = [];
  for (let i = 0; i <= 24; i++) {
    const v = i / 24,
      theta = (v - 0.5) * 1.74,
      w = Math.pow(Math.max(0, sin(v * PI)), 0.62) * 0.016;
    for (const s of [-1, 1]) {
      const r = 0.395 + s * w;
      pts.push(r * sin(theta), -0.071 * v, -r * cos(theta));
    }
    if (i < 24) {
      const n = i * 2;
      quads.push(n, n + 2, n + 1, n + 1, n + 2, n + 3);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  g.setIndex(quads);
  return g;
}
export class Flair {
  constructor(g) {
    this.g = g;
    this.root = group(g.scene);
    const r = rng(3791);
    const swipe = (this.swipe = group(this.root));
    const geo = arcGeo(),
      arc = (this.arc = new T.MeshBasicMaterial({
        color: 0xffeeae,
        side: T.DoubleSide,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }));
    for (let i = -1; i <= 1; i++) {
      const o = mesh(swipe, geo, arc, 0, i * 0.024, 0);
      o.rotation.set(-0.02 - 0.012 * i, i * 0.08, i * 0.025);
      o.scale.setScalar(0.89 + 0.073 * i);
    }
    this.waves = [];
    const ring = new T.RingGeometry(0.961, 1, 31, 1, -0.64, 1.28);
    for (let i = 0; i < 6; i++) {
      const m = new T.MeshBasicMaterial({
        color: 0xffe69b,
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      });
      this.waves.push(mesh(this.root, ring, m));
    }
    this.streams = [];
    const p = new T.PlaneGeometry(1, 1);
    const tex = canvasTex(256, 16, (ctx, w, h) => {
      const gr = ctx.createLinearGradient(0, 0, w, 0);
      gr.addColorStop(0, 'rgba(255,245,183,0)');
      gr.addColorStop(0.18, '#fff3c6');
      gr.addColorStop(1, 'rgba(255,250,238,0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w * 0.23, 0);
      ctx.lineTo(w, h / 2);
      ctx.lineTo(w * 0.2, h);
      ctx.fill();
    });
    for (let i = 0; i < 31; i++) {
      const m = new T.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: T.AdditiveBlending,
      });
      const o = mesh(this.root, p, m);
      o.renderOrder = 4;
      this.streams.push({
        o,
        a: r(-0.54, 0.54) + (i % 2 ? PI : 0),
        offset: r(),
        speed: r(0.9, 2.3),
        len: r(0.084, 0.37),
        w: r(0.001, 0.0044),
      });
    }
    this.puffs = [];
    const ball = new T.SphereGeometry(1, 5, 4);
    for (let i = 0; i < 36; i++) {
      let m = new T.MeshBasicMaterial({
        color: i % 3 ? 0xffce77 : 0xffedbd,
        transparent: true,
        depthWrite: false,
      });
      const q = mesh(this.root, ball, m);
      q.visible = false;
      this.puffs.push({ q, v: V(), t: 0 });
    }
    this.r = r;
    this.index = 0;
    this.last = -1;
  }
  step(c) {
    for (let j = 0; j < 2; j++) {
      let a = this.puffs[this.index++ % this.puffs.length],
        s = j === 0 ? 1 : -1;
      a.q.visible = true;
      a.t = 0.26;
      a.v.set(this.r(-0.35, 0.35), this.r(0.26, 0.73), this.r(-0.31, 0.31));
      a.q.position.set(
        c.x + 0.167 * sin(c.angle) + s * 0.066 * cos(c.angle),
        c.y + 0.034,
        c.z + 0.167 * cos(c.angle) - s * 0.066 * sin(c.angle)
      );
      a.q.scale.setScalar(this.r(0.009, 0.023));
    }
  }
  frame(game, t, dt, amount) {
    const c = game.player,
      playing = game.phase === 'playing';
    const menu = game.mode === 'menu',
      loud = game.frenzy > 0;
    this.root.visible = playing || menu;
    this.swipe.visible = playing && c.swipe > 0;
    if (this.swipe.visible) {
      let p = 1 - c.swipe / 0.38;
      this.swipe.position.set(c.x, c.y + 0.182, c.z);
      this.swipe.rotation.set(0.074 - 0.29 * p, c.angle + 0.82 - 1.82 * p, -0.15 + 0.35 * p, 'YXZ');
      this.arc.opacity = Math.pow(sin(p * PI), 2.36) * 0.51;
    }
    this.waves.forEach((o, i) => {
      const s = i % 2 ? -1 : 1;
      let u = (0.87 - c.speak) * 1.93 - 0.18 * Math.floor(i / 2);
      o.visible = playing && u >= 0 && u < 1 && c.speak > 0;
      if (!o.visible) return;
      const cam = this.g.camera;
      o.position.set(c.x - 0.264 * sin(c.angle), c.y + 0.31, c.z - 0.264 * cos(c.angle));
      o.quaternion.copy(cam.quaternion);
      o.rotateZ(s < 0 ? PI - 0.21 : 0.21);
      o.scale.setScalar(0.127 + u * 0.309);
      o.material.opacity = sin(u * PI) * 0.32;
    });
    const cam = this.g.camera;
    const acc = (loud ? 1 : amount) * (game.phase === 'playing' ? 1 : 0);
    for (let { o, a, offset, speed, len, w } of this.streams) {
      const v = (t * (menu ? 0.31 : 2.41) * speed + offset) % 1;
      o.visible = menu || acc > 0.28;
      if (!o.visible) continue;
      const dx = cos(a) * cam.aspect,
        dy = sin(a) * 0.96;
      const size = 0.56 + 0.66 * v,
        z = 0.36;
      const half = Math.tan((cam.fov * PI) / 360) * z;
      o.position
        .set(dx * size * half, dy * size * half, -z)
        .applyQuaternion(cam.quaternion)
        .add(cam.position);
      o.quaternion.copy(cam.quaternion);
      o.rotateZ(Math.atan2(dy, dx) + PI);
      o.scale.set(half * len * cam.aspect * (menu ? 0.83 : 1.34), half * w * (loud ? 2.1 : 1), 1);
      o.material.opacity = sin(v * PI) * (menu ? 0.059 : acc * (loud ? 0.284 : 0.137));
      o.material.color.setHex(loud ? 0xffbe4a : 0xffeddb);
    }
    if (playing && c.ground && (c.travel ?? c.speed) > 3.2 && t - this.last > 0.076) {
      this.last = t;
      this.step(c);
    }
    for (let p of this.puffs) {
      if (!p.q.visible) continue;
      p.t -= dt;
      p.v.y -= dt * 1.76;
      p.q.position.addScaledVector(p.v, dt);
      p.q.material.opacity = clamp(p.t * 3) * 0.67;
      if (p.t <= 0 || !playing) p.q.visible = false;
    }
    if (!playing) this.last = -1;
  }
}
