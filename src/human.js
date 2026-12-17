import { Vector3, Quaternion, Matrix4, Euler } from 'three';
import { angleDiff, clamp, mix, mod, sin, cos, step, PI, dist, damp } from './math.js';
import { bytes } from './rig.js';
import motion from './assets/motion.js';

const { parents, points, walk, run, soles } = JSON.parse(new TextDecoder().decode(bytes(motion)));
const V = (x, y, z) => new Vector3(x, y, z);
const bind = points.map((a) => V(...a));
const xyz = new Euler(),
  q = new Quaternion(),
  r = new Quaternion(),
  v = V(),
  v2 = V();
const hip = V(),
  knee = V(),
  foot = V(),
  origin = V();
const anchor = V(),
  wrist = V(),
  elbow = V();
const armMatrices = [new Matrix4(), new Matrix4(), new Matrix4()];

export function sleepPoint(bed) {
  return { x: bed.x + Math.min(0.491, bed.w * 0.5 - 0.96), z: bed.z + bed.d * 0.5 - 0.518 };
}
export function standPoint(bed) {
  return { x: sleepPoint(bed).x, z: bed.z + bed.d * 0.5 + 0.359 };
}
export function leaveBed(o, bed, progress) {
  const p = sleepPoint(bed),
    goal = standPoint(bed);
  // Pivot on the mattress first. Only move the hips over the feet once both
  // soles have found the floor. Reversing the same curve returns to bed.
  const turn = step(0.017, 0.505, progress);
  const rise = step(0.542, 0.984, progress);
  o.stand = progress;
  o.x = p.x + 0.062 * sin(PI * turn);
  o.z = mix(mix(p.z, goal.z - 0.357, turn), goal.z, rise);
  o.yaw = -0.5 * PI * (1 - turn);
}

// Turn in small steps before translating. At a bend, decelerate in advance
// and start turning while the leading foot is in swing. The distances below
// match the captured foot travel, measured in metres per animation cycle.
export function stepToward(o, next, dt, wanted, following = null, look = null) {
  const d = dist(o, next);
  const atRest = wanted === 0 || d < 0.012;
  const target = atRest && look ? look : next;
  let heading = dist(o, target) < 0.016 ? o.yaw : Math.atan2(target.x - o.x, target.z - o.z);
  if (following && !atRest) {
    const turn = angleDiff(heading, Math.atan2(following.x - next.x, following.z - next.z));
    wanted *= 1 - (1 - step(0.065, 0.628, d)) * step(0.13, 1.675, Math.abs(turn)) * 0.686;
    heading += turn * (1 - step(0, 0.236, d)) * 0.494;
  }
  const difference = angleDiff(o.yaw, heading);
  const pivot = clamp(difference * (1 - Math.exp(-10.71 * dt)), -4.309 * dt, 4.309 * dt);
  o.yaw += pivot;
  const alignment = 1 - step(0.262, 1.17, Math.abs(difference));
  if (!following) {
    const braking = Math.max(0, d - 0.096 * o.motion);
    wanted = Math.min(wanted, Math.sqrt(braking * 5.88), d * 4.12 + 0.061);
  }
  let speed = damp(o.motion || 0, atRest ? 0 : wanted * alignment, alignment < 0.352 ? 16 : 7.91, dt);
  if (Math.abs(difference) > 1.282 || d < 0.012) speed = 0;
  const len = Math.min(d, speed * dt);
  if (len > 0) {
    o.x += ((next.x - o.x) * len) / d;
    o.z += ((next.z - o.z) * len) / d;
  }
  o.motion = len / dt;
  o.yawRate = damp(o.yawRate || 0, pivot / dt, 19, dt);
  o.turning = Math.abs(o.yawRate);
  o.speed = Math.max(o.motion, 0.161 * o.turning);
}

