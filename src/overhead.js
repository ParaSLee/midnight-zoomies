import { canvasFight } from './arena-art.js';
import { FrameBudget } from './performance.js';
import { clamp, cos, sin, damp, dampAngle, mod, TAU, PI } from './math.js';
import { bounds, desk, track, trackMarkers, course, lineZ, mapId, walls } from './level.js';
import { cats, bristles, skills, expressions, person, reaching, items, itemSpan, kinds } from './tiles.js';
import floor0 from './assets/plan0.webp';
import floor1 from './assets/plan1.webp';
import floor2 from './assets/plan2.webp';
import floor3 from './assets/plan3.webp';
import { stills } from './stills.js';
import atlas from './assets/overhead.webp';
import techniques from './assets/moves.webp';
import raisedCoats from './assets/bristles.webp';

const floors = [floor0, floor1, floor2, floor3];
const index = Object.fromEntries(kinds.map((k, i) => [k, i]));
function load(src, priority = 'auto') {
  const image = new Image();
  const ready = new Promise((ok, fail) => {
    image.onload = () => ok(image);
    image.onerror = () => fail(new Error('Cannot decode top view artwork'));
  });
  image.decoding = 'async';
  image.fetchPriority = priority;
  image.src = src.preview || src;
  return ready;
}
function spot(stops) {
  const b = document.createElement('canvas');
  b.width = b.height = 88;
  const c = b.getContext('2d'),
    g = c.createRadialGradient(44, 44, 0, 44, 44, 44);
  for (const [f, color] of stops) g.addColorStop(f, color);
  c.fillStyle = g;
  c.fillRect(0, 0, 88, 88);
  return b;
}

