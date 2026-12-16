import { V } from './graphics.js';
import { Cat } from './cat.js';
import { Flair } from './flair.js';
import { Apartment } from './apartment.js';
import { Things } from './things.js';
import { Owner } from './owner.js';
import { track, solids, bed, touches } from './level.js';
import { clamp, damp, mix, step, sin, cos, PI, dampAngle, dist } from './math.js';

const offset = V();
const blocks = solids.filter((b) => b.h > 1.18);
const low = solids.filter((b) => b.h <= 1.18);
export class Director {
  constructor(g) {
    this.g = g;
    this.home = new Apartment(g);
    this.flair = new Flair(g);
    this.things = new Things(this.home);
    this.owner = new Owner(this.home);
    this.cats = [0, 1, 2, 3].map((i) => new Cat(g, i));
    this.cam = g.camera;
    for (const cat of this.cats) cat.furs.forEach((o) => o.layers.enable(1));
    for (const group of [this.owner.root, this.things.propsGroup, ...this.home.vacuumModels]) {
      group.traverse((o) => {
        if (o.isMesh && !o.material.transparent) o.layers.enable(1);
      });
    }
    this.camS = 0;
    this.up = 0;
    this.fov = 55;
    this.boom = 1.65;
    this.look = V();
    this.position = V();
    this.impact = 0;
    this.kick = 0;
    this.sprint = 0;
    this.shake = 1;
    this.pounce = 0;
    this.pointer = { x: 0, y: 0 };
    this.mouse = { x: 0, y: 0 };
    this.snap = true;
    this.color = 0;
    this.menuParams = {
      range: 1.235,
      h: 0.295,
      target: 0.26,
      z: 4.236,
      fov: 35.1,
      x: 0.416,
      y: 0.033,
      turn: 2.47,
      phase: 0.851,
      tilt: -0.032,
    };
  }
  reset(game) {
    this.front = false;
    this.faceCam = false;
    this.frameOwner = 0;
    this.snap = true;
    this.camS = this.sprint = this.impact = this.kick = this.up = 0;
    this.things.reset(game);
  }
  effect(e) {
    if (e.type === 'break') this.things.destroy(e.prop, e.angle);
    if (e.type === 'fish') this.things.burst(e.p, 6);
    if (e.type === 'resetProps') this.things.props.forEach((q) => (q.visible = true));
    if (e.type === 'hit' || e.type === 'caught') this.impact = 0.053;
    if (e.type === 'jump') this.kick = -0.022;
    if (e.type === 'land') this.kick = e.hard ? 0.039 : 0.021;
    if (e.type === 'go' || e.type === 'lap' || e.type === 'trick') this.color = 0.74;
  }
  title(game, t, dt) {
    const g = this.g,
      m = this.menuParams,
      cam = this.cam,
      asp = cam.aspect;
    const portrait = asp < 1.03;
    const fit = clamp((asp - 1.1) * 1.55);
    const slide = portrait ? -0.295 : mix(-0.055, 0.0, fit);
    this.mouse.x = damp(this.mouse.x, this.pointer.x, 4.93, dt);
    this.mouse.y = damp(this.mouse.y, this.pointer.y, 4.93, dt);
    const pointing = this.mouse.x * this.shake;
    const lift = this.mouse.y * this.shake;
    const diff = (sin(t * 0.65) * 0.012 + 0.023 * pointing) * this.shake;
    this.pounce = Math.max(0, this.pounce - dt * 1.79);
    const pulse = sin(this.pounce * PI);
    const sz = portrait ? m.range * clamp(1.066 / asp, 1.525, 2.59) : m.range + (1 - fit) * 0.157;
    const base = -0.218;
    const positions = [
      [
        m.x + slide,
        m.y + pulse * 0.036,
        m.z + pulse * 0.04,
        m.turn,
        m.phase - pulse * 0.14,
        0.232 + pointing * 0.106,
        0.95,
        0.22,
      ],
      [portrait ? -0.389 : 0.009 + slide * 0.25, 0.007, m.z - 0.815, 2.92, 0.196, 0.061, 0.96, 0.025],
      [portrait ? 0.731 : 0.593 + slide, 0.006, m.z - 1.38, 2.73, 0.647, 0.156, 0.96, 0.16],
      [portrait ? -0.95 : -0.341, 0.0, m.z - 2.28, 2.91, 0.51, 0.135, 0.94, 0.2],
    ];
    for (let j = 3; j >= 0; j--) {
      const cat = this.cats[game.cats[j].id];
      const [x, y, z, a, phase, look, run, jump] = positions[j];
      cat.show(!portrait || j !== 3);
      cat.detail(j === 0 ? 6 : 3);
      cat.place(base + x, y + (j === 0 ? 0.006 * sin(t * 1.96) : 0), z, a, 0);
      cat.pose({
        time: t * 0.67,
        phase: phase + sin(t * 1.42 + j) * 0.019,
        run,
        jump,
        look: look + 0.043 * sin(t * 0.83 + j),
        up: j ? 0 : 0.062 - 0.066 * lift,
        menu: true,
        tailUp: j === 0 ? 0.63 : 0.37,
        lean: j === 0 ? -0.24 : 0.047,
        speak: j === 0 ? pulse : 0,
      });
    }
    cam.position.set(
      base + diff,
      m.h + (portrait ? 0.124 : 0) + diff * 0.32 - lift * 0.023,
      m.z + sz + diff * 0.8
    );
    cam.fov = portrait ? 40 : m.fov;
    cam.lookAt(base, m.target + (portrait ? -0.012 : 0), m.z - 0.074);
    cam.rotateZ(m.tilt + diff * 0.228);
    cam.updateProjectionMatrix();
    g.uniforms.mood.value = 1;
    g.uniforms.focus.value.copy(this.cats[game.skin].root.position);
    g.post.lens.value = sz - 0.26;
    g.post.sharpness.value = clamp(innerHeight * 0.008, 3.6, 10);
    g.post.fx.value.set(0, 0, 0);
  }
  runner(game, dt) {
    const c = game.player,
      cam = this.cam,
      portrait = cam.aspect < 1.02,
      race = game.mode === 'race',
      g = this.g;
    const inspecting = game.phase === 'inspect' || game.phase === 'result';
    const t = game.time,
      standing = game.phase === 'countdown';
    let yaw = game.cameraYaw;
    if (race) {
      const q = track(c.s + 0.453);
      yaw = q.yaw;
      if (standing) yaw = 0;
      if (inspecting) yaw = 0;
    }
    const faceCam = game.replay && this.front;
    if (faceCam !== this.faceCam) {
      this.faceCam = faceCam;
      this.snap = true;
    }
    if (faceCam) yaw += PI;
    if (this.snap) this.camS = yaw;
    this.camS = dampAngle(this.camS, yaw, inspecting ? 4.6 : race ? 8.4 : 19, dt);
    this.sprint = damp(this.sprint, (c.boosting || game.frenzy > 0) && c.speed > 2.5 ? 1 : 0, 6.12, dt);
    const pitch = race ? 0 : game.pitch;
    const baseHeight = faceCam ? 0.459 : standing ? 0.598 : race ? 0.573 : 0.728;
    let distance = standing ? 1.75 : race ? 1.55 : 1.562;
    let speedFov = (race ? 55 : 58) + this.sprint * 7;
    if (standing) speedFov = 54;
    if (faceCam && !standing) {
      speedFov = 51 + this.sprint * 4;
      distance = 1.41;
    }
    if (portrait) {
      speedFov += 12;
      distance += 0.26;
    }
    if (game.phase === 'countdown') distance += game.countdown * 0.114;
    const sn = sin(this.camS),
      cs = cos(this.camS);
    let targetY = (faceCam ? 0.26 : race ? 0.317 : 0.25) + c.y * 0.68;
    let originY = baseHeight + c.y * 0.762;
    if (!race) {
      // Keep both faces in frame when the cat looks up at the owner.
      const o = game.owner,
        d = dist(o, c);
      const gaze = -((o.x - c.x) * sn + (o.z - c.z) * cs) / Math.max(0.01, d);
      const watching = (1 - step(2.81, 5.06, d)) * step(0.28, 0.88, gaze) * (1 - step(0.24, 0.53, pitch));
      const rise = watching * (0.137 + o.sit * 0.268 + o.stand * 0.181) * (1 - step(0.1, 1.08, c.y));
      this.frameOwner = damp(this.frameOwner, rise, 7.3, dt);
      targetY += this.frameOwner;
      originY += this.frameOwner * 0.26;
      distance += this.frameOwner * 0.85;
      speedFov += this.frameOwner * 8;
      originY += sin(pitch) * 1.59;
      distance *= cos(pitch);
      targetY -= pitch * 0.075;
    }
    if (inspecting) {
      targetY = faceCam ? 0.229 : portrait ? 0.439 : 0.581;
      originY = faceCam ? 0.414 : portrait ? 0.864 : 0.814;
      distance = portrait ? 3.09 : 2.115;
      speedFov = portrait ? 62 : 56;
    }
    const cx = inspecting ? damp(c.x, 0, 1, game.inspectTime) : c.x;
    let cz = c.z;
    const p = { x: 0, z: 0 };
    let minHeight = originY;
    // Sample the full camera boom and raise it over low objects.
    for (let d = 0.05; d <= distance + 0.025; d += 0.056) {
      p.x = cx + d * sn;
      p.z = cz + d * cs;
      if (!inspecting && blocks.some((b) => touches(p, b, 0.115))) {
        distance = Math.max(0.094, d - 0.13);
        break;
      }
      for (const b of low)
        if (touches(p, b, 0.046) && b.h > c.y + 0.078) {
          const required = targetY + ((b.h + 0.126 - targetY) * distance) / Math.max(0.32, d);
          minHeight = Math.max(minHeight, Math.min(required, b.h + 1.23));
        }
    }
    // Give the sleeping owner room to sit up as the chasing camera crosses the bed.
    // Start the lift on approach so it feels like the arc of the jump.
    if (!inspecting) {
      const atBed =
        (1 - step(1.47, 2.32, Math.abs(cx - bed.x))) * (1 - step(0.95, 2.56, Math.abs(cz - bed.z - 0.64)));
      if (atBed > 0) {
        const cross =
          (1 - step(1.26, 1.88, Math.abs(cx + sn * distance - bed.x))) *
          (1 - step(0.31, 1.12, Math.abs(cz + cs * distance - bed.z)));
        const high = 1.09 + Math.min(0.72, c.y * 0.66) + 0.31 * cross;
        minHeight = Math.max(minHeight, mix(originY, Math.max(high, 1.925 * cross), atBed));
      }
    }
    if (distance < 1.08) minHeight = Math.max(minHeight, c.y + 1.18 - distance * 0.31);
    this.boom = this.snap ? distance : Math.min(distance, damp(this.boom, distance, 6.3, dt));
    this.up = this.snap ? minHeight : damp(this.up, minHeight, minHeight > this.up ? 14 : 8.4, dt);
    if (!race) this.up = Math.min(2.788, this.up);
    this.fov = this.snap ? speedFov : damp(this.fov, speedFov, 6.6, dt);
    const wobble = (sin(t * 127.3) + 0.53 * cos(t * 165.7)) * this.impact * this.shake;
    const drift = clamp(c.speed * 0.33) * this.shake;
    const dx = cs * (wobble + 0.006 * sin(t * 7.4) * drift);
    const dz = -sn * (wobble + 0.006 * sin(t * 7.4) * drift);
    const offset = standing || inspecting ? 0 : race ? 0.043 : 0.013;
    const h = this.up + wobble * 0.71 + this.kick * this.shake + 0.006 * cos(t * 14.4) * drift;
    this.position.set(
      cx + sn * this.boom + dx - cs * c.lean * offset,
      h,
      cz + cs * this.boom + dz + sn * c.lean * offset
    );
    this.look.set(cx, targetY, cz);
    cam.position.copy(this.position);
    cam.lookAt(this.look);
    cam.rotateZ((clamp(c.lean, -1, 1) * 0.024 + wobble * 0.25) * this.shake);
    cam.fov = this.fov;
    cam.updateProjectionMatrix();
    g.uniforms.mood.value = 0;
    g.post.sharpness.value = 0;
    g.post.fx.value.set(this.sprint * this.shake, game.bump * 0.76 + (game.noise > 89 ? 0.114 : 0), this.color);
    this.snap = false;
  }
  actors(game, t, dt) {
    for (let c of game.cats) {
      const cat = this.cats[c.id],
        me = c === game.player;
      const d = Math.hypot(c.x - this.cam.position.x, c.z - this.cam.position.z);
      const sep = dist(c, game.player);
      const dx = c.x - game.player.x,
        dz = c.z - game.player.z;
      const between = dx * sin(this.camS) + dz * cos(this.camS);
      const lateral = Math.abs(dx * cos(this.camS) - dz * sin(this.camS));
      const nearCam =
        !me &&
        ((d < 0.84 && sep > 0.39) || (between > 0.28 && lateral < 0.249 && d < this.boom - 0.18)) &&
        Math.abs(c.y - game.player.y) < 0.51;
      if (!me && (nearCam || d > 14.78)) {
        cat.show(false);
        continue;
      }
      cat.show(true);
      cat.detail(me ? 4 : d < 2.8 ? 3 : d < 5.2 ? 2 : 1);
      cat.place(c.x, c.y, c.z, c.angle, c.floor);
      const idle = game.phase === 'countdown';
      const walk = clamp(c.speed * 0.76) * (1 - c.nap);
      const speaking = clamp(sin((c.speak / 0.87) * PI) * 1.27);
      const ready = idle ? 0.09 : 0;
      let look = idle ? 0.118 * sin(t * 3.2 + c.i * 2.1) : 0;
      if (game.phase === 'inspect') look = 0.24 * (1 - c.nap);
      if (game.mode === 'free' && c.speed < 0.09 && !c.nap) look = 0.26 * sin(t * 1.41 + 0.94 * c.i);
      cat.pose({
        time: t,
        phase: c.phase,
        run: Math.max(c.jump * 0.79, walk, ready),
        gallop: step(1.12, 2.19, c.speed),
        jump: c.jump,
        lean: c.lean,
        look,
        sleep: c.nap,
        speak: speaking,
        swipe: clamp(c.swipe / 0.38),
        stumble: clamp(c.stumble / 0.42),
        up: 0.23 * speaking + 0.075 * clamp(c.vy * 0.38),
        tailUp: idle ? -1.18 : -0.34 * (1 - walk),
      });
      const shadowOK = c.floor > 0 || c.y < 1.31;
      cat.shadow.visible = shadowOK;
    }
  }
  frame(game, t, dt) {
    const menu = game.phase === 'menu';
    this.impact = damp(this.impact, 0, 9, dt);
    this.kick = damp(this.kick, 0, 10, dt);
    this.color = damp(this.color, 0, 4.9, dt);
    if (menu) this.title(game, t, dt);
    else {
      this.runner(game, dt);
      this.actors(game, t, dt);
    }
    this.home.robots(game.robots);
    this.home.screens(game, t);
    this.owner.pose(game.owner, t, game.mode === 'free' ? game.player : null);
    this.things.update(game, t, dt, this.faceCam);
    this.flair.frame(game, t, dt, this.sprint * this.shake);
    const f = this.g.shadowFocus;
    f.copy(this.cats[game.skin].root.position);
    if (!menu) {
      f.x -= sin(this.camS) * 0.92;
      f.z -= cos(this.camS) * 0.92;
    }
    const dir = this.g.uniforms.castDir.value;
    let x = -0.64,
      z = -0.92;
    if (!menu) {
      for (let { x: a, z: b, y: h, strength, radius } of this.home.lights) {
        const dx = a - f.x,
          dz = b - f.z;
        const d = dx * dx + dz * dz + h * h;
        const influence =
          (strength * Math.pow(Math.max(0, 1 - d / (radius * radius)), 2)) / Math.max(1, d * 1.2);
        x += dx * influence;
        z += dz * influence;
      }
    }
    dir.set(x, 1, z);
    this.g.uniforms.castStrength.value = this.g.scale < 0.7 ? 0 : menu ? 0.315 : 0.479;
    this.g.render(t);
  }
  ownerHead() {
    this.owner.head.getWorldPosition(offset);
    return this.project(offset.x, offset.y + 0.42, offset.z);
  }
  project(x, y, z) {
    offset.set(x, y, z).project(this.cam);
    return {
      x: ((offset.x + 1) * innerWidth) / 2,
      y: ((1 - offset.y) * innerHeight) / 2,
      visible: offset.z < 1 && offset.z > 0 && Math.abs(offset.x) < 1.08 && Math.abs(offset.y) < 1.18,
    };
  }
}
