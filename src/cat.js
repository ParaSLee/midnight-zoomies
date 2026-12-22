import * as T from 'three';
import { TAU, PI, sin, cos, clamp, mix, step, mod } from './math.js';
import { group, loft } from './mesh.js';
import { V } from './graphics.js';
import { furMaterial, furMesh, fineHair } from './fur.js';
import { buildHead } from './face.js';
import { pawTarget, swipeReach, backLength, headDepth, swayAt } from './gait.js';
import { coats } from './coats.js';
import { buildBreed } from './breed.js';
import { Stance } from './stance.js';
import { Rig, unpack, detailLevels } from './rig.js';
import skin from './assets/cat.bin';

import reduced from './assets/detail.bin';
const body = detailLevels(unpack(skin), reduced);
const bind = [
  V(0, 0.25, -0.134),
  V(0, 0.251, 0),
  V(0, 0.254, 0.134),
  V(0, 0.31, -0.186),
  V(0, 0.387, -0.222),
  V(-0.048, 0.425, -0.219),
  V(0.048, 0.425, -0.219),
];
for (let pair = 0; pair < 2; pair++) {
  for (const side of [-1, 1]) {
    const x = side * 0.05;
    if (pair) bind.push(V(x, 0.254, 0.134), V(x, 0.149, 0.111), V(x, 0.087, 0.189), V(x, 0.022, 0.172));
    else bind.push(V(x, 0.235, -0.163), V(x, 0.151, -0.117), V(x, 0.06, -0.135), V(x, 0.022, -0.144));
  }
}
bind.push(V(0, 0.359, -0.233));
const euler = new T.Euler(),
  rot = new T.Quaternion();
const a = V(),
  b = V(),
  tmp = V();
const paw = {};
const local = new T.Matrix4(),
  world = new T.Matrix4();
function toPoint(m, anchor, target) {
  tmp.copy(anchor).applyMatrix4(m);
  m.setPosition(target.x - tmp.x, target.y - tmp.y, target.z - tmp.z);
}
function pose(m, joint, p, pitch = 0, yaw = 0, roll = 0, height = 1, width = 1, depth = 1) {
  m.makeRotationFromEuler(euler.set(pitch, yaw, roll, 'YXZ'));
  if (height !== 1 || width !== 1 || depth !== 1) m.scale(tmp.set(width, height, depth));
  toPoint(m, bind[joint], p);
}

// Rotate about the rest pivot, stretching only along the bone axis. Besides
// preventing collapsed elbows, this preserves the thickness of the upper leg.
function segment(m, i, start, end) {
  a.subVectors(bind[i + 1], bind[i]);
  b.subVectors(end, start);
  const k = clamp(b.length() / a.length(), 0.71, 1.27) - 1;
  a.normalize();
  b.normalize();
  rot.setFromUnitVectors(a, b);
  m.makeRotationFromQuaternion(rot);
  const c = m.elements;
  for (let j = 0; j < 3; j++) {
    const f = j === 0 ? a.x * k : j === 1 ? a.y * k : a.z * k;
    c[j * 4] += b.x * f;
    c[j * 4 + 1] += b.y * f;
    c[j * 4 + 2] += b.z * f;
  }
  toPoint(m, bind[i], start);
}

