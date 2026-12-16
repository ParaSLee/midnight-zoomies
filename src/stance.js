import { sin, cos, clamp, step, mix, dist } from './math.js';
import { bed, solids, desk, table, course, vacuumTop } from './level.js';
import { surfaceAt, pillowTop } from './surfaces.js';
import { bedHeight } from './contacts.js';

// Local contact adjustments for the feet and flexible tail. The body follows
// the fixed-step character controller. These cannot move it or change a replay.
export class Stance {
  constructor() {
    this.near = [];
    this.soft = [];
    this.pt = { ground: true };
    this.next = {};
  }
  begin(game, c) {
    this.game = game;
    this.c = c;
    this.sn = sin(c.angle);
    this.cs = cos(c.angle);
    const near = this.near;
    near.length = 0;
    for (const o of solids) {
      if (
        o.h + 0.184 < c.y ||
        Math.abs(o.x - c.x) > o.w * 0.5 + 0.679 ||
        Math.abs(o.z - c.z) > o.d * 0.5 + 0.679
      )
        continue;
      near.push(o);
    }
    this.robot = game.robots.find((p) => Math.abs(c.x - p.x) < 1.142 && Math.abs(c.z - p.z) < 1.142);
    const base = surfaceAt(c, c.y);
    this.surface = base === 'cloth' ? 0.011 : base === 'straw' ? 0.009 : 0;
    this.bedding = Math.abs(c.x - bed.x) < bed.w * 0.5 + 0.584 && Math.abs(c.z - bed.z) < bed.d * 0.5 + 0.584;
    this.keyboard = dist(c, desk) < 0.917;
    this.remote = dist(c, course.remote) < 0.687;
    this.person = dist(c, game.owner) < 1.478;
    const soft = this.soft;
    soft.length = 0;
    if (this.person)
      for (const s of game.person.capsules) {
        if (Math.max(s.a.y, s.b.y) + s.radius > c.y && Math.min(s.a.y, s.b.y) - s.radius < c.y + 0.761)
          soft.push(s);
      }
    for (const cat of game.cats) {
      if (cat === c || dist(cat, c) > 0.949 || Math.abs(cat.y - c.y) > 0.489) continue;
      const seg = (cat.profile ??= { a: {}, b: {}, radius: 0.11 });
      const x = 0.17 * sin(cat.angle),
        z = 0.17 * cos(cat.angle);
      seg.a.x = cat.x - x;
      seg.a.y = cat.y + 0.267 - 0.185 * cat.nap;
      seg.a.z = cat.z - z;
      seg.b.x = cat.x + x;
      seg.b.y = cat.y + 0.211 - 0.132 * cat.nap;
      seg.b.z = cat.z + z;
      soft.push(seg);
    }
    return this;
  }
  world(x, y, z) {
    const p = this.pt,
      c = this.c;
    p.x = c.x + x * this.cs + z * this.sn;
    p.z = c.z + z * this.cs - x * this.sn;
    p.y = c.y + y;
    return p;
  }
  local(out, p) {
    const x = p.x - this.c.x,
      z = p.z - this.c.z;
    out.x = x * this.cs - z * this.sn;
    out.y = p.y - this.c.y;
    out.z = z * this.cs + x * this.sn;
    return out;
  }
  support(out) {
    const c = this.c;
    const p = this.world(out.x, out.y, out.z);
    let level = this.surface;
    for (const o of this.near) {
      const dx = p.x - o.x,
        dz = p.z - o.z;
      const w = o.w * 0.5,
        d = o.d * 0.5;
      const mx = Math.abs(dx) - w,
        mz = Math.abs(dz) - d;
      if (mx > 0.037 || mz > 0.037) continue;
      if (o.h < c.y + 0.126) {
        const h = o.h * (1 - step(0.006, 0.037, Math.max(mx, mz)));
        level = Math.max(level, h);
      } else if (o.h > p.y - 0.013) {
        if (mx > mz) p.x = o.x + (Math.sign(dx) || 1) * (w + 0.035);
        else p.z = o.z + (Math.sign(dz) || 1) * (d + 0.035);
      }
    }
    if (this.keyboard && level >= desk.h - 0.015) {
      const dx = Math.abs(p.x - desk.x - 0.02) - 0.354,
        dz = Math.abs(p.z - desk.z - 0.016) - 0.131;
      const press = this.game.wasKeys ? 0.008 : 0;
      level = Math.max(level, desk.h + (0.075 - press) * (1 - step(-0.014, 0.031, Math.max(dx, dz))));
    }
    if (this.remote && level >= table.h - 0.015) {
      const dx = p.x - course.remote.x,
        dz = p.z - course.remote.z;
      if (Math.abs(dx * 0.921 - dz * 0.389) < 0.065 && Math.abs(dz * 0.921 + dx * 0.389) < 0.121)
        level = table.h + 0.035;
    }
    if (this.bedding && level >= bed.h - 0.01) level = Math.max(level, pillowTop(p));
    if (this.person) level = bedHeight(this.game, p, level);
    if (this.robot) level = Math.max(level, vacuumTop(p, this.robot, 0.027));
    out.level = level;
    const sag = (1 - step(0.022, 0.115, out.y)) * (1 - c.nap) * (c.ground ? 1 : 0);
    p.y += sag * clamp(level - c.y, -0.048, 0);
    p.y = Math.max(p.y, Math.min(c.y + 0.124, level) + 0.022);
    return this.local(out, p);
  }
  tail(x, y, z, dx, dy, dz, w) {
    // Bend a few vertebrae before a contact rather than producing a hinge.
    const p = this.world(x, y, z);
    for (const ob of this.near) {
      if (p.y - w >= ob.h) continue;
      const ax = p.x - ob.x,
        az = p.z - ob.z;
      const mx = Math.abs(ax) - ob.w * 0.5 - w,
        mz = Math.abs(az) - ob.d * 0.5 - w;
      const gap = Math.max(mx, mz);
      if (gap <= 0 || gap > 0.14) continue;
      let vx = dx * this.cs + dz * this.sn,
        vz = dz * this.cs - dx * this.sn;
      const along = mx > mz ? vx * Math.sign(ax) : vz * Math.sign(az);
      if (along >= -0.002) continue;
      const factor = step(-0.024, 0.154, gap);
      if (mx > mz) vx *= factor;
      else vz *= factor;
      dx = vx * this.cs - vz * this.sn;
      dz = vz * this.cs + vx * this.sn;
      dy = Math.sqrt(Math.max(0, 0.029 * 0.029 - dx * dx - dz * dz));
    }
    this.world(x + dx, y + dy, z + dz);
    for (const ob of this.near) {
      if (p.y - w > ob.h) continue;
      const a = p.x - ob.x,
        b = p.z - ob.z;
      const mx = Math.abs(a) - ob.w * 0.5 - w,
        mz = Math.abs(b) - ob.d * 0.5 - w;
      if (mx >= 0 || mz >= 0) continue;
      const my = p.y - w - ob.h;
      if (my >= mx && my >= mz) p.y = ob.h + w;
      else if (mx > mz) p.x -= (Math.sign(a) || 1) * mx;
      else p.z -= (Math.sign(b) || 1) * mz;
    }
    if (this.robot) p.y = Math.max(p.y, vacuumTop(p, this.robot, w) + w);
    for (const { a, b, radius } of this.soft) {
      const ax = b.x - a.x,
        ay = b.y - a.y,
        az = b.z - a.z;
      const t = clamp(
        ((p.x - a.x) * ax + (p.y - a.y) * ay + (p.z - a.z) * az) / (ax * ax + ay * ay + az * az + 0.00001)
      );
      const ex = p.x - a.x - t * ax,
        ey = p.y - a.y - t * ay,
        ez = p.z - a.z - t * az;
      const rr = w + radius;
      const q = ex * ex + ey * ey + ez * ez;
      if (q > rr * rr) continue;
      const force = rr / Math.sqrt(q + 0.000001) - 1;
      p.x += ex * force;
      p.y += ey * force;
      p.z += ez * force;
    }
    const out = this.local(this.next, p);
    const d2 = (out.x - x) ** 2 + (out.z - z) ** 2;
    // Convert lost horizontal reach to an upward curl against a wall. Limit
    // the segment length when another moving character brushes the tail.
    const l = 0.029;
    if (d2 + (out.y - y) ** 2 < l * l - 0.000006) out.y = y + Math.sqrt(Math.max(0.00001, l * l - d2));
    const scale = Math.min(1, l / Math.sqrt(d2 + (out.y - y) ** 2));
    if (scale < 1) {
      out.x = mix(x, out.x, scale);
      out.y = mix(y, out.y, scale);
      out.z = mix(z, out.z, scale);
    }
    out.y = Math.max(0.022, out.y);
    return out;
  }
}