// This renderer receives the same interpolated poses, contacts and commands as
// the chase camera. Only one room image is decoded at a time. No WebGL calls.
export class Overhead {
  constructor(canvas, preset, skin = 0) {
    this.lite = true;
    this.pointer = { x: 0, y: 0 };
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    if (!this.ctx) throw new Error('Canvas unavailable');
    this.budget = new FrameBudget(preset, true);
    this.shadow = spot([
      [0, '#0b0817e9'],
      [0.46, '#100b1b9e'],
      [1, '#140c1800'],
    ]);
    this.glow = spot([
      [0, '#fff5b2ec'],
      [0.37, '#ffbe50a1'],
      [1, '#ffa73000'],
    ]);
    this.stills = [];
    this.initial = skin;
    this.pending = new Set();
    this.refinements = [];
    this.start = Promise.all([
      this.getSheet('sheet', atlas),
      this.getSheet('actions', techniques),
      this.getSheet('raised', raisedCoats),
      this.preview(skin),
    ]);
    this.resize();
  }
  async preview(id) {
    if (this.stills[id]) return;
    this.stills[id] = await load(stills[id], 'high');
  }
  async getSheet(key, source) {
    const img = await load(source);
    img.scale = source.preview ? 0.5 : 1;
    this[key] = img;
    if (!source.preview || navigator.connection?.saveData) return;
    this.refinements.push({ key, source, img });
  }
  async upgrade() {
    if (this.working || !this.refinements.length) return;
    this.working = true;
    while (this.refinements.length) {
      const { key, img, source } = this.refinements.shift();
      if (this[key] !== img) continue;
      try {
        const hd = await load(source.url, 'low');
        hd.scale = 1;
        if (this[key] === img) this[key] = hd;
      } catch {} // Retain a complete low-resolution sheet on slow networks.
    }
    this.working = false;
  }
  async warm() {
    const id = mapId;
    if (this.map === id) return;
    await Promise.all([this.getSheet('floor', floors[id]), this.start]);
    this.map = id;
    if (__WEB__) this.upgrade();
    this.marks = trackMarkers().map((s) => track(s));
    this.partitions = walls.filter((b) => !b.base && b.h > 1.65);
  }
  stats() {
    return { resolution: [this.canvas.width, this.canvas.height], renderer: '2d' };
  }
  resize() {
    const [w, h] = this.budget.size(innerWidth, innerHeight, devicePixelRatio, true);
    this.canvas.width = w;
    this.canvas.height = h;
    this.width = w;
    this.height = h;
    const edge = this.ctx.createRadialGradient(
      w / 2,
      h / 2,
      Math.min(w, h) * 0.186,
      w / 2,
      h / 2,
      Math.hypot(w, h) * 0.54
    );
    edge.addColorStop(0, '#08091a00');
    edge.addColorStop(0.68, '#08092021');
    edge.addColorStop(1, '#070b1e92');
    this.edge = edge;
    this.lastMenu = -1;
    this.failedPreview = -1;
  }
  reset() {
    this.markings = null;
    this.front = this.cinema = false;
    this.snap = true;
    this.pounce = 0;
    this.lastMenu = -1;
    this.failedPreview = -1;
    this.fx = [];
  }
  effect(e) {
    if (e.type === 'scatter' || e.type === 'spill' || e.type === 'fish' || e.type === 'break') {
      const p = e.prop || e.p;
      const color = e.type === 'fish' ? '#ffce57' : e.type === 'spill' ? '#976342' : '#fff6e4';
      if (this.fx.length >= 18) this.fx.shift();
      this.fx.push({ x: p.x, z: p.z, angle: e.angle || 0, t: 0, color });
    }
  }
  project(x, _y, z) {
    const dx = x - this.x,
      dz = z - this.z;
    const u = (this.ox + (dx * cos(this.yaw) - dz * sin(this.yaw)) * this.scale) / this.width;
    const v = (this.oz + (dx * sin(this.yaw) + dz * cos(this.yaw)) * this.scale) / this.height;
    return {
      x: u * innerWidth,
      y: v * innerHeight - 0.165 * innerHeight,
      visible: u > -0.04 && u < 1.04 && v > -0.04 && v < 1.04,
    };
  }
  speechPoint(cat) {
    const point = this.project(cat.x, cat.y, cat.z);
    // The owner projection leaves space for a standing human. Locate
    // cat lines just above the ears, independent of the portrait height.
    point.y += 0.165 * innerHeight - ((this.scale * innerHeight) / this.height) * 0.427 - 5;
    return point;
  }
  ownerHead() {
    const o = this.owner;
    return this.project(o.x, 0, o.z);
  }
  menu(game, t, dt) {
    const { ctx: c, width: w, height: h } = this;
    this.pounce = Math.max(0, this.pounce - dt * 1.521);
    if (this.lastMenu > 0 && t - this.lastMenu < 1 / 24 && !this.pounce) return;
    this.lastMenu = t;
    if (this.failedPreview !== game.skin && !this.stills[game.skin] && !this.pending.has(game.skin)) {
      const id = game.skin;
      this.pending.add(id);
      this.preview(id)
        .catch(() => {
          this.failedPreview = id;
        })
        .finally(() => this.pending.delete(id));
    }
    const art = this.stills[game.skin] || this.stills[this.initial],
      portrait = w / h < 1.03;
    const zoom = 1 + 0.037 * sin(this.pounce * PI);
    const sw = (portrait ? Math.max(h * 1.072, w * 1.722) : Math.max(h * 1.78, w)) * zoom,
      sh = sw / 1.778;
    const x = w * (portrait ? 0.512 : 0.714) - sw * (0.718 + 0.006 * this.pointer.x);
    const y = h * (portrait ? 0.418 : 0.47) - sh * (0.456 + 0.008 * this.pointer.y);
    c.fillStyle = '#101326';
    c.fillRect(0, 0, w, h);
    c.drawImage(art, clamp(x, w - sw, 0), clamp(y, h - sh, 0), sw, sh);
    if (portrait) {
      const shadow = c.createLinearGradient(0, h * 0.529, 0, h * 0.888);
      shadow.addColorStop(0, '#10132600');
      shadow.addColorStop(1, '#101326');
      c.fillStyle = shadow;
      c.fillRect(0, 0, w, h);
    }
  }
  tile(sheet, id, x, z, angle = 0, span = sheet.span) {
    const { w, h, y, cols, offset } = sheet,
      c = this.ctx;
    const d = (h * span) / w;
    const source = sheet === bristles ? this.raised : sheet === skills ? this.actions : this.sheet;
    const scale = source.scale;
    c.save();
    c.translate(x, z);
    if (angle) c.rotate(-angle);
    c.drawImage(
      source,
      ((sheet.x || 0) + (id % cols) * w) * scale,
      (y + Math.floor(id / cols) * h) * scale,
      w * scale,
      h * scale,
      -span / 2,
      -d / 2 + offset,
      span,
      d
    );
    c.restore();
  }
  visible(p, pad = 0.66) {
    const d = this.radius + pad;
    return Math.abs(p.x - this.x) < d && Math.abs(p.z - this.z) < d;
  }
  stage(game, t) {
    const { xmin, xmax, zmin, zmax } = bounds;
    const c = this.ctx,
      r = this.radius + 0.037;
    const x1 = Math.max(xmin, this.x - r),
      x2 = Math.min(xmax, this.x + r),
      z1 = Math.max(zmin, this.z - r),
      z2 = Math.min(zmax, this.z + r);
    const u = this.floor.width / (xmax - xmin),
      v = this.floor.height / (zmax - zmin);
    c.drawImage(
      this.floor,
      (x1 - xmin) * u,
      (z1 - zmin) * v,
      (x2 - x1) * u,
      (z2 - z1) * v,
      x1,
      z1,
      x2 - x1,
      z2 - z1
    );
    if (this.bright) {
      c.fillStyle = '#fff7c22a';
      c.fillRect(x1, z1, x2 - x1, z2 - z1);
    }
    for (let j = 0; j < 2; j++) {
      for (const b of this.partitions) {
        const { x, z, w, d } = b;
        if (x + w * 0.5 < x1 || x - w * 0.5 > x2 || z + d * 0.5 < z1 || z - d * 0.5 > z2) continue;
        const s = j === 0 ? 0.042 : 0;
        c.fillStyle =
          j === 0
            ? '#080a15a9'
            : b.name.includes('窗')
              ? '#6491a1'
              : ['#312b36', '#885229', '#534846', '#3d565e'][mapId];
        c.fillRect(x - w * 0.5 - s, z - d * 0.5 - s, w + s * 2, d + s * 2);
        if (j) {
          c.fillStyle = '#fff2cd57';
          c.fillRect(x - w * 0.5 + 0.015, z - d * 0.5 + 0.015, w - 0.03, 0.026);
        }
      }
    }
    if (game.mode === 'race' && !game.staged && Math.abs(this.z - lineZ) < this.radius) {
      c.fillStyle = '#ffd454';
      c.fillRect(-2.325, lineZ - 0.126, 4.65, 0.252);
      c.fillStyle = '#22162c';
      for (let k = 0; k < 46; k++)
        c.fillRect(-2.325 + (k * 4.65) / 46, lineZ - 0.091 + (k % 2) * 0.091, 4.65 / 46, 0.091);
    }
    if (game.mode === 'race' && !game.staged && !this.cinema) {
      c.strokeStyle = '#ffebafba';
      c.lineWidth = 0.04;
      c.lineCap = 'round';
      c.lineJoin = 'round';
      for (const m of this.marks) {
        if (!this.visible(m)) continue;
        c.save();
        c.translate(m.x, m.z);
        c.rotate(-m.yaw);
        for (const f of [-0.06, 0.088]) {
          c.beginPath();
          c.moveTo(-0.164, f);
          c.lineTo(0, f - 0.102);
          c.lineTo(0.164, f);
          c.stroke();
        }
        c.restore();
      }
    }
    const hazard = game.hint?.ob;
    if (hazard && !this.cinema && this.tips) {
      // Broken outline identifies the object that will intersect the
      // current line. Match the timing of the gold jump hint in the HUD.
      c.save();
      c.setLineDash([0.107, 0.081]);
      c.lineWidth = 0.029;
      c.strokeStyle = game.hint.near < 0.51 ? '#ffbd45' : '#ffebc393';
      if (hazard.robot) {
        c.beginPath();
        c.arc(hazard.x, hazard.z, 0.396, 0, TAU);
        c.stroke();
      } else
        c.strokeRect(
          hazard.x - hazard.w * 0.5 - 0.04,
          hazard.z - hazard.d * 0.5 - 0.04,
          hazard.w + 0.08,
          hazard.d + 0.08
        );
      c.restore();
    }
    for (const p of game.robots) {
      if (!this.visible(p)) continue;
      c.drawImage(this.shadow, p.x - 0.416, p.z - 0.404, 0.85, 0.85);
      this.tile(items, 14, p.x, p.z, p.angle, itemSpan(14));
    }
    for (const p of game.props) {
      if (p.shattered || !this.visible(p)) continue;
      const q = game.dynamics.bodies[p.id].quaternion;
      const yaw = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.z * q.z));
      const size = p.kind === 'basket' || p.kind === 'radio' ? 0.56 : 0.36;
      c.drawImage(this.shadow, p.x - size * 0.53, p.z - size * 0.406, size, size);
      this.tile(items, index[p.kind], p.x, p.z, yaw);
    }
    if (!this.cinema && !game.staged)
      for (const f of game.fish)
        if (!f.taken && this.visible(f)) {
          const size = 0.574 + 0.062 * sin(t * 5 + f.x);
          c.drawImage(this.glow, f.x - size * 0.5, f.z - size * 0.5, size, size);
          this.tile(items, 15, f.x, f.z, this.yaw + 0.28 * sin(t * 3 + f.z), itemSpan(15));
        }
    if (game.display === 'cat' || game.tv) {
      for (const p of [game.display === 'cat' ? desk : null, game.tv ? course.remote : null])
        if (p) {
          c.drawImage(this.glow, p.x - 0.546, p.z - 0.546, 1.092, 1.092);
        }
    }
  }

  resident(o) {
    if (!this.visible(o, 1.22)) return;
    const c = this.ctx;
    let frame;
    if (o.stand < 0.695) frame = o.stand > 0.22 ? 21 : o.sit > 0.755 ? 20 : o.sit > 0.235 ? 19 : 18;
    else if (o.speed > 2.16) frame = 12 + Math.floor(mod(o.cycle, 1) * 6);
    else if (o.speed > 0.11) frame = Math.floor(mod(o.cycle, 1) * 12);
    else frame = o.crouch > 0.38 ? 23 : 22;
    c.save();
    c.translate(o.x, o.z);
    c.rotate(-o.yaw);
    if (o.stand > 0.69) c.drawImage(this.shadow, -0.52, -0.454, 1.08, 0.95);
    else c.drawImage(this.shadow, -0.487, -1, 0.97, 2);
    c.restore();
    if (o.gesture > 0.12) {
      const k = clamp(Math.round(o.gesture * 4) - 1, 0, 3);
      this.tile(reaching, (o.arm === 1 ? 0 : 4) + k, o.x, o.z, o.yaw);
    } else this.tile(person, frame, o.x, o.z, o.yaw);
  }
  runner(p, me, t, game) {
    const c = this.ctx,
      speed = p.travel ?? p.speed;
    let frame = 18;
    if (p.nap > 0.5) frame = 23;
    else if (p.swipe > 0.024) frame = 24;
    else if (p.stumble > 0.081) frame = 25;
    else if (p.jump > 0.2) frame = p.vy > 1.174 ? 20 : p.vy < -1.271 ? 22 : 21;
    else if (p.land > 0.087 || (game.phase === 'countdown' && game.countdown < 0.42)) frame = 19;
    else if (speed > 1.631) frame = Math.floor(mod(p.phase, 1) * 12);
    else if (speed > 0.117) frame = 12 + Math.floor(mod(p.phase, 1) * 6);
    else if (sin(t * 1.872) > 0.643) frame = 26;
    else if (sin(t * 1.872) < -0.64) frame = 27;
    const air = Math.max(0, p.y - p.floor);
    const scale = 1.17 + 0.341 * air;
    c.save();
    c.translate(p.x, p.z);
    c.rotate(-p.angle);
    if (me && !this.cinema) {
      c.strokeStyle = '#ffcb50';
      c.lineWidth = 0.023;
      c.beginPath();
      c.ellipse(0, 0, 0.253, 0.378, 0, 0, TAU);
      c.stroke();
      c.fillStyle = '#ffcb50';
      c.beginPath();
      c.moveTo(0, -0.517);
      c.lineTo(-0.086, -0.424);
      c.lineTo(0.086, -0.424);
      c.closePath();
      c.fill();
      if (p.boosting && speed > 1) {
        for (const s of [-1, 1]) {
          c.strokeStyle = '#ffe391aa';
          c.lineWidth = 0.018;
          c.beginPath();
          c.moveTo(0.17 * s, 0.213);
          c.lineTo(0.219 * s, 0.661 + 0.118 * sin(t * 27));
          c.stroke();
        }
      }
    }
    c.globalAlpha = clamp(1 - air * 0.41);
    c.drawImage(this.shadow, -0.266, 0.147 * air - 0.493, 0.53, 1.03);
    c.globalAlpha = 1;
    if (p.speak > 0.03) {
      c.strokeStyle = '#fff5cf';
      c.lineWidth = 0.019;
      c.globalAlpha = clamp(p.speak * 2);
      for (const r of [0.449, 0.548]) {
        c.beginPath();
        c.arc(0, -0.218, r - 0.335 * Math.min(p.speak, 0.83), -2.479, -0.662);
        c.stroke();
      }
    }
    if (p.swipe > 0.058) {
      c.strokeStyle = '#ffe07e';
      c.lineWidth = 0.02;
      for (const r of [0.397, 0.45, 0.5]) {
        c.beginPath();
        c.arc(0, -0.109, r, -2.38, -0.774);
        c.stroke();
      }
    }
    c.restore();
    const a = p.act;
    const raised = a.offer > 0.41;
    const pose =
      p.swipe > 0.042 && p.aim
        ? p.aim.leg
        : raised
          ? 0
          : a.flinch > 0.2
            ? 2
            : a.stamp > 0.21
              ? 3
              : a.groom > 0.24
                ? 4
                : a.arch > 0.14
                  ? a.jaw > 0.41
                    ? 5
                    : 6
                  : -1;
    if (game.field && p.out > 0.217 && p.out < 2.02) {
      const j = p.out > 1.842 || p.out < 0.387 ? 14 : 15 + (Math.floor(p.out * 8) % 3);
      this.tile(bristles, bristles.cols * p.id + j, p.x, p.z, p.angle, cats.span * scale);
    } else if (Math.abs(a.roll) > 0.1 || a.held > 0.14 || a.stand > 0.11 || a.reach > 0.19 || a.tuck > 0.23) {
      let j = 0;
      if (Math.abs(a.roll) > 0.1)
        j = (a.roll < 0 ? 10 : 13) + (Math.abs(a.roll) < 0.78 ? 0 : a.kickL > a.kickR ? 1 : 2);
      else if (a.held > 0.14) j = a.held > 0.81 && a.stamp < 0.56 ? 9 : 8;
      else if (a.stand > 0.11) j = a.stand < 0.69 ? 2 : a.left > 0.34 ? 3 : a.right > 0.34 ? 5 : 4;
      else if (a.reach > 0.19) j = p.ground ? (a.reach > 0.73 ? 7 : 6) : 1;
      this.tile(skills, skills.cols * p.id + j, p.x, p.z, p.angle, cats.span * scale);
    } else if (p.fluff > 0.469 && p.nap < 0.4 && !p.out) {
      const j =
        p.swipe > 0.042 || raised
          ? 9 + (p.swipe > 0.042 ? p.aim?.leg || 0 : 0)
          : p.jump > 0.26
            ? 11
            : a.flinch > 0.12
              ? 12
              : speed > 0.254
                ? Math.floor(mod(p.phase, 1) * 8)
                : p.speak > 0
                  ? 13
                  : 8;
      this.tile(bristles, bristles.cols * p.id + j, p.x, p.z, p.angle, cats.span * scale);
    } else if (pose >= 0)
      this.tile(expressions, expressions.cols * p.id + pose, p.x, p.z, p.angle, cats.span * scale);
    else this.tile(cats, 28 * p.id + frame, p.x, p.z, p.angle, cats.span * scale);
  }
  frame(game, t, dt) {
    if (game.phase === 'menu') {
      this.menu(game, t, dt);
      return;
    }
    const { ctx: c, width: w, height: h } = this;
    const p = game.player,
      race = game.mode === 'race';
    const staged = game.staged;
    // A centred two-shot keeps both paws and both landing points in sight
    // after a heavy hit. On the other axis we can use the full long edge.
    const other = game.mode === 'duel' ? game.cats[1 - p.i] : null;
    const duelSpan = other
      ? Math.max(
          3.49,
          (Math.abs(p.x - other.x) + 1.45) * Math.min(1, h / w),
          ((Math.abs(p.z - other.z) + 1.47) * Math.min(1, w / h)) / 0.82
        )
      : 0;
    const focus = other
      ? { x: (p.x + other.x) / 2, z: (p.z + other.z) / 2 }
      : staged
        ? { x: 0.081, z: 4.405 }
        : game.field
          ? { x: game.field.x * 0.61 + p.x * 0.39, z: game.field.z * 0.61 + p.z * 0.39 }
          : p;
    const heading = staged ? 0 : race ? track(p.s + 0.294).yaw : game.cameraYaw;
    const portrait = w < h;
    const target = race && !staged ? (portrait ? 0.615 : 0.632) : game.field && portrait ? 0.461 : 0.542;
    const fast = p.boosting && this.shake;
    const span =
      (staged
        ? 4.12
        : game.field
          ? duelSpan || game.field.radius * (portrait ? 2.21 : 2.427)
          : race
            ? portrait
              ? 4.358
              : 5.81
            : portrait
              ? 4.04
              : 5.22) *
        (this.front ? 1.47 : 1) +
      (fast && !portrait ? 0.52 : 0);
    const snap = this.snap || this.staged !== staged;
    this.yaw = snap ? heading : dampAngle(this.yaw, heading, race ? 9 : 21, dt);
    this.span = snap ? span : damp(this.span, span, other && span > this.span ? 14 : 6, dt);
    this.staged = staged;
    this.snap = false;
    this.owner = game.owner;
    this.scale = Math.min(w, h) / this.span;
    this.x = focus.x;
    this.z = focus.z;
    this.ox = w * 0.5;
    this.oz = h * target;
    this.radius = Math.hypot(this.ox, Math.max(this.oz, h - this.oz)) / this.scale + 0.22;
    c.fillStyle = '#131527';
    c.fillRect(0, 0, w, h);
    c.save();
    c.translate(this.ox, this.oz);
    c.scale(this.scale, this.scale);
    c.rotate(this.yaw);
    c.translate(-this.x, -this.z);
    this.stage(game, t);
    if (game.field) canvasFight(this, game, t);
    const token = game.outing;
    if (token?.active) {
      const { px: x, pz: z, py: y, tx, tz } = token;
      c.save();
      c.strokeStyle = ['#ff335a', '#ffbb57', '#ff9850', '#45efc1'][game.map];
      c.lineWidth = 0.027;
      c.beginPath();
      if (game.map === 0) c.arc(x, z, 0.221, 0, TAU);
      else if (game.map === 3) c.arc(game.owner.x, game.owner.z, 0.55, 0, TAU);
      else c.arc(tx, tz, 0.279, 0, TAU);
      c.stroke();
      if (game.map === 0) {
        c.globalAlpha = 0.33;
        c.beginPath();
        c.moveTo(game.owner.x, game.owner.z);
        c.lineTo(x, z);
        c.stroke();
        c.globalAlpha = 1;
        c.beginPath();
        c.arc(x, z, 0.083, 0, TAU);
        c.fillStyle = '#ff0727';
        c.fill();
      } else if (game.map !== 3) {
        c.drawImage(this.shadow, x - 0.239, z - 0.231, 0.48, 0.49);
        this.tile(
          items,
          game.map === 1 ? 15 : 8,
          x,
          z - y * 0.083,
          t * 2.43,
          (game.map === 1 ? 0.466 : 0.429) + y * 0.126
        );
      }
      c.restore();
    }
    if (!game.noOwner) this.resident(game.owner);
    for (let i = game.cats.length - 1; i >= 0; i--) {
      const a = game.cats[i];
      if (this.visible(a)) this.runner(a, a === game.player, t, game);
    }
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const q = this.fx[i];
      q.t += dt;
      if (q.t > 0.56) {
        this.fx.splice(i, 1);
        continue;
      }
      c.fillStyle = q.color;
      c.globalAlpha = clamp((0.56 - q.t) * 3.7);
      for (let n = 0; n < 9; n++) {
        const a = q.angle + 2.4 * n,
          d = 0.07 + (0.63 + 0.27 * cos(n * 8)) * Math.sqrt(q.t);
        const side = 0.035 + 0.027 * sin(n);
        c.fillRect(q.x + sin(a) * d, q.z + cos(a) * d, side, side);
      }
    }
    c.restore();
    c.fillStyle = this.edge;
    c.fillRect(0, 0, w, h);
    if (game.transition > 0.001) {
      c.globalAlpha = clamp(game.transition);
      c.fillStyle = '#090c1b';
      c.fillRect(0, 0, w, h);
      c.globalAlpha = 1;
    }
  }
}