// Two-link solve in the leg's sagittal plane. The elbow points backward, the
// knee forward. The mobile shoulder blade increases effective stride length.
function solveJoint(out, start, end, length0, length1, bend, side) {
  const y = end.y - start.y,
    z = end.z - start.z;
  const d = Math.max(0.028, Math.hypot(y, z));
  const ratio = clamp((length0 * length0 - length1 * length1 + d * d) / (2 * d * d), 0.24, 0.76);
  const rise = Math.sqrt(Math.max(0.000096, length0 * length0 - ratio * ratio * d * d)) * bend;
  out.set(
    mix(start.x, end.x, ratio) + side * 0.003,
    start.y + y * ratio + (z / d) * rise,
    start.z + z * ratio - (y / d) * rise
  );
}
function tailSection(p, i, [x, y, z, w, h, r], c, s) {
  p[i] = x + w * (c * cos(h) - s * sin(r) * sin(h));
  p[i + 1] = y + w * s * cos(r);
  p[i + 2] = z - w * (c * sin(h) + s * sin(r) * cos(h));
}
export class Cat {
  constructor(g, id = 0) {
    this.g = g;
    this.id = id;
    this.coat = coats[id];
    this.fur = furMaterial(g, id);
    this.root = group(g.scene);
    this.rig = new Rig(buildBreed(body, id), 24);
    this.stance = new Stance();
    this.tail = loft(15, 28, 5);
    this.furs = [furMesh(this.root, this.rig.geo, this.fur), furMesh(this.root, this.tail.geo, this.fur, 5)];
    this.joints = bind.map((p) => p.clone());
    this.tailPoints = Array.from({ length: 15 }, () => [0, 0, 0, 0, 0, 0]);
    buildHead(this);
    this.shadow = group(g.scene);
    g.shadow(this.shadow, 0, 0, 0.475, 1.05, 0, 0.54);
    g.shadow(this.shadow, 0, -0.04, 0.354, 0.79, 0.002, 0.55);
    this.stepShadows = Array.from({ length: 4 }, () => g.shadow(this.shadow, 0, 0, 0.137, 0.178, 0.003, 0.7));
    this.pose({ save: true });
  }
  detail(n, level = 0) {
    this.rig.setDetail(level);
    if (this.layers === n) return;
    this.layers = n;
    if (this.id === 2) n = 1;
    if (n >= 5) this.strands ??= fineHair(this);
    if (this.strands) this.strands.visible = n >= 5;
    const shells = n > 5 ? 3 : Math.min(n, 4);
    for (const o of this.furs) o.count = shells;
    this.fur.uniforms.shellCount.value = shells;
    this.head.visible = n > 1;
  }
  show(visible) {
    this.root.visible = this.shadow.visible = visible;
  }
  place(x, y, z, yaw = 0, floor = 0) {
    this.root.position.set(x, y, z);
    this.root.rotation.set(0, yaw, 0, 'YXZ');
    this.shadow.position.set(x, floor + 0.002, z);
    this.shadow.rotation.y = yaw;
    this.shadow.scale.setScalar(1 + clamp(y - floor) * 0.21);
    this.shadow.children.forEach((o, i) => {
      o.opacity = (i === 0 ? 0.58 : i === 1 ? 0.53 : 0.75) * (1 - 0.82 * clamp((y - floor) * 1.5));
      if (i > 1) o.visible = y - floor < 0.065;
    });
  }
  pose({
    time = 0,
    phase = 0,
    run = 0,
    gallop = 1,
    speed = 3.35,
    jump = 0,
    rise = 0,
    lean = 0,
    look = 0,
    up = 0,
    sleep = 0,
    speak = 0,
    swipe = 0,
    aim = null,
    action = null,
    fluff = 0,
    sprawl = 0,
    save = false,
    menu = false,
    stumble = 0,
    blink = 0,
    peek = 0,
    tailUp = 0,
    land = 0,
    terrain = null,
  } = {}) {
    const t = time + this.id * 0.712;
    const { build, tail } = this.coat;
    const black = this.id === 4,
      calico = this.id === 5;
    // A defeated cat tips onto its flank, draws the forepaws up to its
    // chest, pedals the hind legs and rolls back before standing again.
    const grip = action?.roll || 0;
    const standing = action?.stand || 0;
    const held = action?.held || 0;
    const reach = action?.reach || 0;
    const fall = Math.max(Math.abs(sprawl), Math.abs(grip));
    const tumble = grip * 1.38 + sprawl * (1.781 + 0.103 * sin(t * 9.9));
    this.root.rotation.z = tumble;
    if (fall) {
      sleep *= 1 - 0.78 * fall;
      lean *= 1 - fall;
      const shift = sin(tumble) * 0.217;
      this.root.position.x += cos(this.root.rotation.y) * shift;
      this.root.position.z -= sin(this.root.rotation.y) * shift;
      look -= sprawl * 0.278 + grip * 0.49;
      up += Math.abs(sprawl) * 0.11 - Math.abs(grip) * 0.68;
    }
    const bare = this.id === 2,
      rex = this.id === 3;
    const lift = bare ? 0 : fluff * (1 - sleep);
    const width = build + (calico ? 0.071 : 0) + lift * 0.184;
    const faceWidth = black ? 1.107 : calico ? 1.071 : rex ? 1.048 : 1 + (build - 1) * 0.68;
    const effect = (1 - sleep) * (1 - jump * 0.42);
    const arch = (action?.arch || 0) * effect * (1 - 0.77 * standing);
    const pin = (action?.pin || 0) * effect;
    const recoil = (action?.flinch || 0) * effect;
    const stamp = (action?.stamp || 0) * effect;
    const wash = (action?.groom || 0) * effect;
    const side = aim?.side ?? -1;
    look += (action?.twist || 0) * effect + wash * 0.169;
    up += 0.22 * recoil - 0.149 * arch - wash * (0.71 + 0.084 * cos(27 * (action?.age || 0)));
    blink = Math.max(blink, action?.blink || 0);
    const P = this.joints,
      M = this.rig.bones;
    const fast = run * gallop * (1 - jump);
    const walk = run * (1 - gallop) * (1 - jump);
    const f = phase * TAU;
    const breath = 0.0035 * sin(t * 3.38) * (1 - run * 0.7);
    const high = (1 - 0.37 * sleep) * (1 + (build - 1) * 0.53 + lift * 0.151);
    if (terrain) this.shadow.position.y = Math.max(this.shadow.position.y, terrain.surface + 0.002);
    const slash = swipeReach(swipe);
    const brace = aim?.clap ? slash : 0;
    const compression =
      (action?.tuck || 0) * 0.096 +
      0.064 * held -
      0.025 * reach -
      0.033 * brace -
      0.06 * jump * recoil +
      land * 0.043 +
      stumble * 0.039 +
      (aim ? 0.009 : 0.031) * slash -
      0.041 * stamp -
      0.012 * arch +
      0.022 * wash;
    const frontY =
      0.168 * standing +
      mix(
        0.25 +
          breath +
          fast * (-0.009 - 0.029 * cos(f - 0.85)) +
          0.007 * walk * sin(2 * f - 0.52) -
          compression -
          0.012 * jump +
          0.051 * jump * rise,
        0.088,
        sleep
      );
    const rearY =
      -0.016 * standing +
      mix(
        0.254 +
          breath * 0.58 +
          fast * (0.002 + 0.028 * cos(f - 0.92)) -
          0.006 * walk * sin(2 * f) -
          compression * 0.59 -
          0.009 * jump -
          0.042 * jump * rise +
          0.018 * arch -
          0.024 * recoil,
        0.104,
        sleep
      );
    const half = backLength(fast, f, jump, sleep, arch, recoil) - 0.039 * standing;
    const spine =
      (frontY + rearY) * 0.5 +
      0.028 * fast * (0.18 - cos(f + 0.82)) -
      0.016 * jump +
      0.009 * sleep +
      0.073 * arch;
    const sway = swayAt(walk, f, lean, aim, slash, wash);
    P[0].set(sway, frontY, -half);
    P[1].set(-0.012 * lean, spine, 0);
    P[2].set(-0.006 * walk * sin(f), rearY, half);
    pose(M[0], 0, P[0], (frontY - spine) * 2.1, 0.12 * lean, -0.16 * lean, high, width);
    pose(M[1], 1, P[1], (frontY - rearY) * 2.67, 0.1 * lean, -0.09 * lean, high, width + 0.074 * arch);
    pose(M[2], 2, P[2], (spine - rearY) * 2.1, -0.065 * lean, -0.028 * lean, high, width);

    const nod = 0.06 * fast * sin(f - 0.45) + 0.038 * walk * sin(f * 2) + 0.023 * sin(t * 1.65) * (1 - run);
    const pitch =
      up -
      0.338 * standing -
      0.346 * held +
      nod -
      (aim ? 0.057 : 0.361) * (swipe ? sin(swipe * PI) : 0) +
      0.329 * jump * rise -
      0.043 * run -
      0.18 * stumble -
      0.06 * sleep;
    const yaw = look + (aim ? -side * 0.195 : 0.086) * slash + 0.12 * lean + 0.15 * sleep;
    const roll = -0.11 * lean + 0.071 * sleep + 0.041 * peek - (action?.twist || 0) * 0.5 + 0.09 * wash;
    const headY =
      0.139 * standing +
      mix(
        0.385 +
          breath +
          fast * (-0.061 - 0.016 * cos(f - 0.83)) -
          0.044 * walk -
          0.061 * jump +
          0.052 * jump * rise -
          compression * 0.72 -
          (aim ? -0.021 : 0.028) * slash -
          0.026 * recoil +
          0.054 * jump * recoil +
          up * 0.032,
        0.077 + 0.013 * peek,
        sleep
      );
    P[4].set(
      sway - 0.062 * sin(yaw),
      headY,
      -headDepth(half, run, jump, sleep, recoil, arch, brace) + 0.048 * standing
    );
    P[3].lerpVectors(P[0], P[4], 0.54);
    pose(
      M[3],
      3,
      P[3],
      -0.31 * run - 0.35 * sleep + 0.12 * rise * jump,
      yaw * 0.5,
      roll * 0.57,
      high,
      calico ? 1.308 : width
    );
    pose(
      M[4],
      4,
      P[4],
      pitch,
      yaw,
      roll,
      black ? 1.052 : rex ? 0.936 : 1,
      faceWidth,
      black ? 0.956 : rex ? 0.894 : 1
    );
    this.head.matrix.copy(M[4]);
    this.head.matrixWorldNeedsUpdate = true;
    world.makeRotationFromEuler(this.root.rotation).multiply(M[4]);
    const uniforms = this.fur.uniforms;
    uniforms.headBasis.value.setFromMatrix4(world);
    uniforms.wind.value = run;
    uniforms.arch.value = uniforms.posture.value = arch;
    uniforms.liftHair.value = lift;
    // The raised guard hairs are visible on rivals and low quality too.
    if (!this.strands && lift > 0.094) this.strands = fineHair(this);
    if (this.strands) this.strands.visible = this.layers >= 5 || lift > 0.094;
    this.sweep.value = run * 0.028 - 0.021 * speak - 0.013 * slash + 0.004 * sin(t * 2.73) + 0.023 * sleep;
    const closing = step(0.104, 0, Math.abs(mod(t + 0.384, 4.82) - 2.78));
    uniforms.peek.value = peek;
    uniforms.closed.value = clamp(sleep * 1.29 + Math.max(blink, closing) + stumble * 0.59 + run * 0.056);
    // Look toward the next sound just before the head turns, then refocus.
    const eyeTime = mod(time + 0.381, 9.674);
    const glance = menu
      ? step(2.261, 2.412, eyeTime) -
        step(3.033, 3.418, eyeTime) -
        0.58 * (step(5.931, 6.091, eyeTime) - step(6.504, 6.866, eyeTime))
      : 0;
    uniforms.glance.value.set(
      0.0024 * look + 0.00057 * sin(t * 1.29) - 0.00214 * glance,
      0.0012 * up + 0.00038 * sin(t * 1.33) + 0.00081 * glance
    );
    const day = this.g.uniforms.skyStyle.value !== 0;
    uniforms.pupil.value =
      (day ? 0.314 : 0.533) -
      0.063 * this.g.uniforms.lightLevel.value +
      0.017 * sin(t * 1.37) +
      0.038 * speak +
      0.021 * blink +
      0.097 * arch +
      (black ? 0.025 : calico ? -0.022 : 0) +
      0.068 * recoil;
    uniforms.call.value = speak;
    for (let i = 5; i <= 6; i++) {
      const twitch = Math.pow(Math.max(0, sin(2.8 * t + i * 1.53)), 18) * sin(23 * t) * 0.19;
      pose(
        local,
        i,
        bare || rex
          ? b
              .copy(bind[i])
              .addScaledVector(a.set(i === 5 ? -1 : 1, rex ? -1.1 : -0.342, -0.28), rex ? 0.009 : 0.006)
          : bind[i],
        0.44 * run + 0.12 * sleep + 0.09 * stumble + 0.12 * peek + 0.536 * pin + (calico ? 0.102 : 0),
        twitch + (i === 5 ? 1 : -1) * 0.297 * pin,
        (i === 5 ? 1 : -1) *
          (0.13 * run +
            0.22 * sleep +
            twitch +
            0.398 * pin +
            (calico ? 0.168 : rex ? 0.213 : bare ? 0.082 : 0)),
        black ? 0.91 : calico ? 0.89 : bare ? 1.592 : rex ? 1.323 : 1,
        bare ? 1.378 : rex ? 1.456 : 1,
        bare ? 1.146 : rex ? 1.296 : 1
      );
      M[i].multiplyMatrices(M[4], local);
    }
    pose(local, 23, bind[23], -0.21 * speak);
    M[23].multiplyMatrices(M[4], local);
    for (let leg = 0; leg < 4; leg++) {
      const rear = leg >= 2,
        side = leg % 2 === 0 ? -1 : 1;
      const i = 7 + leg * 4;
      const joint = P[i],
        knee = P[i + 1],
        wrist = P[i + 2],
        foot = P[i + 3];
      pawTarget(paw, leg, phase, speed, run, gallop, jump, rise, sleep, swipe, aim, action);
      if (sprawl) {
        const kick = 0.5 + 0.5 * sin(time * 15.77 + leg * Math.PI);
        paw.y = mix(paw.y, rear ? 0.041 + 0.112 * kick : 0.124 + 0.031 * kick, fall);
        paw.z = mix(paw.z, rear ? 0.057 + 0.087 * kick : -0.211 + 0.041 * kick, fall);
        paw.curl = mix(paw.curl, rear ? -0.339 : -0.761, fall);
      }
      const { x, y, z, curl, outside, lift } = terrain && !fall ? terrain.support(paw) : paw;
      foot.set(x, y, z);
      const advance = clamp((z - bind[i + 3].z) * 0.31, -0.067, 0.067);
      if (rear) {
        joint.set(side * (0.05 + 0.022 * outside) + P[2].x, rearY, half + advance * 0.6);
        const tilt = 0.22 + clamp((joint.z - z) * 3.11, -0.81, 0.91) + lift * 0.75 + 0.69 * sleep;
        wrist.set(foot.x, y + 0.068 * cos(tilt), z + 0.068 * sin(tilt));
        solveJoint(knee, joint, wrist, 0.107, 0.102, -1, side);
      } else {
        joint.set(
          side * 0.054 + sway + (aim?.leg === leg ? side * 0.031 * slash : 0),
          frontY - 0.015 - 0.016 * run,
          -half - 0.026 + advance * (1 - 0.27 * jump)
        );
        const tilt = clamp((joint.z - z) * 3.47, -0.69, 0.93) + 0.22 + 0.53 * sleep + curl * 0.36;
        wrist.set(foot.x, y + 0.04 * cos(tilt), z + 0.04 * sin(tilt));
        solveJoint(knee, joint, wrist, 0.098, 0.096, 1, side);
      }
      if (sleep) {
        knee.z = mix(knee.z, rear ? -0.013 : -0.048, sleep);
        knee.y = mix(knee.y, 0.052, sleep);
        knee.x += side * 0.019 * sleep;
        wrist.z = mix(wrist.z, rear ? 0.146 : -0.194, sleep);
        wrist.y = mix(wrist.y, 0.034, sleep);
      }
      segment(M[i], i, joint, knee);
      segment(M[i + 1], i + 1, knee, wrist);
      segment(M[i + 2], i + 2, wrist, foot);
      pose(M[i + 3], i + 3, foot, curl, -side * 0.04);
      const shadow = this.stepShadows[leg];
      const floor = terrain && !fall ? paw.level : this.shadow.position.y;
      if (fall > 0.11) shadow.visible = false;
      const offset = floor - this.shadow.position.y;
      shadow.position.set(foot.x, 0.0023 + offset, z - 0.009);
      shadow.opacity *=
        (1 - step(0.021, 0.106, this.root.position.y + y - floor)) *
        (1 - step(0.027, 0.128, Math.abs(offset)));
    }
    this.rig.update();
    if (fall) {
      // Project the actual skinned silhouette into floor space, so the
      // narrower Sphynx can roll without floating like the longhair.
      const pos = this.rig.geo.attributes.position.array,
        ids = this.rig.used;
      const s = sin(tumble),
        co = cos(tumble);
      let low = Infinity;
      for (let i = 0, n = ids ? ids.length : pos.length / 3; i < n; i++) {
        const j = (ids ? ids[i] : i) * 3;
        low = Math.min(low, pos[j] * s + pos[j + 1] * co);
      }
      this.root.position.y += 0.003 * fall - low;
    }

    // A travelling wave lags the pelvis. The tip curls independently at rest.
    let { x: tx, y: ty, z: tz } = tmp.set(0, 0.266, 0.176).applyMatrix4(M[2]);
    for (let i = 0; i < this.tailPoints.length; i++) {
      const u = i / (this.tailPoints.length - 1);
      const wave = sin(t * 3.27 - 4.2 * u);
      let r = 0.814 + 0.111 * wave - 0.81 * step(0.59, 1, u) + 0.91 * tailUp;
      r = mix(r, -0.371 + 0.39 * u + 0.18 * sin(f - 4 * u) + 0.24 * tailUp, run);
      r += jump * (0.34 * u - 0.23 * rise);
      r += arch * (1.024 - 0.847 * u + 0.28 * sin(time * 25 - 2 * u)) + wash * 0.32 * (1 - u);
      r = mix(r, 1.164 - 0.438 * step(0.719, 1, u) + 0.114 * sin(21 * t - u * 8), lift * 0.763);
      r = mix(r, -0.65 * (1 - step(0, 0.46, u)), sleep);
      r *= step(-0.04, 0.24, u);
      let h =
        (0.37 + 0.12 * run) * wave +
        0.136 * (1 - run) +
        0.91 * lean * step(0, 0.86, u) +
        sleep * 3.56 * u +
        arch * 0.45 * sin(time * 14.45 - 4.72 * u);
      if (fall) {
        r = mix(r, 0.081 + 0.31 * sin(t * 5.42 - 3 * u), fall);
        h = mix(h, Math.sign(sprawl) * (0.591 + 0.33 * wave) * step(0.06, 0.53, u), fall);
      }
      const w = (0.0203 - 0.0076 * u + 0.0095 * (1 - step(0.0, 0.22, u))) * (1 - 0.99 * step(0.889, 1, u));
      const point = this.tailPoints[i];
      point[0] = tx;
      point[1] = ty;
      point[2] = tz;
      point[3] =
        w *
        (tail +
          (bare ? 0 : 0.345 * arch + lift * (0.911 + 0.776 * sin(PI * u))) +
          (calico ? 0.418 * sin(PI * u) : 0));
      point[4] = h;
      point[5] = r;
      const dx = 0.029 * sin(h) * cos(r),
        dy = 0.029 * sin(r),
        dz = 0.029 * cos(h) * cos(r);
      if (terrain && (terrain.near.length || terrain.soft.length || terrain.robot)) {
        const next = terrain.tail(tx, ty, tz, dx, dy, dz, point[3]);
        const rise = next.y - ty;
        const side = next.x - tx,
          back = next.z - tz;
        const turn = Math.atan2(side, back);
        point[4] = h + Math.atan2(sin(turn - h), cos(turn - h));
        point[5] = Math.atan2(rise, Math.hypot(side, back));
        tx = next.x;
        ty = next.y;
        tz = next.z;
      } else {
        tx += dx;
        ty = Math.max(0.023, ty + dy);
        tz += dz;
      }
    }
    this.tail.update(this.tailPoints, tailSection, save);
  }
}
