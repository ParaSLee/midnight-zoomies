import { Body, Box, Cylinder, Sphere, Vec3, World, SAPBroadphase, Material } from 'cannon-es';
import { clamp, sin, cos, dist, step, angleDiff } from './math.js';
import { solids, bounds } from './level.js';
import { openPath, width } from './impact.js';

// Dimensions are metres and correspond to the profiles in things.js. The
// empty flower vase has a lower centre of mass than its geometric centre.
export const kinds = {
  tissue: { mass: 0.114, r: 0.142, cy: 0.063, h: 0.126, bounce: 0.21, friction: 0.673 },
  mug: { mass: 0.29, r: 0.083, cy: 0.079, h: 0.158, bounce: 0.19, friction: 0.498, limit: 2.64 },
  tin: { mass: 0.176, r: 0.089, cy: 0.064, h: 0.128, bounce: 0.37, friction: 0.393, rolling: true },
  vase: { mass: 0.565, r: 0.125, cy: 0.173, h: 0.434, bounce: 0.124, friction: 0.547, limit: 2.22 },
  plates: { mass: 0.656, r: 0.161, cy: 0.052, h: 0.107, bounce: 0.128, friction: 0.645, limit: 2.03 },
  teapot: { mass: 0.683, r: 0.132, cy: 0.096, h: 0.23, bounce: 0.121, friction: 0.651, limit: 2.23 },
  cup: { mass: 0.167, r: 0.078, cy: 0.047, h: 0.096, bounce: 0.181, friction: 0.449, limit: 2.43 },
  apple: { mass: 0.184, r: 0.071, cy: 0.061, h: 0.127, bounce: 0.295, friction: 0.62, rolling: true },
  ball: { mass: 0.409, r: 0.109, cy: 0.109, h: 0.218, bounce: 0.68, friction: 0.56, rolling: true },
  football: { mass: 0.394, r: 0.103, cy: 0.085, h: 0.17, bounce: 0.53, friction: 0.574, rolling: true },
  pencils: { mass: 0.216, r: 0.068, cy: 0.082, h: 0.167, bounce: 0.37, friction: 0.538 },
  basket: { mass: 0.179, r: 0.185, cy: 0.094, h: 0.19, bounce: 0.162, friction: 0.74 },
  radio: { mass: 1.32, r: 0.201, cy: 0.137, h: 0.274, bounce: 0.166, friction: 0.69 },
  slender: { mass: 0.357, r: 0.076, cy: 0.161, h: 0.461, bounce: 0.174, friction: 0.58, limit: 1.867 },
};
const hardSurface = new Material({ friction: 0.785, restitution: 0.728 });
const softSurface = new Material({ friction: 0.982, restitution: 0.168 });
for (const k of Object.values(kinds)) {
  k.material = new Material({ friction: k.friction, restitution: k.bounce / hardSurface.restitution });
}
const vec = (x, y, z) => new Vec3(x, y, z);
const impulse = vec(),
  point = vec();

