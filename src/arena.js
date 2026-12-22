import { moveThreat } from './moves.js';
import * as T from 'three';
import { canvasTex } from './graphics.js';
import { group, mesh } from './mesh.js';
import { court, halo, laser, flower, ballPaint } from './arena-art.js';
import { clamp, PI, sin, cos, TAU } from './math.js';
import { coats } from './coats.js';

function decal(root, map, y, size) {
  const m = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
  const plane = mesh(root, new T.PlaneGeometry(size, size), m, 0, y, 0);
  plane.rotation.x = -PI / 2;
  return plane;
}
function shotTexture(c, w, h) {
  c.save();
  c.translate(w / 2, h / 2);
  for (let j = 0; j < 11; j++) {
    const a = j * 2.4;
    const r = (0.32 + 0.149 * cos(j * 6.47)) * w;
    c.save();
    c.rotate(a);
    c.fillStyle = '#fffbe0';
    c.beginPath();
    c.moveTo(0, r);
    c.lineTo(-w * 0.012, r * 0.528);
    c.lineTo(0, r * 0.29);
    c.lineTo(w * 0.017, r * 0.521);
    c.fill();
    c.restore();
  }
  c.restore();
}

export class Arena {
  constructor(g) {
    this.root = group(g.scene);
    this.root.visible = false;
    const ray = new T.BufferGeometry();
    ray.setAttribute('position', new T.BufferAttribute(new Float32Array(6), 3));
    this.pointer = new T.Line(
      ray,
      new T.LineBasicMaterial({ color: 0xff273c, transparent: true, opacity: 0.26, depthWrite: false })
    );
    this.pointer.frustumCulled = false;
    this.root.add(this.pointer);
    this.pen = mesh(
      this.root,
      new T.CylinderGeometry(0.012, 0.012, 0.135, 12),
      g.material({ color: 0x354356, gloss: 0.192 })
    );
    this.axis = new T.Vector3(0, 1, 0);
    this.dir = new T.Vector3();
    this.ink = canvasTex(g.lightweight ? 640 : 1024, g.lightweight ? 640 : 1024, () => {});
    this.ring = decal(this.root, this.ink, 0.021, 1);
    this.ring.material.opacity = 0.83;
    this.ring.renderOrder = -4;
    this.laser = decal(this.root, canvasTex(128, 128, laser), 0.031, 0.716);
    this.lamp = g.glow(this.laser, 0xff0b19, 0, 0, 0.02, 0.467, 0.82);
    this.flower = decal(this.root, canvasTex(256, 256, flower), 0.027, 1.275);
    this.marks = group(this.root);
    this.light = decal(this.marks, canvasTex(128, 128, halo), 0.024, 0.84);
    const ballMat = g.material({
      tex: canvasTex(512, 256, ballPaint),
      color: 0xffdcc8,
      gloss: 0.133,
      emission: 0.163,
    });
    this.ball = mesh(this.marks, new T.SphereGeometry(0.165, 28, 17), ballMat);
    this.ball.layers.enable(1);
    this.shade = g.shadow(this.marks, 0, 0, 0.556, 0.556, 0.018, 0.8);
    this.seats = [];
    const tex = canvasTex(128, 128, halo),
      fx = canvasTex(128, 128, shotTexture);
    for (let i = 0; i < 4; i++) {
      const mark = decal(this.root, tex, 0.033, 0.756);
      const burst = new T.Sprite(
        new T.SpriteMaterial({ map: fx, transparent: true, depthWrite: false, blending: T.AdditiveBlending })
      );
      const danger = mesh(
        this.root,
        new T.RingGeometry(0.19, 0.649, 18, 1, PI * 0.232, PI * 0.536),
        new T.MeshBasicMaterial({
          color: 0xf72612,
          opacity: 0.58,
          transparent: true,
          depthWrite: false,
        })
      );
      danger.rotation.order = 'YXZ';
      danger.rotation.x = -PI * 0.5;
      this.root.add(burst);
      const wave = decal(this.root, tex, 0.047, 1);
      wave.material.blending = T.AdditiveBlending;
      this.seats.push({ mark, burst, danger, wave });
    }
  }
  frame(game, home, t, photo) {
    const a = game.field,
      map = game.map;
    const outing = game.outing;
    const play = !!outing?.active;
    this.root.visible = !!a || play;
    this.pointer.visible = this.pen.visible = play && map === 0;
    for (let i = 0; i < home.vacuumModels.length; i++)
      home.vacuumModels[i].visible = !a || (map === 2 && i === 0);
    if (!a && !play) return;
    this.ring.visible = !!a;
    if (play) {
      this.laser.visible = map === 0;
      this.flower.visible = false;
      this.marks.visible = map !== 0;
      this.ball.visible = map === 2;
      this.shade.visible = map === 2;
      this.light.visible = !photo;
      for (const { mark, burst, danger, wave } of this.seats)
        mark.visible = burst.visible = danger.visible = wave.visible = false;
      const p = outing;
      if (map === 0) {
        const hand = game.person.joints[game.owner.arm === 1 ? 25 : 26];
        const pos = this.pointer.geometry.attributes.position;
        pos.setXYZ(0, hand.x, hand.y, hand.z);
        pos.setXYZ(1, p.px, p.py, p.pz);
        pos.needsUpdate = true;
        this.pen.position.copy(hand);
        this.dir.set(p.px, p.py, p.pz).sub(hand).normalize();
        this.pen.quaternion.setFromUnitVectors(this.axis, this.dir);
        this.laser.position.set(p.px, p.py, p.pz);
        this.laser.rotation.z = -t * 1.93;
        this.lamp.visible = true;
        this.laser.material.opacity = 1;
      } else {
        this.marks.position.set(0, 0, 0);
        const center = map === 3 ? game.owner : null;
        this.light.position.set(center?.x ?? p.tx, 0.035, center?.z ?? p.tz);
        this.light.material.color.set(map === 1 ? 0xffca45 : map === 2 ? 0xff7e31 : 0x3cffc9);
        this.light.scale.setScalar(map === 3 ? 1.02 : 0.691);
        this.light.material.opacity = 0.72 + 0.21 * sin(t * 7.52);
        this.light.rotation.z = t * 1.37;
        if (map === 2) {
          this.ball.position.set(p.px, p.py, p.pz);
          this.ball.rotation.set(p.age * 5.24, 1.23, 0.097, 'YXZ');
          this.shade.position.set(p.px, 0.019, p.pz);
          this.shade.opacity = clamp(1 - p.py * 0.65, 0.22, 0.91);
        }
      }
      return;
    }
    this.light.visible = true;
    this.light.position.x = this.light.position.z = 0;
    this.shade.position.set(0, 0.018, 0);
    this.shade.opacity = 0.8;
    if (this.map !== map) {
      this.map = map;
      const bmp = this.ink.image,
        w = bmp.width;
      const c = bmp.getContext('2d');
      c.clearRect(0, 0, w, w);
      court(c, w, w, map);
      this.ink.needsUpdate = true;
    }
    this.ring.position.set(a.x, 0.021, a.z);
    this.ring.scale.setScalar((a.radius * 1024) / 467);
    this.flower.visible = map === 1;
    this.laser.visible = map === 0;
    this.marks.visible = map > 1;
    this.ball.visible = this.shade.visible = map === 3;
    if (map === 0) {
      this.laser.position.set(a.px, 0.035, a.pz);
      this.laser.material.opacity = a.delay ? 0.16 : 0.98;
      this.laser.rotation.z = -t * 1.93;
      this.lamp.visible = !a.delay;
    } else if (map === 1) {
      this.flower.position.set(a.px, 0.032, a.pz);
      this.flower.rotation.z = -t * 0.442;
      this.flower.material.opacity = a.holder < 0 ? 0.74 : 0.94;
    } else {
      this.marks.position.set(a.px, 0, a.pz);
      this.light.material.color.set(
        a.last < 0 ? 0xffbb50 : (coats[game.cats[a.last]?.id]?.color ?? 0xffba43)
      );
      this.light.material.opacity = 0.87;
      this.light.position.y = 0.046;
      this.light.scale.setScalar(map === 2 ? 1.03 : 0.68);
      this.light.rotation.z = a.angle;
      if (map === 2) {
        const o = home.vacuumModels[0];
        o.position.set(a.px, 0, a.pz);
        o.rotation.y = a.angle;
      } else {
        this.ball.position.y = 0.169 + 0.023 * Math.abs(sin(a.travel * 5.7));
        this.ball.rotation.set(-a.travel / 0.165, a.angle, 0.092, 'YXZ');
      }
    }
    for (let i = 0; i < 4; i++) {
      const { mark, burst, danger, wave } = this.seats[i],
        c = game.cats[i];
      wave.visible = !!c?.wave && !photo;
      if (wave.visible) {
        const u = c.wave / 0.429;
        wave.position.set(c.waveX, 0.047, c.waveZ);
        wave.material.color.set(c.waveColor);
        wave.scale.setScalar(c.waveRadius * (1 - u * u) * 2.36);
        wave.material.opacity = Math.min(1, u * 2.24);
        wave.rotation.z = 2 * u;
      }
      const me = c === game.player;
      mark.visible = !!c && !c.out && !photo;
      danger.visible = mark.visible && !me && (c.windup > 0 || (moveThreat(c) > 0 && moveThreat(c) < 0.38));
      burst.visible = !!c && !photo && (c.lastHit > 0.102 || c.clash > 0.116);
      if (!c) continue;
      if (mark.visible) {
        mark.position.set(c.x, c.floor + 0.033, c.z);
        mark.rotation.z = c.angle;
        const flash = c.guard > 0.082;
        mark.material.color.set(
          c.dodging || flash ? 0x91ecff : c.fury >= 100 ? 0xff6b22 : me ? 0xffd054 : coats[c.id].color
        );
        mark.material.opacity = me || flash || c.fury >= 100 ? 0.934 : 0.42;
        mark.scale.setScalar(
          (me ? 0.842 : 0.742) + (c.dodging ? 0.065 : 0) + (flash ? 0.044 * sin(t * 19) : 0)
        );
      }
      if (danger.visible) {
        danger.position.set(c.x, c.floor + 0.042, c.z);
        danger.rotation.y = c.angle;
        danger.material.opacity = clamp(0.64 - c.windup * 1.7, 0.23, 0.6);
      }
      if (burst.visible) {
        const u = Math.max(0, (0.34 - Math.max(c.lastHit, c.clash)) / 0.238);
        burst.position.set(
          c.x - 0.19 * sin(c.angle),
          c.y + 0.27 - 0.111 * c.act.held,
          c.z - 0.19 * cos(c.angle)
        );
        burst.scale.setScalar(0.266 + 0.53 * u);
        burst.material.opacity = 0.94 * (1 - u);
        burst.material.rotation = TAU * i * 0.343;
        burst.material.color.set(c.clash ? 0x49ddff : c.shielded ? 0xc385ff : 0xffcf75);
      }
    }
  }
}