function sample(clip, cycle, out, offset, alpha) {
  const phase = mod(cycle, 1) * clip.length;
  const i = Math.floor(phase),
    f = phase - i,
    left = clip[i],
    right = clip[(i + 1) % clip.length];
  offset.lerp(v.fromArray(left).lerp(v2.fromArray(right), f), alpha);
  for (let j = 0; j < out.length; j++) {
    q.fromArray(left, 3 + j * 4).slerp(r.fromArray(right, 3 + j * 4), f);
    out[j].slerp(q, alpha);
  }
}
function matrix(out, rotation, anchor, target) {
  out.makeRotationFromQuaternion(rotation);
  v.copy(anchor).applyQuaternion(rotation);
  out.setPosition(target.x - v.x, target.y - v.y, target.z - v.z);
}
function aim(m, idx, from, to) {
  v.subVectors(bind[idx + 1], bind[idx]).normalize();
  v2.subVectors(to, from).normalize();
  q.setFromUnitVectors(v, v2);
  matrix(m, q, bind[idx], from);
}
function ground(bones, feet) {
  let floor = 1;
  for (let j = 0; j < soles.length; j++) {
    let level = 1;
    for (const sample of soles[j]) {
      let y = 0;
      for (let k = 3; k < sample.length; k += 2) {
        const m = bones[sample[k]].elements;
        y += (sample[0] * m[1] + sample[1] * m[5] + sample[2] * m[9] + m[13]) * sample[k + 1];
      }
      level = Math.min(level, y);
    }
    feet[j].height = level;
    floor = Math.min(level, floor);
  }
  return floor;
}
// The ankle describes a short arc around the hip during a pivot. Its backward
// travel exactly cancels translation and yaw over the planted part of the step.
function shortStep(o, foot, side) {
  const rate = Math.max(0.554, o.hz || 0);
  const phase = mod(o.cycle + (side === 1 ? -0.226 : 0.274), 1);
  const split = 0.56;
  const swing = clamp((phase - split) / (1 - split));
  const air = sin(PI * swing);
  const smooth = step(0, 1, swing);
  const elapsed = (phase - split * 0.5 - smooth) / rate;
  const angle = clamp(-(o.yawRate || 0) * elapsed, -0.683, 0.683);
  const x = foot.x,
    z = foot.z - clamp(o.motion * elapsed, -0.19, 0.19);
  foot.x = x * cos(angle) + z * sin(angle);
  foot.z = z * cos(angle) - x * sin(angle);
  foot.y += air * air * (0.065 * step(0.014, 0.526, o.speed));
  return angle;
}
function positionLeg(M, i, stand, o, crouch) {
  const side = i === 1 ? 1 : -1;
  hip.copy(bind[i]).applyMatrix4(M[0]);
  foot.copy(bind[i + 2]);
  foot.z += 0.357 * (1 - stand);
  foot.x += (-0.008 + 0.038 * crouch) * side;
  foot.z += 0.052 * crouch * side;
  const turn = stand > 0.996 ? shortStep(o, foot, side) : 0;
  const d = hip.distanceTo(foot);
  const len = bind[i].distanceTo(bind[i + 1]);
  const shin = bind[i + 2].distanceTo(bind[i + 1]);
  const s = ((len * len - shin * shin + d * d) * 0.5) / d;
  const h = Math.sqrt(Math.max(0.00015, len * len - s * s));
  v.subVectors(foot, hip).normalize();
  v2.set(0.134 * side * crouch, 0, 1);
  v2.addScaledVector(v, -v2.dot(v)).normalize();
  knee.copy(hip).addScaledVector(v, s).addScaledVector(v2, h);
  aim(M[i], i, hip, knee);
  aim(M[i + 1], i + 1, knee, foot);
  q.setFromAxisAngle(v.set(0, 1, 0), turn + side * 0.076 * crouch);
  matrix(M[i + 2], q, bind[i + 2], foot);
  M[i + 3].copy(M[i + 2]);
}