function makeBody(prop) {
  const { kind, id, x, y, z } = prop;
  const cfg = kinds[kind];
  const b = new Body({
    material: cfg.material,
    mass: cfg.mass,
    position: vec(x, y + cfg.cy + 0.003, z),
    linearDamping: cfg.rolling ? 0.166 : 0.103,
    angularDamping: cfg.rolling ? 0.395 : 0.475,
    allowSleep: true,
    sleepSpeedLimit: 0.108,
    sleepTimeLimit: 0.59,
  });
  b.quaternion.setFromEuler(0, sin(id * 14.78) * 0.61, 0);
  const cylinder = (upper, lower, h, center = 0) =>
    b.addShape(new Cylinder(upper, lower, h, 12), vec(0, center, 0));
  switch (kind) {
    case 'tissue':
      b.addShape(new Box(vec(0.157, 0.063, 0.091)));
      break;
    case 'vase':
      cylinder(0.125, 0.078, 0.224, -0.061);
      cylinder(0.064, 0.12, 0.21, 0.156);
      break;
    case 'slender':
      cylinder(0.072, 0.059, 0.289, -0.0165);
      cylinder(0.046, 0.07, 0.172, 0.214);
      break;
    case 'mug':
      cylinder(0.081, 0.068, 0.158);
      b.addShape(new Box(vec(0.025, 0.045, 0.012)), vec(0.104, 0.009, 0));
      break;
    case 'tin':
      cylinder(0.087, 0.087, 0.128);
      break;
    case 'plates':
      cylinder(0.161, 0.119, 0.106);
      break;
    case 'teapot':
      cylinder(0.118, 0.099, 0.172, -0.009);
      b.addShape(new Box(vec(0.049, 0.037, 0.196)), vec(0, 0.026, 0.018));
      cylinder(0.039, 0.057, 0.056, 0.106);
      break;
    case 'cup':
      cylinder(0.078, 0.049, 0.095);
      break;
    case 'football':
      b.addShape(new Sphere(0.085));
      for (const side of [-1, 1]) b.addShape(new Sphere(0.062), vec(side * 0.079, 0, 0));
      break;
    case 'ball':
      b.addShape(new Sphere(0.109));
      break;
    case 'apple':
      b.addShape(new Sphere(0.063));
      break;
    case 'pencils':
      cylinder(0.068, 0.065, 0.165);
      break;
    case 'basket':
      cylinder(0.188, 0.146, 0.188);
      break;
    case 'radio':
      b.addShape(new Box(vec(0.215, 0.137, 0.061)));
      break;
  }
  b.prop = prop;
  b.sleep();
  return b;
}

