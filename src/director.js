import { closeupsReady, loadCloseups } from './furnishings.js';
import { bakeLights } from './irradiance.js';
import { clearBoom } from './camera.js';
import { installDetail, Visibility } from './visibility.js';
import { V } from './graphics.js';
import { swipeDuration } from './gait.js';
import { coats } from './coats.js';
import { Cat } from './cat.js';
import { Arena } from './arena.js';
import { Flair } from './flair.js';
import { Apartment } from './apartment.js';
import { Things } from './things.js';
import { track, solids, walls, bed, touches, bounds, mapId } from './level.js';
import { clamp, damp, mix, step, sin, cos, PI, dampAngle, dist } from './math.js';

const offset = V();
// Discard only resources owned by this map. Characters, the shadow material
// and the decoder's pool of embedded textures live across map changes.
function releaseMap(g, home, things, owner) {
  const meshes = new Set(),
    materials = new Set(),
    textures = new Set([home.pcOff, home.pcMessage, home.shading.value, home.aqua]);
  for (const root of [home.root, things.root, things.effects, things.motes, owner?.root]) {
    if (!root) continue;
    root.traverse((o) => {
      if (o.geometry && !o.isSprite) meshes.add(o.geometry);
      if (o.material) materials.add(o.material);
    });
    root.removeFromParent();
  }
  meshes.forEach((geometry) => geometry.dispose());
  materials.forEach((m) => {
    textures.add(m.uniforms?.surfaceTex?.value);
    textures.add(m.map);
    m.dispose();
  });
  for (const t of textures) if (t && !t.userData.asset && t !== g.glowTexture && t !== g.circle) t.dispose();
  g.renderer.renderLists.dispose();
}
export class Director {
  constructor(g, Owner) {
    this.Owner = Owner;
    this.g = g;
    this.loadMap();
    this.flair = new Flair(g);
    this.arena = new Arena(g);
    this.cats = coats.map((_, i) => new Cat(g, i));
    this.cam = g.camera;
    for (const cat of this.cats) cat.furs.forEach((o) => o.layers.enable(1));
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
      x: 0.663,
      y: 0.505,
      fov: 29.6,
      pan: -0.187,
      lift: -0.024,
      tilt: -0.014,
      range: 0.488,
      turn: 2.161,
      yaw: 0.32,
      pitch: -0.14,
      marks: [
        [1.783, 0.007, -7.574],
        [0.728, 0.007, -8.236],
        [7.32, 0.432, -10.121],
        [-2.637, 0.749, -3.461],
      ],
    };
    this.aim = V();
  }
  needsDetail(mode, classic) {
    if (mode !== 'free' && mode !== 'race') return false;
    return !this.fullRoom || ((mode === 'free' || classic) && !this.owner);
  }
  async explore(mode, classic) {
    const resident = (mode === 'free' || classic) && !this.Owner;
    const [actor] = await Promise.all([resident ? import('./owner.js') : null, loadCloseups()]);
    if (actor) this.Owner = actor.Owner;
    if (!this.fullRoom) {
      this.loadMap();
      this.snap = true;
    } else if (resident) this.addResident();
  }
  addResident() {
    this.owner = new this.Owner(this.home);
    this.owner.root.visible = false;
    this.owner.root.traverse((o) => {
      if (o.isMesh && !o.material.transparent) o.layers.enable(1);
    });
  }
  loadMap() {
    this.fullRoom = closeupsReady();
    const g = this.g;
    if (this.home) releaseMap(g, this.home, this.things, this.owner);
    this.blocks = solids.filter((b) => b.h > 1.18);
    this.low = solids.filter((b) => b.h <= 1.18);
    this.map = g.map = mapId;
    g.uniforms.count.value = 0;
    this.home = new Apartment(g);
    g.visibility = new Visibility(this.home, walls);
    g.bake(this.home.root, bounds);
    this.things = new Things(this.home);
    installDetail(g, this.home.root);
    installDetail(g, this.things.propsGroup);
    this.home.ownerFill = g.light(0, -12, 0, 0xffd7af, 0.73, 2.21);
    if (this.Owner) this.addResident();
    bakeLights(g, this.home.lights);
    g.uniforms.movingLights.value.set(this.home.blueLight, this.home.ownerFill);
    for (const group of [this.things.propsGroup, ...this.home.vacuumModels]) {
      group.traverse((o) => {
        if (o.isMesh && !o.material.transparent) o.layers.enable(1);
      });
    }
  }
  reset(game) {
    if (this.map !== game.map) this.loadMap();
    // No person in the ring. Reuse the same dynamic light slot for a
    // fixed ceiling bounce, never a headlight attached to the camera.
    const slot = this.home.ownerFill;
    const position = this.g.uniforms.lights.value[slot];
    const color = this.g.uniforms.lightColors.value[slot];
    if (game.field && this.map >= 2) {
      const gym = this.map === 3;
      position.set(game.field.x - 1.12, gym ? 2.738 : 2.346, game.field.z - 0.96, 1 / 37);
      if (gym) color.set(4.05, 4.57, 5.04);
      else color.set(4.27, 3.81, 3.03);
    } else {
      position.set(0, -12, 0, 1 / (2.21 * 2.21));
      color.set(0.73, (0.73 * 215) / 255, (0.73 * 175) / 255);
    }
    this.front = this.cinema = false;
    this.shot = null;
    this.cam.clearViewOffset();
    this.g.previousTime = -1;
    this.pounce = 0;
    this.faceCam = false;
    this.frameOwner = 0;
    this.groupView = this.faceSide = this.manual = 0;
    this.lastYaw = game.cameraYaw;
    this.snap = true;
    this.camS = this.sprint = this.impact = this.kick = this.up = 0;
    this.duoX = this.duoZ = this.fitFov = 0;
    for (const cat of this.cats) cat.show(false);
    this.things.reset(game);
  }
  effect(e) {
    if (e.type === 'scatter') this.things.destroy(e.prop, e.angle, e.strength);
    if (e.type === 'spill') this.things.spill(e.prop, e.angle);
    if (e.type === 'slap' && e.p && dist(e.p, this.g.uniforms.focus.value) < 2.63) this.impact = 0.026;
    if (e.type === 'brush') this.impact = Math.max(this.impact, 0.018 * e.strength);
    if (e.type === 'fish') this.things.burst(e.p, 5);
    if (e.type === 'resetProps') this.things.props.forEach((q) => (q.visible = true));
    if (e.type === 'hit' || e.type === 'caught') this.impact = 0.043;
    if (e.type === 'jump') this.kick = -0.022;
    if (e.type === 'land') this.kick = e.hard ? 0.039 : 0.021;
    if (e.type === 'go' || e.type === 'lap' || e.type === 'trick') this.color = 0.74;
  }
  title(game, t, dt) {
    const { g, menuParams: m, cam } = this;
    const asp = cam.aspect;
    const portrait = asp < 1.03;
    const fit = clamp((asp - 1.12) / 0.658);
    const [x, y, z] = m.marks[mapId];
    this.mouse.x = damp(this.mouse.x, this.pointer.x, 5.47, dt);
    this.mouse.y = damp(this.mouse.y, this.pointer.y, 5.47, dt);
    const pan = this.mouse.x * this.shake,
      lift = this.mouse.y * this.shake;
    this.pounce = clamp(this.pounce - dt * 1.345);
    const pulse = sin(this.pounce * PI);
    const opening = (1 - step(0, 1.53, t)) * this.shake;
    const cycle = (t + 0.381) % 9.674;
    const curious = step(2.47, 3.414, cycle) * (1 - step(5.06, 5.962, cycle));
    const listen = step(6.124, 6.44, cycle) * (1 - step(7.153, 7.875, cycle));
    const attention = clamp(curious + 1.44 * pulse);
    const angle = m.turn - 0.092 * opening;
    const turn = m.yaw + attention * 0.382 - 0.186 * listen - 0.162 * pan + 0.041 * sin(t * 1.12);
    const pitch =
      m.pitch - lift * 0.122 + attention * 0.102 + 0.195 * listen + 0.046 * sin(t * 0.886) + 0.069 * pulse;
    const cat = this.cats[game.skin];
    for (const model of this.cats) model.show(model === cat);
    cat.detail(7);
    cat.place(x, y, z, angle, y);
    cat.pose({
      time: t,
      phase: 0.048,
      run: 0.613 + 0.041 * sin(t * 1.31) - 0.167 * attention,
      gallop: 0,
      speed: 0.86,
      jump: 0,
      look: turn,
      up: pitch,
      menu: true,
      tailUp: 0.671,
      lean: 0.063 + 0.032 * cos(t * 0.81),
      speak: pulse,
    });
    // Leave the face free to move inside the composition. Shifting the film
    // gate avoids the perspective stretch of an off-axis wide-angle lens.
    const pivot = this.aim.set(x - 0.213, y + 0.357, z + 0.135);
    const theta = m.pan + 0.217 * opening + 0.053 * sin(0.474 * t) * this.shake + 0.057 * pan;
    const phi = m.lift + lift * 0.047 + 0.017 * cos(t * 0.539) * this.shake - 0.038 * opening;
    const size = portrait ? clamp(0.864 / asp, 1.76, 2.56) : mix(1.34, 1, fit);
    const focus =
      (m.range + (game.skin === 2 ? 0.066 : game.skin === 3 ? 0.034 : 0)) * size +
      0.139 * opening +
      0.011 * cos(t * 0.47) * this.shake;
    const distance = focus + 0.047;
    cam.position.set(
      pivot.x + distance * sin(theta) * cos(phi),
      pivot.y + distance * sin(phi),
      pivot.z + distance * cos(theta) * cos(phi)
    );
    cam.fov = m.fov;
    cam.lookAt(pivot);
    cam.rotateZ(m.tilt + 0.011 * pan);
    const cx = portrait ? 0.442 : m.x + 0.023 * (1 - fit);
    const cy = portrait ? 0.398 : m.y;
    cam.setViewOffset(
      innerWidth,
      innerHeight,
      (0.5 - cx) * innerWidth,
      (0.5 - cy) * innerHeight,
      innerWidth,
      innerHeight
    );
    g.uniforms.mood.value = 1;
    g.uniforms.focus.value.copy(cat.root.position);
    g.post.lens.value = focus;
    g.post.sharpness.value =
      clamp(innerHeight * (portrait ? 0.011 : 0.021), 4.8, 19.2) * Math.min(1, g.scale);
    g.post.fx.value.set(0, 0, 0);
  }
  runner(game, dt) {
    const c = game.player,
      cam = this.cam,
      portrait = cam.aspect < 1.02,
      race = game.mode === 'race',
      g = this.g;
    const inspecting = game.staged;
    if (this.wasStaged !== inspecting) {
      this.snap = true;
      this.wasStaged = inspecting;
    }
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
    // Ease off the centre line while the player stands still face to face.
    // A manual drag takes precedence. Never rotate the input coordinate frame.
    if (!race) {
      if (Math.abs(game.cameraYaw - this.lastYaw) > 0.0001) this.manual = 3.1;
      this.manual = Math.max(0, this.manual - dt);
      this.lastYaw = game.cameraYaw;
      let actor = null,
        weight = 0;
      if (
        this.shake &&
        !game.field &&
        !this.manual &&
        !game.replay &&
        c.nap < 0.1 &&
        c.speed < 0.37 &&
        dist(c, game.owner) > 2.47
      ) {
        for (const q of game.cats) {
          if (q === c || !(q.listen || q.swipe || q.startled || c.swipe || c.startled)) continue;
          const sep = dist(q, c);
          if (sep > 1.53 || Math.abs(c.y - q.y) > 0.45) continue;
          const ahead = sin(yaw) * (c.x - q.x) + cos(yaw) * (c.z - q.z);
          const priority = step(1.53, 0.66, sep) * step(-0.1, 0.32, ahead);
          if (priority > weight) {
            weight = priority;
            actor = q;
          }
        }
      }
      if (actor && this.groupView < 0.08) {
        const l = cos(yaw) * (actor.x - c.x) - sin(yaw) * (actor.z - c.z);
        this.faceSide = l > 0 ? 1 : -1;
      }
      this.groupView = damp(this.groupView, weight, weight ? 5.6 : 8.1, dt);
      yaw += this.faceSide * this.groupView * (portrait ? 0.483 : 0.946);
    }
    if (this.snap) this.camS = yaw;
    this.camS = dampAngle(this.camS, yaw, inspecting ? 4.6 : race ? 8.4 : 19, dt);
    this.sprint = damp(this.sprint, (c.boosting || game.frenzy > 0) && c.speed > 2.5 ? 1 : 0, 6.12, dt);
    const pitch = race ? 0 : game.pitch;
    const duel = game.mode === 'duel';
    const wideFight = game.field
      ? Math.max(...game.cats.map((q) => (q.out ? 0 : step(1.18, 2.87, dist(c, q)))))
      : 0;
    const baseHeight = game.field
      ? (portrait ? (duel ? 1.29 : 1.817) : duel ? 0.84 : 1.14) + wideFight * 0.638
      : faceCam
        ? 0.459
        : standing
          ? 0.598
          : race
            ? 0.573
            : 0.728;
    let distance = game.field
      ? (duel ? 1.128 : 1.38) + wideFight * 0.416
      : standing
        ? 1.75
        : race
          ? 1.55
          : 1.562;
    let speedFov = (game.field ? (duel ? 53 : 60) + wideFight * 3 : race ? 55 : 58) + this.sprint * 7;
    if (standing) speedFov = 54;
    if (faceCam && !standing && !game.field) {
      speedFov = 51 + this.sprint * 4;
      distance = 1.41;
    }
    if (portrait) {
      speedFov += 12;
      distance += 0.26;
    }
    if (standing) {
      const wide = clamp(1 / cam.aspect - 1, 0, 1.44);
      distance += game.countdown * 0.129 + wide * 0.941;
      speedFov += wide * 2.11;
    }
    const sn = sin(this.camS),
      cs = cos(this.camS);
    let targetY = (faceCam ? 0.26 : race ? 0.317 : 0.25) + c.y * 0.68;
    let originY = baseHeight + c.y * 0.762;
    if (!race) {
      // Keep both faces in frame when the cat looks up at the owner.
      const o = game.owner,
        d = dist(o, c);
      const gaze = -((o.x - c.x) * sn + (o.z - c.z) * cs) / Math.max(0.01, d);
      const watching = game.noOwner
        ? 0
        : (1 - step(2.81, 5.06, d)) * step(0.28, 0.88, gaze) * (1 - step(0.24, 0.53, pitch));
      const rise =
        watching *
        (game.outing ? (portrait ? 0.261 : 0.302) : 0.137 + o.sit * 0.268 + o.stand * 0.181) *
        (1 - step(0.1, 1.08, c.y));
      this.frameOwner = this.snap ? rise : damp(this.frameOwner, rise, 7.3, dt);
      targetY += this.frameOwner;
      originY += this.frameOwner * 0.26;
      distance += this.frameOwner * 0.85;
      speedFov += this.frameOwner * 8;
      originY += sin(pitch) * 1.59;
      distance *= cos(pitch);
      targetY -= pitch * 0.075;
      speedFov -= this.groupView * (portrait ? 4.86 : 10.57);
      originY -= this.groupView * 0.193;
      targetY += this.groupView * 0.061;
      distance -= this.groupView * (portrait ? 0.019 : 0.274);
    }
    if (inspecting) {
      targetY = faceCam ? 0.229 : portrait ? 0.439 : 0.581;
      originY = faceCam ? 0.414 : portrait ? 0.864 : 0.814;
      const narrow = clamp((0.725 - cam.aspect) * 3.39);
      distance = portrait ? 3.09 + 0.61 * narrow : 2.115;
      // Keep both outer cats in shot on tall displays, even on phones with
      // the browser bars hidden. Stay in front of the dining chairs.
      const fit = (2 * Math.atan(1.204 / (Math.max(0.339, cam.aspect) * (distance - 0.341))) * 180) / PI;
      speedFov = portrait ? Math.max(62, fit) : 56;
    }
    let cx = inspecting ? 0.089 : c.x,
      cz = c.z;
    if (game.field) {
      // Frame the active exchange. A cat running along the rail must
      // remain visible even if the other three are across the room.
      const tight = clamp((0.97 - cam.aspect) * 2.1);
      const bx = game.field.x - c.x,
        bz = game.field.z - c.z;
      let ox = duel ? 0 : bx * 0.43,
        oz = duel ? 0 : bz * 0.42,
        mass = duel ? 1.19 : 1.57;
      for (const q of game.cats) {
        if (q === c) continue;
        const w = (duel ? 1 : 1 - step(0.77, 2.03, dist(c, q))) * (q.out ? 0.3 : 1);
        ox += w * (q.x - c.x);
        oz += w * (q.z - c.z);
        mass += w;
      }
      const capX = mix(0.922, duel ? 0.385 : 0.375, tight);
      const dx = clamp(ox / mass, -capX, capX);
      const dz = clamp(oz / mass, duel ? -0.324 : -0.489, 0.545);
      this.duoX = this.snap ? dx : damp(this.duoX, dx, 12, dt);
      this.duoZ = this.snap ? dz : damp(this.duoZ, dz, 12, dt);
      cx += this.duoX;
      cz += this.duoZ;
      targetY += portrait ? 0.063 : 0.012;
      if (portrait) {
        speedFov += tight * (duel ? 2 : 4);
        distance += tight * wideFight * 0.196;
      }
    }
    if (game.outing) {
      const attentive = this.frameOwner * 3;
      originY += attentive * (portrait ? 0.54 : 0.41);
      distance += attentive * 0.184;
    }
    // A seated figure on the circuit is cleared by the high arc over
    // the mattress below. Only a mobile person needs a shorter boom.
    if (!race && game.owner.stand > 0.4 && dist(c, game.owner) < distance + 1.4) {
      const limit = clearBoom(game.person.capsules, c, sn, cs, distance, originY, targetY);
      const influence = step(0.4, 0.745, game.owner.stand);
      distance = mix(distance, limit, influence);
      if (!this.snap && distance < this.boom) distance = Math.max(distance, this.boom - dt * 5.54);
    }
    const p = { x: 0, z: 0 };
    let minHeight = originY;
    // Sample the full camera boom and raise it over low objects.
    for (let d = 0.05; d <= distance + 0.025; d += 0.056) {
      p.x = cx + d * sn;
      p.z = cz + d * cs;
      if (!inspecting && this.blocks.some((b) => touches(p, b, 0.115))) {
        distance = Math.max(0.094, d - 0.13);
        break;
      }
      for (const b of this.low)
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
    this.up = Math.max(this.up, c.y + 1.037 - 0.529 * this.boom);
    this.up = Math.min(2.788, this.up);
    this.fov = this.snap ? speedFov : damp(this.fov, speedFov, 6.6, dt);
    const wobble = (sin(t * 59.3) + 0.418 * cos(t * 86.7)) * this.impact * this.shake;
    const drift = clamp((c.travel ?? c.speed) * 0.33) * this.shake;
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
    if (!race) {
      this.look.x -= sin(game.cameraYaw) * this.groupView * 0.32;
      this.look.z -= cos(game.cameraYaw) * this.groupView * 0.32;
    }
    // A low close-up at the line, then cut on the second count to the
    // entire pack. The normal chase rig keeps settling behind both shots.
    this.closeUp = standing && this.shake && !faceCam && t < 0.901;
    const reaction = inspecting && this.shake && !faceCam && game.verdictTime > 1.08;
    if (this.reaction !== reaction) g.previousTime = -1;
    this.reaction = reaction;
    let focalLength = this.fov;
    let defocus = 0;
    if (game.field) {
      // Look ahead to the actual frustum after clearing furniture. A
      // retreating rival fades out of the fit rather than snapping the zoom.
      const { x, y, z } = this.position;
      const ax = this.look.x - x,
        ay = this.look.y - y,
        az = this.look.z - z;
      const len = Math.hypot(ax, ay, az),
        flat = Math.max(0.001, Math.hypot(ax, az));
      const rightX = -az / flat,
        rightZ = ax / flat,
        upY = flat / len;
      const base = Math.tan((focalLength * PI) / 360);
      let needed = base;
      for (const q of game.cats) {
        if (q.out) continue;
        const weight = 1 - step(1.045, duel ? 2.43 : 1.87, dist(q, c));
        if (!weight) continue;
        const px = q.x - x,
          py = q.y + 0.222 - y,
          pz = q.z - z;
        const depth = Math.max(0.25, (px * ax + py * ay + pz * az) / len);
        const horiz = Math.abs(px * rightX + pz * rightZ) + 0.163;
        const vert = Math.abs(upY * py - ((px * ax + pz * az) * ay) / (flat * len)) + 0.153;
        const span = Math.max(horiz / (cam.aspect * 0.896), vert / 0.673) / depth;
        needed = Math.max(needed, mix(base, span, weight));
      }
      const minFov = clamp((2 * Math.atan(needed) * 180) / PI, focalLength, portrait ? 89 : 79);
      this.fitFov = this.snap ? minFov : damp(this.fitFov, minFov, minFov > this.fitFov ? 15.5 : 3.43, dt);
      focalLength = Math.max(focalLength, this.fitFov);
    }
    const time = game.elapsed - (1 - (game.blend ?? 1)) / 90;
    const q = this.cinema && !standing && !inspecting && this.movie.at(time, c, game, cam.aspect);
    const shot = q?.shot ?? null;
    if (this.shot !== shot) g.previousTime = -1;
    this.shot = shot;
    if (shot) {
      this.position.set(q.x, q.y, q.z);
      this.look.set(q.tx, q.ty, q.tz);
      focalLength = Math.max(
        q.fov,
        (2 * Math.atan((Math.tan((q.fov * PI) / 360) * (game.field ? 0.975 : 1.21)) / cam.aspect) * 180) / PI
      );
      g.post.lens.value = this.position.distanceTo(this.look) - 0.046;
      defocus = clamp(g.target.height * 0.00619, 2, 7.29);
    } else if (reaction) {
      // Cut after the human starts to turn. For a successful bluff the
      // lens is down at the floor, level with the opening eye.
      const win = game.sleepWin;
      const settle = step(0.814, 2.67, game.verdictTime);
      const angle = 0.354 - 0.229 * settle;
      const reach = (portrait ? 0.711 : 0.588) - 0.103 * settle;
      const aimX = c.x - (win ? 0.059 : 0.043),
        aimZ = c.z - (win ? 0.309 : 0.231);
      const y = win ? (portrait ? 0.102 : 0.083) : 0.401;
      this.look.set(aimX, y, aimZ);
      this.position.set(aimX - reach * sin(angle), win ? 0.067 : 0.307, aimZ - reach * cos(angle));
      focalLength = portrait ? 48 : 31;
      g.post.lens.value = reach - 0.039;
      defocus = clamp(innerHeight * 0.017, 4.4, 17) * Math.min(1, g.scale);
    } else if (this.closeUp) {
      const sweep = step(-0.22, 1.37, t);
      const angle = 0.762 - sweep * 0.554;
      const reach = portrait ? 0.523 : 0.516;
      const aimX = cx - 0.004,
        aimZ = cz - 0.213;
      this.look.set(aimX + (portrait ? 0 : -0.076), portrait ? 0.399 : 0.359, aimZ);
      this.position.set(aimX + sin(angle) * reach, 0.321 + sweep * 0.049, aimZ - cos(angle) * reach);
      focalLength = portrait ? 52 : 34;
      g.post.lens.value = reach - 0.025;
      defocus = clamp(innerHeight * 0.012, 4.15, 15.3) * Math.min(1, g.scale);
    } else if (standing && this.shake && !faceCam) {
      const slide = 1 - step(0.843, 2.468, t);
      const arc = slide * (portrait ? 0.226 : 0.612);
      const radius = this.boom + 0.096 * slide;
      this.position.x = cx + radius * sin(arc);
      this.position.z = cz + radius * cos(arc);
      this.position.y += slide * (portrait ? 0.415 : 0.171);
      this.look.x += 0.118 * slide;
      this.look.y += 0.115 * slide;
      if (portrait) {
        const centre = 0.141 * step(0.01, 0.271, game.countdown);
        this.look.x += centre;
        this.position.x += centre;
      }
    }
    cam.position.copy(this.position);
    cam.lookAt(this.look);
    if (!shot) cam.rotateZ((clamp(c.lean, -1, 1) * 0.024 + wobble * 0.25) * this.shake);
    cam.fov = focalLength;
    cam.updateProjectionMatrix();
    g.uniforms.mood.value = reaction ? 0.481 : this.closeUp ? 0.14 : shot ? 0.12 : 0;
    if (!this.closeUp && !reaction && !shot) {
      g.post.lens.value = this.position.distanceTo(this.look);
      if (g.tier === 2) defocus = clamp(g.target.height * 0.00132, 0.66, 1.54) + this.groupView * 1.493;
    }
    const pace = step(0.75, 3.7, c.travel ?? c.speed) * (0.704 + 0.296 * this.sprint);
    g.post.sharpness.value = defocus;
    g.post.fx.value.set(
      standing || inspecting || shot ? 0 : pace * this.shake,
      game.bump * 0.76 + (game.noise > 89 ? 0.114 : 0),
      this.color
    );
    this.snap = false;
  }
  actors(game, t) {
    const aim = game.player;
    const x = this.cam.position.x - aim.x,
      y = this.cam.position.y - aim.y - 0.234,
      z = this.cam.position.z - aim.z;
    const range = x * x + y * y + z * z;
    for (let c of game.cats) {
      const cat = this.cats[c.id],
        me = c === game.player;
      const d = Math.hypot(c.x - this.cam.position.x, c.z - this.cam.position.z);
      const sep = dist(c, game.player);
      const dx = c.x - game.player.x,
        dz = c.z - game.player.z;
      const between = dx * sin(this.camS) + dz * cos(this.camS);
      const lateral = Math.abs(dx * cos(this.camS) - dz * sin(this.camS));
      const dy = c.y - aim.y;
      const distOnRay = (dx * x + dy * y + dz * z) / Math.max(0.01, range);
      const intruder =
        distOnRay > 0.23 &&
        distOnRay < 1.16 &&
        (dx - x * distOnRay) ** 2 + (dy - y * distOnRay) ** 2 + (dz - z * distOnRay) ** 2 < 0.0321;
      const nearCam = this.photo
        ? intruder || (d < 0.219 && Math.abs(y - dy) < 0.21)
        : this.shot
          ? intruder || (d < 0.416 && Math.abs(y - dy) < 0.38)
          : !game.field &&
            !this.closeUp &&
            !me &&
            ((d < 0.84 && sep > 0.39) || (between > 0.28 && lateral < 0.249 && d < this.boom - 0.18)) &&
            Math.abs(c.y - game.player.y) < 0.51;
      if (
        !me &&
        (nearCam || d > 14.78 || this.g.visibility.hidden(this.cam.position, c.x, c.z, 0.731, c.y + 0.644))
      ) {
        cat.show(false);
        continue;
      }
      cat.show(true);
      const tier = this.g.tier;
      // Allow a small hysteresis band. A bobbing stride near a threshold
      // must not keep switching topology. Promote faces and photo poses below.
      const range3D = Math.hypot(d, this.cam.position.y - c.y - 0.244);
      const height =
        (this.g.target.height * 0.254 * Math.abs(this.cam.projectionMatrix.elements[5])) /
        Math.max(0.07, range3D);
      const full = tier === 2 || (tier === 1 && height > (cat.rig.level === 0 ? 184 : 212));
      const medium = height > (cat.rig.level === 2 ? 94 : 76);
      const shells = me ? (tier === 2 ? 5 : tier + 2) : d < 2.82 ? tier + 1 : medium && tier > 0 ? 2 : 1;
      const level = me ? (full ? 0 : 1) : d < 2.84 && tier === 2 ? 0 : medium && tier > 0 ? 1 : 2;
      if (me && (this.closeUp || this.reaction || (this.photo && tier > 0))) cat.detail(7);
      else if (me && this.shot && tier === 2 && d < 1.83) cat.detail(6);
      else if (!me && this.groupView > 0.35 && d < 2.49 && tier === 2 && sep < 1.16) cat.detail(5, 0);
      else cat.detail(shells, level);
      cat.place(c.x, c.y, c.z, c.angle, c.ride >= 0 ? game.robots[c.ride].h : c.floor);
      const idle = game.phase === 'countdown';
      const travel = game.phase === 'playing' ? (c.travel ?? c.speed) : c.speed;
      const walk = clamp(travel * 1.41) * (1 - c.nap);
      const react = game.staged && me && game.slept;
      const vt = game.verdictTime;
      const peek = react && game.sleepWin ? step(1.261, 1.554, vt) * (1 - step(2.067, 2.326, vt)) : 0;
      const call = react && !game.sleepWin ? step(1.288, 1.466, vt) * (1 - step(1.793, 2.02, vt)) : 0;
      const speaking = Math.max(call, c.act.jaw);
      const ready = idle ? 0.09 : 0;
      let look = idle ? 0.118 * sin(t * 3.2 + c.i * 2.1) : 0;
      if (this.closeUp && me) look = 0.055 - 0.29 * step(0, 0.63, t);
      if (game.phase === 'inspect')
        look = (1 - c.nap) * (0.24 - 0.181 * step(0.938, 1.331, vt)) + 0.052 * peek;
      if (game.mode === 'free' && travel < 0.09 && c.nap < 0.03) look = 0.26 * sin(t * 1.41 + 0.94 * c.i);
      if (game.mode === 'free') {
        const idleWeight = me ? 1 - step(0.01, 0.427, Math.abs(c.attention) + Math.abs(c.lift)) : 0.32;
        look = (1 - c.nap) * (c.attention + look * idleWeight);
      }
      cat.pose({
        time: t,
        action: c.act,
        fluff: c.fluff,
        sprawl:
          game.field && c.out
            ? (c.i % 2 ? 1 : -1) * step(2.208, 1.796, c.out) * step(0.078, 0.525, c.out)
            : 0,
        aim: c.aim,
        phase: c.phase,
        terrain: cat.stance.begin(game, c),
        run: Math.max(c.jump * 0.79, walk, ready),
        gallop: step(1.46, 2.38, travel),
        speed: travel,
        land: idle
          ? 0.83 * step(1.98, 2.668, t)
          : sin(clamp(c.land / 0.214) * PI) +
            0.83 * (1 - step(0, 0.176, game.elapsed)) * (game.mode === 'race' ? 1 : 0),
        rise: clamp(c.vy * 0.25, -1, 1),
        jump: c.jump,
        lean: c.lean,
        look,
        sleep: c.nap,
        peek,
        speak: speaking,
        swipe: c.swipe > 0 ? 1 - c.swipe / swipeDuration : 0,
        stumble: clamp(c.stumble / 0.42),
        up: Math.min(
          0.706,
          0.23 * speaking + 0.075 * clamp(c.vy * 0.38) + 0.08 * peek + c.lift * (1 - c.nap)
        ),
        tailUp: idle ? -1.18 : -0.34 * (1 - walk),
      });
      const shadowOK =
        !(
          c.floor >= bed.h - 0.035 &&
          Math.abs(c.x - bed.x) < bed.w * 0.5 + 0.058 &&
          Math.abs(c.z - bed.z) < bed.d * 0.5 + 0.073
        ) &&
        (c.floor > 0 || c.y < 1.31);
      cat.shadow.visible = shadowOK;
    }
  }
  frame(game, t, dt) {
    const menu = game.phase === 'menu';
    this.g.post.fade.value = game.transition;
    this.impact = damp(this.impact, 0, 9, dt);
    this.kick = damp(this.kick, 0, 10, dt);
    this.color = damp(this.color, 0, 4.9, dt);
    if (menu) this.title(game, t, dt);
    else {
      if (this.photo) this.photo.frame(game);
      else this.runner(game, dt);
      this.actors(game, t);
    }
    this.home.compress(game);
    this.home.robots(game.robots);
    this.arena.frame(game, this.home, t, !!this.photo);
    this.home.screens(game, t);
    if (this.owner) {
      this.owner.root.visible = !game.noOwner;
      if (!game.noOwner)
        this.owner.pose(
          game.owner,
          game.person,
          bed,
          t,
          game.mode === 'free' ? game.player : null,
          game.player
        );
      else if (!game.field) this.g.uniforms.lights.value[this.owner.fill].y = -12;
    }
    this.things.update(game, t, dt, this.faceCam, !!this.photo || this.cinema);
    this.flair.frame(game, t, dt, this.photo ? 0 : this.sprint * this.shake);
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
    if (game.field && mapId >= 2) {
      const ceiling = this.g.uniforms.lights.value[this.home.ownerFill];
      dir.set(ceiling.x - f.x, ceiling.y, ceiling.z - f.z);
    } else if (mapId === 0) dir.set(x, 1, z);
    else {
      dir.copy(this.g.uniforms.sunDir.value);
      dir.y += 0.261;
    }
    this.g.uniforms.castStrength.value = this.g.tier === 0 ? 0 : menu ? 0.315 : 0.479;
    this.g.render(t);
  }
  speechPoint(cat) {
    const x = cat.x - sin(cat.angle) * 0.198,
      z = cat.z - cos(cat.angle) * 0.198;
    return this.project(x, cat.y + 0.559 + 0.043 * cat.act.arch - 0.278 * cat.nap, z);
  }
  ownerHead() {
    if (!this.owner) return { visible: false };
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