// Pin one hand beside the pelvis while the body pivots and releases it. The
// elbow swings behind the ribs, never into the mattress or through the torso.
function supportArm(M, i, side, bed, asleep, alpha, press) {
  if (alpha <= 0) return;
  anchor.copy(bind[i]).applyMatrix4(M[11]);
  if (asleep) {
    if (side > 0) wrist.set(0.102, bed.h + 0.306, 0.003);
    else wrist.set(-0.305, bed.h + 0.067, 0.016);
  } else {
    wrist.set(side * 0.283, bed.h + 0.073, -0.103 + 0.034 * press);
  }
  const len = bind[i + 1].distanceTo(bind[i]),
    fore = bind[i + 2].distanceTo(bind[i + 1]);
  const d = Math.min(len + fore - 0.0005, wrist.distanceTo(anchor));
  const s = ((len * len - fore * fore + d * d) * 0.5) / d;
  const h = Math.sqrt(Math.max(0.000095, len * len - s * s));
  v.subVectors(wrist, anchor).normalize();
  wrist.copy(anchor).addScaledVector(v, d);
  v2.set(side * 0.67, asleep ? -0.3 : 0.04, asleep ? 0.113 : -0.92);
  v2.addScaledVector(v, -v.dot(v2)).normalize();
  elbow.copy(anchor).addScaledVector(v, s).addScaledVector(v2, h);
  if (asleep) elbow.y = Math.max(elbow.y, bed.h + 0.066);
  const [upper, lower, hand] = armMatrices;
  aim(upper, i, anchor, elbow);
  aim(lower, i + 1, elbow, wrist);
  q.setFromEuler(xyz.set(asleep ? -1.37 : -1.48, asleep && side > 0 ? -0.8 : 0, -side * 0.407, 'YXZ'));
  matrix(hand, q, bind[i + 2], wrist);
  blendArm(M, i, alpha);
}

// Rest a palm just above each kneecap. A two-link IK solve keeps the wrist
// within reach and aims the elbow outside the torso as the hips settle.
function leanArm(M, i, side, alpha, gesture = 0, o = null) {
  const kneeIndex = side === 1 ? 2 : 6;
  knee.copy(bind[kneeIndex]).applyMatrix4(M[kneeIndex]);
  anchor.copy(bind[i]).applyMatrix4(M[11]);
  wrist.set(knee.x + side * 0.045, knee.y + 0.151 - 0.013 * side, knee.z + 0.042);
  if (gesture > 0) {
    // A single outstretched hand. Keep the opposite palm braced on the
    // knee and clamp the reach to the upper arm and forearm below.
    const spot = o.lastSeen;
    const dx = spot.x - o.x,
      dz = spot.z - o.z;
    const sn = sin(o.yaw),
      cs = cos(o.yaw);
    const x = dx * cs - dz * sn,
      z = dz * cs + dx * sn;
    // The wrist trails the fingertips. Aim the inside of the hand at the
    // cat's shoulders, without stretching either segment of the arm.
    v2.set(
      clamp(x, -0.22, 0.22) + side * 0.034,
      clamp(spot.y + 0.372, 0.372, 1.443),
      clamp(z - 0.087, 0.294, 0.833)
    );
    wrist.lerp(v2, gesture);
  }
  const len = bind[i + 1].distanceTo(bind[i]),
    fore = bind[i + 2].distanceTo(bind[i + 1]);
  const d = clamp(wrist.distanceTo(anchor), 0.158, len + fore - 0.002);
  const along = ((d * d + len * len - fore * fore) * 0.5) / d;
  const h = Math.sqrt(Math.max(0.0001, len * len - along * along));
  v.subVectors(wrist, anchor).normalize();
  wrist.copy(anchor).addScaledVector(v, d);
  v2.set(side * 0.69, 0.063, -1);
  v2.addScaledVector(v, -v.dot(v2)).normalize();
  elbow.copy(anchor).addScaledVector(v, along).addScaledVector(v2, h);
  aim(armMatrices[0], i, anchor, elbow);
  aim(armMatrices[1], i + 1, elbow, wrist);
  q.setFromEuler(xyz.set(0.252 - 0.908 * gesture, -0.341 * side, -0.416 * side, 'YXZ'));
  matrix(armMatrices[2], q, bind[i + 2], wrist);
  blendArm(M, i, alpha);
}
function blendArm(M, i, alpha) {
  for (let j = 0; j < 3; j++) {
    const a = M[i + j],
      b = armMatrices[j];
    if (alpha >= 1) a.copy(b);
    else {
      q.setFromRotationMatrix(a).slerp(r.setFromRotationMatrix(b), alpha);
      v2.copy(bind[i + j])
        .applyMatrix4(a)
        .lerp(v.copy(bind[i + j]).applyMatrix4(b), alpha);
      matrix(a, q, bind[i + j], v2);
    }
  }
}