export class Dynamics {
  constructor(game) {
    this.game = game;
    this.world = new World({ gravity: vec(0, -9.81, 0), allowSleep: true });
    const w = this.world;
    w.solver.iterations = 7;
    w.broadphase = new SAPBroadphase(w);
    w.broadphase.axisIndex = 0;
    Object.assign(w.defaultContactMaterial, {
      friction: 0.318,
      restitution: 0.213,
      contactEquationStiffness: 3e6,
    });
    const box = (x, y, z, width, height, depth, material = hardSurface) => {
      const b = new Body({
        mass: 0,
        material,
        position: vec(x, y, z),
        shape: new Box(vec(width / 2, height / 2, depth / 2)),
      });
      w.addBody(b);
    };
    const { xmin, zmin, xmax, zmax } = bounds;
    box((xmin + xmax) / 2, -0.14, (zmin + zmax) / 2, xmax - xmin + 1, 0.28, zmax - zmin + 1);
    for (const s of solids) {
      const bottom = s.base || 0;
      const soft = s.key === 'bed' || ['mat', 'cushion', 'pack'].includes(s.kind) || /沙发|坐垫/.test(s.name);
      if (s.h - bottom > 0.012)
        box(s.x, (s.h + bottom) * 0.5, s.z, s.w, s.h - bottom, s.d, soft ? softSurface : hardSurface);
    }
    this.chassis = game.robots.map(({ x, z, h, radius }) => {
      const b = new Body({
        type: Body.KINEMATIC,
        material: softSurface,
        position: vec(x, h * 0.5, z),
        shape: new Cylinder(radius, radius, h, 20),
      });
      w.addBody(b);
      return b;
    });
    this.hits = [];
    this.reset();
  }
  toJSON() {
    return this.bodies.map(({ position, quaternion, velocity, angularVelocity, sleepState }) => ({
      position,
      quaternion,
      velocity,
      angularVelocity,
      sleepState,
    }));
  }
  reset() {
    if (this.bodies) for (const b of this.bodies) if (b.world) this.world.removeBody(b);
    this.active = 0;
    this.hits.length = 0;
    this.game.rolling = [];
    this.bodies = this.game.props.map((p, i) => {
      Object.assign(p, this.game.origins[i], {
        broken: false,
        scored: false,
        shattered: false,
        spill: false,
        cooldown: 0,
        age: 0,
        lastClink: -1,
        cy: kinds[p.kind].cy,
        owner: -1,
      });
      const b = makeBody(p);
      this.world.addBody(b);
      b.addEventListener('collide', (e) => {
        if (!p.broken) return;
        const speed = Math.abs(e.contact.getImpactVelocityAlongNormal());
        if (speed > 0.124) this.hits.push({ prop: p, other: e.body.prop, speed });
      });
      return b;
    });
  }
  // Triggers only on actual body/paw overlap. Once an object is moving, Cannon
  // handles angular momentum, wall/furniture impacts and all object pairs.
  touch(c, p, paw = false, vertical = c.vy, previous = paw) {
    if (p.shattered || p.cooldown > 0) return;
    const cfg = kinds[p.kind];
    const body = this.bodies[p.id];
    const x = body.position.x,
      z = body.position.z;
    const dx = x - c.x,
      dz = z - c.z;
    if (Math.abs(dx) > 0.91 || Math.abs(dz) > 0.91) return;
    const sn = sin(c.angle),
      cs = cos(c.angle);
    const forward = -dx * sn - dz * cs;
    const side = dx * cs - dz * sn;
    if (p.broken && body.aabbNeedsUpdate) body.updateAABB();
    const bottom = p.broken ? body.aabb.lowerBound.y : p.y;
    const top = p.broken ? body.aabb.upperBound.y : p.y + cfg.h;
    // A fallen bottle can reach beyond the footprint of its upright base.
    const lateral = p.broken
      ? Math.max(
          cfg.r,
          Math.min(
            cfg.h * 0.55,
            (body.aabb.upperBound.x - body.aabb.lowerBound.x) * 0.5,
            (body.aabb.upperBound.z - body.aabb.lowerBound.z) * 0.5
          )
        )
      : cfg.r;
    const chest = { x: c.x, y: c.y + 0.204, z: c.z };
    if (paw) {
      const vx = paw.x - previous.x,
        vz = paw.z - previous.z;
      const t = clamp(((x - previous.x) * vx + (z - previous.z) * vz) / Math.max(1e-9, vx * vx + vz * vz));
      const y = previous.y + (paw.y - previous.y) * t;
      if ((previous.x + t * vx - x) ** 2 + (previous.z + t * vz - z) ** 2 > (lateral + 0.064) ** 2) return;
      if (
        y + 0.053 < bottom ||
        y - 0.045 > top ||
        !openPath(chest, body.position, 0.012) ||
        !openPath(chest, paw, 0.012)
      )
        return;
    } else {
      if (c.y + 0.305 < bottom || c.y > top - 0.008) return;
      const f = forward - clamp(forward, -0.135, 0.173);
      if (f * f + side * side > (0.108 * width(c) + lateral) ** 2 || !openPath(chest, body.position, 0.008))
        return;
      if (p.broken) {
        const closing = -(body.velocity.x * dx + body.velocity.z * dz) + c.speed * forward;
        if (closing < 0.021 && vertical >= -0.35) return;
        if (c.speed < 0.319 && vertical > -0.35) {
          // A sliding tin ricochets off a stationary cat rather than being
          // relaunched in the direction it happens to be looking.
          const dot = (1.268 * closing) / Math.max(dx * dx + dz * dz, 0.019);
          body.wakeUp();
          body.velocity.x += dx * dot;
          body.velocity.z += dz * dot;
          if (closing > 0.115 && c.contact <= 0) {
            c.contact = 0.22;
            c.stumble = Math.max(c.stumble, 0.135);
            this.game.event('brush', { p: c, strength: clamp(closing) });
          }
          p.cooldown = 0.144;
          return;
        }
      }
    }
    let angle = c.angle + (paw ? 0.127 : clamp(side * -0.97, -0.29, 0.29));
    // If the cat lands on something the impulse acts away from the paw.
    // Preserve the vertical component before the floor solver clears it.
    const drop = paw ? 0 : step(0.7, 3.92, -vertical) * (1 - step(0.35, 3.49, c.speed));
    if (drop > 0.01 && dx * dx + dz * dz > 0.0001) angle += angleDiff(angle, Math.atan2(-dx, -dz)) * drop;
    const intensity = paw
      ? 4.55
      : clamp(
          Math.min(c.speed, (c.travel ?? c.speed) + 0.56) * 0.83 +
            0.62 +
            Math.max(0, -vertical) * (0.21 + 0.24 * drop),
          0.8,
          5.2
        );
    const speed =
      intensity * (p.kind === 'radio' ? 0.349 : p.kind === 'plates' ? 0.663 : cfg.mass > 0.4 ? 0.817 : 1);
    const fx = -sin(angle),
      fz = -cos(angle);
    const up =
      p.kind === 'radio'
        ? 0.312
        : p.kind === 'ball'
          ? 1.65
          : paw
            ? 1.12
            : p.kind === 'tissue'
              ? 1.58
              : Math.min(1.33, 0.17 + speed * 0.25);
    body.wakeUp();
    body.velocity.scale(0.26, body.velocity);
    impulse.set(
      fx * speed * cfg.mass,
      (up * (1 - drop) + 0.238 * vertical * drop) * cfg.mass,
      fz * speed * cfg.mass
    );
    point.set(-fx * lateral * 0.435, Math.min(0.079, cfg.cy * 0.251), -fz * lateral * 0.435);
    body.applyImpulse(impulse, point);
    body.angularVelocity.set(fz * speed * 3.17, clamp(side * 41, -6, 6), -fx * speed * 3.17);
    this.activate(p, c, !!paw, angle);
    p.cooldown = 0.278;
    if (cfg.limit && (intensity >= 4.91 || -vertical * drop > cfg.limit * 1.39))
      this.fracture(p, Math.max(intensity, -vertical * drop));
  }
  feet(actor, feet, dt) {
    if (actor.stand < 0.546) return;
    for (const f of feet) {
      const { center: a, previous: b } = f;
      const vx = (a.x - b.x) / dt,
        vz = (a.z - b.z) / dt;
      const v = Math.hypot(vx, vz);
      if (v < 0.153) continue;
      for (const obj of this.bodies) {
        const p = obj.prop,
          c = obj.position;
        if (p.shattered || p.cooldown > 0 || Math.abs(c.x - a.x) > 0.43 || Math.abs(c.z - a.z) > 0.43)
          continue;
        if (obj.aabbNeedsUpdate) obj.updateAABB();
        if (obj.aabb.lowerBound.y > a.y + 0.077 || obj.aabb.upperBound.y < f.height + 0.005) continue;
        const dx = c.x - a.x,
          dz = c.z - a.z;
        const cfg = kinds[p.kind];
        const d = Math.hypot(dx, dz);
        if (d > cfg.r + 0.107 || d < 0.00001 || !openPath(a, c, 0.006)) continue;
        const speed = (vx * dx + vz * dz) / d;
        if (speed < 0.168) continue;
        const energy = clamp(speed * 0.566, 0.331, 2.868);
        const fx = (0.625 * dx) / d + (0.375 * vx) / v,
          fz = (0.625 * dz) / d + (0.375 * vz) / v;
        obj.wakeUp();
        impulse.set(fx * energy * cfg.mass, 0.136 * energy * cfg.mass, fz * energy * cfg.mass);
        point.set(-fx * cfg.r * 0.724, clamp(a.y - c.y, -cfg.cy * 0.78, cfg.cy * 0.84), -fz * cfg.r * 0.724);
        obj.applyImpulse(impulse, point);
        this.activate(p, null, false, Math.atan2(-fx, -fz));
        p.cooldown = 0.287;
      }
    }
  }
  activate(p, c, paw, angle) {
    const was = p.broken;
    p.broken = true;
    p.owner = c?.i ?? -1;
    p.angle = angle;
    p.age = 0;
    this.active = 1;
    if (kinds[p.kind].rolling && !this.game.rolling.includes(p)) this.game.rolling.push(p);
    if (!was || (!p.scored && c?.human)) {
      this.game.credit(p, c, paw);
      if (!was && p.kind === 'tissue') this.game.event('scatter', { prop: p, angle, strength: 1 });
    }
  }
  fracture(p, speed) {
    if (p.shattered) return;
    const b = this.bodies[p.id];
    p.shattered = true;
    this.world.removeBody(b);
    this.game.event('scatter', { prop: p, angle: p.angle, strength: clamp(speed * 0.313, 0.53, 1.43) });
  }
  syncRobots(dt) {
    for (let i = 0; i < this.chassis.length; i++) {
      const b = this.chassis[i],
        p = this.game.robots[i];
      const ride = this.game.phase === 'playing';
      const vx = ride ? p.vx : 0,
        vz = ride ? p.vz : 0;
      // Kinematic bodies integrate once during the Cannon step.
      b.position.set(p.x - vx * dt, p.h * 0.5, p.z - vz * dt);
      b.velocity.set(vx, 0, vz);
      b.aabbNeedsUpdate = true;
      if (!vx && !vz) continue;
      for (const item of this.bodies) {
        const q = item.prop;
        if (q.shattered || item.sleepState !== Body.SLEEPING || q.y > p.h) continue;
        const dx = q.x - p.x,
          dz = q.z - p.z;
        if (dx * dx + dz * dz > (p.radius + kinds[q.kind].r) ** 2 || dx * vx + dz * vz <= 0) continue;
        item.wakeUp();
        if (!q.broken) this.activate(q, null, false, p.angle);
        this.active = 1;
      }
    }
  }
  step(dt) {
    this.syncRobots(dt);
    if (!this.active) return;
    const w = this.world;
    w.step(dt);
    let live = false;
    for (const b of this.bodies) {
      const p = b.prop;
      if (p.shattered || (!p.broken && b.sleepState === Body.SLEEPING)) continue;
      // Cannon can wake a neighbour below the scoring threshold. Its
      // transform must still follow the solver and settle before we idle.
      p.age += dt;
      p.cooldown = Math.max(0, p.cooldown - dt);
      p.x = b.position.x;
      p.y = b.position.y - p.cy;
      p.z = b.position.z;
      if (b.sleepState !== Body.SLEEPING) {
        live = true;
        const s = b.velocity.length();
        if (s > 6.9) b.velocity.scale(6.9 / s, b.velocity);
        const rotation = b.angularVelocity.length();
        if (rotation > 28) b.angularVelocity.scale(28 / rotation, b.angularVelocity);
        if (s > 0.4) p.angle = Math.atan2(-b.velocity.x, -b.velocity.z);
        if (p.age > 7.5 && s < 0.163) b.sleep();
        const q = b.quaternion;
        const upright = 1 - 2 * (q.x * q.x + q.z * q.z);
        if ((p.kind === 'mug' || p.kind === 'cup' || p.kind === 'pencils') && !p.spill && upright < 0.62) {
          p.spill = true;
          this.game.event('spill', { prop: p, angle: p.angle });
        }
      }
    }
    for (const { prop: p, other, speed } of this.hits) {
      if (p.shattered) continue;
      if (other && !other.broken && !other.shattered && speed > 0.426) {
        const c = this.game.cats[p.owner] || null;
        this.bodies[other.id].wakeUp();
        this.activate(other, c, false, p.angle);
        other.cooldown = 0.168;
        live = true;
        if (c?.human) this.game.event('chain');
      }
      const cfg = kinds[p.kind];
      if (cfg.limit && speed > cfg.limit && p.age > 0.082) {
        this.fracture(p, speed);
      } else if (speed > 0.95 && p.age - p.lastClink > 0.132 && p.kind !== 'tissue') {
        p.lastClink = p.age;
        this.game.event('clink', {
          prop: p,
          strength: clamp(speed * 0.28),
          near: dist(this.game.player, p) < 4.5,
        });
      }
    }
    this.hits.length = 0;
    this.game.rolling = this.game.rolling.filter(
      (p) => p.age < 5 && this.bodies[p.id].sleepState !== Body.SLEEPING
    );
    this.active = live || this.game.rolling.length > 0;
  }
}