// A supporting ankle stays at the same world point through a turn. The
// correction accumulates only under load and is released during swing.
// Keep the captured heel-to-toe roll and solve the knee around the new ankle.
const raw = V(),
  anchorDelta = V(),
  ankleGoal = V(),
  oldKnee = V(),
  pole = V();
const shift = new Matrix4();
function turnSegment(M, bone, start, end, a, b) {
  v.subVectors(end, start).normalize();
  v2.subVectors(b, a).normalize();
  q.setFromUnitVectors(v, v2);
  matrix(shift, q, start, a);
  M[bone].premultiply(shift);
}
function plantFoot(M, i, sole, pose, h, dt, frame) {
  const held = sole.anchor;
  const delta = sole.delta;
  const sn = sin(pose.yaw),
    cs = cos(pose.yaw);
  hip.copy(bind[i]).applyMatrix4(M[i]);
  oldKnee.copy(bind[i + 1]).applyMatrix4(M[i + 1]);
  foot.copy(bind[i + 2]).applyMatrix4(M[i + 2]);
  raw
    .copy(bind[i + 3])
    .applyMatrix4(M[i + 3])
    .lerp(foot, 0.46)
    .applyMatrix4(frame);
  const ready = dt > 0 && dt < 0.047 && pose.stand > 0.995 && held.distanceToSquared(raw) < 0.187;
  const side = i === 1 ? 1 : -1;
  const turn = step(0.716, 3.91, pose.gait?.turning || 0);
  const weight =
    step(0.032, 0.005, Math.max(h, sole.lastHeight || 0)) *
    (1 - turn * step(0.103, 0.266, delta.length()) * 0.347);
  if (ready) {
    const decay = Math.exp(-dt * (0.011 + 19.73 * (1 - weight)));
    delta.multiplyScalar(decay);
    delta.x += (held.x - raw.x) * weight;
    delta.z += (held.z - raw.z) * weight;
    // Do not pull a swing foot through the other shin during a sharp
    // change of direction. Release the heel and reposition in small steps.
    const vx = raw.x + delta.x - sole.center.x,
      vz = raw.z + delta.z - sole.center.z;
    const travel = Math.hypot(vx, vz),
      limit = dt * (3.114 + step(0.002, 0.029, h) * 5.77);
    if (travel > limit) {
      delta.x += vx * (limit / travel - 1);
      delta.z += vz * (limit / travel - 1);
    }
    const width = ((raw.x + delta.x - pose.x) * cs - (raw.z + delta.z - pose.z) * sn) * side;
    const sideways = side * Math.max(0, 0.077 + 0.017 * turn - width);
    delta.x += sideways * cs;
    delta.z -= sideways * sn;
    delta.clampLength(0, 0.382);
  } else delta.set(0, 0, 0);
  held.copy(raw);
  sole.lastHeight = h;
  if (delta.lengthSq() < 1e-10) return;
  anchorDelta.set(delta.x * cs - delta.z * sn, 0, delta.z * cs + delta.x * sn);
  ankleGoal.copy(foot).add(anchorDelta);
  const thigh = hip.distanceTo(oldKnee),
    shin = oldKnee.distanceTo(foot);
  const max = thigh + shin + 0.003;
  const span = Math.hypot(ankleGoal.x - hip.x, ankleGoal.z - hip.z);
  const reach = Math.sqrt(Math.max(0.00001, max * max - (foot.y - hip.y) ** 2));
  if (span > reach && span > 0.001) {
    // At full extension allow the heel to roll rather than stretching
    // a shin. Never displace the planted leg vertically.
    ankleGoal.x = hip.x + ((ankleGoal.x - hip.x) * reach) / span;
    ankleGoal.z = hip.z + ((ankleGoal.z - hip.z) * reach) / span;
    anchorDelta.subVectors(ankleGoal, foot);
    delta.set(anchorDelta.x * cs + anchorDelta.z * sn, 0, anchorDelta.z * cs - anchorDelta.x * sn);
  }
  const d = hip.distanceTo(ankleGoal);
  const along = ((thigh * thigh - shin * shin + d * d) * 0.5) / d;
  const arc = Math.sqrt(Math.max(0.00002, thigh * thigh - along * along));
  v.subVectors(ankleGoal, hip).normalize();
  pole.subVectors(oldKnee, hip).addScaledVector(anchorDelta, 0.5);
  pole.addScaledVector(v, -pole.dot(v));
  pole.z = Math.max(0.019, pole.z);
  pole.addScaledVector(v, -pole.dot(v)).normalize();
  knee.copy(hip).addScaledVector(v, along).addScaledVector(pole, arc);
  turnSegment(M, i, hip, oldKnee, hip, knee);
  turnSegment(M, i + 1, oldKnee, foot, knee, ankleGoal);
  for (let j = i + 2; j <= i + 3; j++) {
    const a = M[j].elements;
    a[12] += anchorDelta.x;
    a[14] += anchorDelta.z;
  }
}

// Built once for each game. Mesh deformation and gameplay contacts read the
// same joints at the fixed simulation step even if rendering skips a frame.
export class HumanPose {
  constructor() {
    this.bones = bind.map(() => new Matrix4());
    this.local = bind.map(() => new Quaternion());
    this.joints = bind.map((p) => p.clone());
    this.joints.push(V(), V(), V(), V());
    this.frame = new Matrix4();
    this.previousJoints = this.joints.map((p) => p.clone());
    // Bones, radius, whether a cat can stand on this part of a resting body.
    this.capsules = [
      [0, 9, 0.147, true],
      [9, 11, 0.181, true],
      [11, 16, 0.123, true],
      [17, 24, 0.104, true],
      [1, 2, 0.102, true],
      [2, 3, 0.081, true],
      [3, 4, 0.067, true],
      [5, 6, 0.102, true],
      [6, 7, 0.081, true],
      [7, 8, 0.067, true],
      [13, 14, 0.068, true],
      [14, 15, 0.051, true],
      [15, 25, 0.042, false],
      [21, 22, 0.068, true],
      [22, 23, 0.051, true],
      [23, 26, 0.042, false],
      [1, 5, 0.116, true],
      [13, 21, 0.097, true],
    ].map(([from, to, radius, support]) => ({
      a: this.joints[from],
      b: this.joints[to],
      radius,
      support,
      prevA: this.previousJoints[from],
      prevB: this.previousJoints[to],
      kind: from === 15 || from === 23 ? 'hand' : from >= 2 && from <= 7 ? 'foot' : 'body',
    }));
    this.feet = [3, 7].map((i) => ({
      ankle: this.joints[i],
      toe: this.joints[i + 1],
      height: 0,
      center: V(),
      previous: V(),
      anchor: V(),
      delta: V(),
    }));
    this.facing = 0;
    this.look = 0;
    this.lastTime = 0;
  }
  solve(o, bed, t, cat) {
    const M = this.bones,
      rotations = this.local;
    const { sit, stand, yaw, x, z } = o;
    const gait = o.gait || o;
    const speed = gait.speed;
    const breath = 0.012 * sin(t * 2.56);
    const awake = sit;
    const planted = step(0.411, 0.548, stand);
    const upright = step(0.542, 0.984, stand);
    const pivot = step(0.3, 3.63, gait.turning || 0) * (1 - step(0.067, 0.59, gait.motion || 0));
    const stride = step(0.47, 1.17, gait.motion || 0) * upright * (1 - pivot);
    const alert = sin(clamp(o.surprise) * PI);
    const checking = o.checking * (1 - 0.67 * stride);
    const press = step(0.349, 0.589, stand) * (1 - step(0.59, 0.94, stand));
    const brace = step(0.13, 0.48, sit) * (1 - step(0.64, 1, sit));
    const contact = o.recoil || 0;
    const crouch = o.crouch || 0;
    const reach = (o.gesture || 0) * (1 - step(0.032, 0.766, o.lastSeen?.y || 0));
    const bend = 0.39 * press + 0.155 * brace + 0.106 * checking + 0.282 * crouch + 0.154 * reach;
    const pelvis = -PI * 0.5 * (1 - awake) + 0.066 * awake + 0.128 * press + 0.208 * crouch + 0.467 * reach;
    const roll = -0.134 * brace + 0.047 * sin(PI * clamp(sit)) + 0.07 * contact + 0.037 * crouch;
    const delta = cat ? angleDiff(yaw, Math.atan2(cat.x - x, cat.z - z)) : 0;
    const distance = cat ? Math.hypot(cat.x - x, cat.z - z) : 6;
    const interest = awake * (1 - step(2.7, 5.4, distance));
    const wanted = clamp(delta, -1.07, 1.07) * interest * (1 - step(2.18, 3.097, Math.abs(delta)));
    const dt = t - this.lastTime;
    this.lastTime = t;
    this.look = dt < 0 || dt > 0.133 ? wanted : damp(this.look, wanted, 10.2, dt);
    const turn = this.look;
    const down = cat
      ? clamp(Math.atan2(mix(1.28, 1.57, upright) - cat.y - 0.265, Math.max(distance, 0.41)), 0, 0.97) *
        interest
      : 0;
    this.facing = yaw + turn;
    for (let i = 0; i < rotations.length; i++) rotations[i].identity();
    const rot = (i, a, b = 0, c = 0) => rotations[i].setFromEuler(xyz.set(a, b, c, 'YXZ'));

    origin.copy(bind[0]);
    // A seated pelvis rotates over its sit bones. Lift the hip pivot by
    // that difference so heels and thighs clear the top of the mattress.
    origin.y =
      mix(bed.h + 0.125 + 0.056 * awake, 0.978, upright) + 0.007 * press - 0.153 * crouch - 0.265 * reach;
    origin.z -= 0.091 * crouch - 0.049 * reach;
    origin.x += 0.028 * crouch;
    rot(0, pelvis, 0, roll * 0.47);
    rot(9, bend * 0.52, 0, roll * 0.24);
    rot(10, bend * 0.33, 0, roll * 0.27);
    rot(11, bend * 0.15 + breath, 0, roll * 0.16);
    for (const side of [1, -1]) {
      // Long-sitting legs pivot around the hip before the foot passes the edge.
      const leg = side === 1 ? 1 : 5;
      const drop = step(0.312 - side * 0.027, 0.546 - side * 0.027, stand);
      const tuck = (0.157 + (0.27 + side * 0.05) * awake + 0.36 * step(0.089, 0.336, stand)) * (1 - drop);
      rot(
        leg,
        -pelvis - 1.587 + 0.146 * drop - tuck * 0.52 - 0.052 * awake * (1 - drop),
        side * 0.034,
        side * 0.031
      );
      rot(leg + 1, 0.047 + drop * 1.447 + tuck);
      rot(leg + 2, -0.095 * drop);
      const arm = side === 1 ? 13 : 21;
      const raise = (0.32 + 0.081 * side) * alert - 0.49 * brace * (side === 1 ? 1 : 0.48) + 0.209 * checking;
      const relaxed = awake * (1 - press) * (1 - alert);
      const settle = 0.037 * relaxed * sin(t * 2.19 + side * 0.817);
      rot(
        arm,
        -0.047 - raise - 0.39 * press + settle,
        0.046 * side,
        side * (-0.33 + 0.023 * awake + 0.166 * alert)
      );
      rot(
        arm + 1,
        -0.164 - 0.702 * (1 - awake) - 0.72 * alert - 0.32 * press - 0.443 * checking,
        0.182 * side,
        side * (-0.114 - 0.275 * (1 - awake))
      );
      rot(arm + 2, 0.09 * press, side * 0.087);
    }
    const running = step(1.85, 3.39, speed);
    const swing = step(0.071, 1.082, speed) * upright;
    if (swing > 0) {
      sample(walk, o.cycle || 0, rotations, origin, swing * (1 - 0.52 * pivot));
      if (running > 0) sample(run, o.cycle || 0, rotations, origin, stride * running);
    }
    rotations[11].premultiply(q.setFromEuler(xyz.set(0.13 * down, turn * 0.25, 0, 'YXZ')));
    rotations[16].premultiply(
      q.setFromEuler(xyz.set(0.16 * down + 0.012 - 0.247 * reach, turn * 0.21, 0, 'YXZ'))
    );
    rotations[17].premultiply(
      q.setFromEuler(
        xyz.set(
          0.043 +
            0.49 * down +
            0.298 * brace -
            0.146 * alert +
            0.11 * contact -
            0.16 * press -
            0.45 * crouch -
            0.271 * reach,
          -0.247 * (1 - awake) + turn * 0.54 + 0.076 * crouch * sin(4 * t),
          roll + breath - 0.131 * crouch,
          'YXZ'
        )
      )
    );
    for (let i = 0; i < M.length; i++) {
      matrix(M[i], rotations[i], bind[i], i ? bind[i] : origin);
      if (i) M[i].premultiply(M[parents[i]]);
    }

    for (const i of [13, 21]) {
      const side = i === 13 ? 1 : -1;
      const rest = 1 - step(0.018, 0.31, sit + alert * 0.32);
      const pin = step(0.205 + side * 0.073, 0.61 + side * 0.086, sit) * (1 - step(0.54, 0.719, stand));
      supportArm(M, i, side, bed, true, rest, 0);
      supportArm(M, i, side, bed, false, pin, press);
    }
    if (planted > 0 && stride < 1) {
      const blend = planted * (1 - stride);
      // Blend the swing with the planted pose over a short double-support phase.
      for (const index of [1, 5]) {
        if (blend < 1) for (let j = index; j < index + 4; j++) this.cache(j, M[j]);
        positionLeg(M, index, upright, gait, crouch);
        if (blend < 1)
          for (let j = index; j < index + 4; j++) {
            const old = this.saved[j].elements,
              next = M[j].elements;
            for (let k = 0; k < 16; k++) next[k] = mix(old[k], next[k], blend);
          }
      }
    }
    if (crouch > 0.001) {
      leanArm(M, 13, 1, step(0.012, 0.94, crouch), o.arm === 1 ? o.gesture : 0, o);
      leanArm(M, 21, -1, step(0.081, 0.994, crouch), o.arm === -1 ? o.gesture : 0, o);
    }
    const floor = planted > 0 ? ground(M, this.feet) : 0;
    const plantWeight = stand < 0.541 ? planted * step(0.081, 0.015, floor) : planted;
    const drop = plantWeight * clamp(floor - 0.0021, -0.11, speed < 2.44 ? 0.092 : 0.025);
    for (let i = 0; i < M.length; i++) M[i].elements[13] -= drop;
    this.frame.makeRotationY(yaw).setPosition(x, 0, z);
    for (let j = 0; j < 2; j++) {
      const f = this.feet[j];
      if (stand > 0.978) plantFoot(M, 1 + j * 4, f, o, f.height - drop, dt, this.frame);
      else f.delta.set(0, 0, 0);
    }
    for (let i = 0; i < this.joints.length; i++) this.previousJoints[i].copy(this.joints[i]);
    for (let i = 0; i < bind.length; i++)
      this.joints[i].copy(bind[i]).applyMatrix4(M[i]).applyMatrix4(this.frame);
    this.joints[24].set(0, 1.639, 0.012).applyMatrix4(M[17]).applyMatrix4(this.frame);
    this.joints[25].set(0.512, 0.836, 0.017).applyMatrix4(M[15]).applyMatrix4(this.frame);
    this.joints[26].set(-0.512, 0.836, 0.017).applyMatrix4(M[23]).applyMatrix4(this.frame);
    this.joints[27].set(0, 1.017, 0).applyMatrix4(M[0]).applyMatrix4(this.frame);
    for (let i = 0; i < this.joints.length; i++) {
      const prev = this.previousJoints[i];
      if (dt <= 0 || dt > 0.05 || this.joints[i].distanceToSquared(prev) > 0.038) prev.copy(this.joints[i]);
    }
    for (const f of this.feet) {
      f.previous.copy(f.center);
      f.center.lerpVectors(f.ankle, f.toe, 0.54);
      f.height = planted > 0 ? f.height - drop : f.center.y;
      f.center.y = f.height + 0.054;
      if (stand < 0.58 || dt <= 0 || dt > 0.05 || f.center.distanceToSquared(f.previous) > 0.054)
        f.previous.copy(f.center);
    }
    return this;
  }
  cache(index, bone) {
    this.saved ??= bind.map(() => new Matrix4());
    this.saved[index].copy(bone);
  }
}
