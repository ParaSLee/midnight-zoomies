import * as T from 'three';
import { TAU, PI, sin, cos, clamp, mix, step, mod } from './math.js';
import { group, oval, tube, loft, curve, cyl } from './mesh.js';
import { furMaterial, furMesh, coats } from './fur.js';
import { buildHead } from './face.js';

const gallopFoot = [
  [-0.138, 0],
  [-0.052, 0],
  [0.054, 0],
  [0.142, 0.007],
  [0.187, 0.055],
  [0.168, 0.097],
  [0.065, 0.088],
  [-0.077, 0.062],
  [-0.177, 0.048],
  [-0.179, 0.023],
  [-0.138, 0],
];
const walkFoot = [
  [-0.084, 0],
  [-0.028, 0],
  [0.028, 0],
  [0.084, 0],
  [0.055, 0.038],
  [-0.052, 0.043],
  [-0.084, 0],
];
const section = (p, i, [z, y, w, h], c, s) => {
  p[i] = c * w;
  p[i + 1] = y + s * h;
  p[i + 2] = z;
};
const limb = (p, i, [x, y, z, w, d, angle], c, s) => {
  p[i] = x + c * w;
  p[i + 1] = y - s * d * sin(angle);
  p[i + 2] = z + s * d * cos(angle);
};
const tailSection = (p, i, [x, y, z, w, a, b], c, s) => {
  p[i] = x + w * (c * cos(a) - s * sin(b) * sin(a));
  p[i + 1] = y + w * s * cos(b);
  p[i + 2] = z - w * (c * sin(a) + s * sin(b) * cos(a));
};
function catLeg(cat, side, back) {
  const tube = loft(16, 21, back ? 2 : 3);
  furMesh(cat.root, tube.geo, cat.fur);
  const paw = group(cat.root);
  const shape = new T.SphereGeometry(1, 18, 12);
  shape.scale(0.029, 0.027, 0.043);
  shape.translate(0, 0, -0.012);
  furMesh(paw, shape, cat.fur, 8);
  for (let j = -1; j <= 1; j++) {
    oval(paw, cat.pad, j * 0.012, -0.023, -0.029 + Math.abs(j) * 0.006, 0.005, 0.003, 0.006, 6);
  }
  oval(paw, cat.pad, 0, -0.025, -0.005, 0.012, 0.0045, 0.011, 8);
  return { side, back, tube, paw };
}
export class Cat {
  constructor(g, id = 0) {
    this.g = g;
    this.id = id;
    this.fur = furMaterial(g, id);
    this.root = group(g.scene);
    this.pad = g.material({ color: 0xe98788, type: 'ACTOR' });
    this.body = loft(32, 34, 0);
    furMesh(this.root, this.body.geo, this.fur);
    this.tail = loft(16, 29, 5);
    furMesh(this.root, this.tail.geo, this.fur);
    this.legs = [
      catLeg(this, -1, false),
      catLeg(this, 1, false),
      catLeg(this, -1, true),
      catLeg(this, 1, true),
    ];
    buildHead(this);
    this.collar = group(this.root);
    const neck = g.material({ color: coats[id].color, type: 'ACTOR', emission: 0.1 });
    const metal = g.material({ color: 0xffc134, type: 'ACTOR BRUSHED', gloss: 1, emission: 0.19 });
    const ribbon = cyl(this.collar, neck, 0, 0, 0, 0.093, 0.096, 0.032, 32);
    ribbon.scale.z = 0.89;
    const bell = group(this.collar, 0, -0.025, -0.083);
    oval(bell, metal, 0, -0.014, 0, 0.023, 0.022, 0.022);
    const slot = g.material({ color: 0x5c2c10 });
    tube(
      bell,
      slot,
      [
        [-0.019, -0.016, -0.011],
        [0, -0.016, -0.023],
        [0.019, -0.016, -0.011],
      ],
      0.0017,
      5
    );
    oval(bell, slot, 0, -0.019, -0.022, 0.004, 0.004, 0.002, 8);
    this.bell = bell;
    this.furs = [];
    this.root.traverse((o) => {
      if (o.material === this.fur) this.furs.push(o);
    });
    this.shadow = group(g.scene);
    g.shadow(this.shadow, 0, 0, 0.54, 1.05, 0, 0.54);
    g.shadow(this.shadow, 0, -0.04, 0.37, 0.77, 0.002, 0.55);
    this.stepShadows = this.legs.map(() => g.shadow(this.shadow, 0, 0, 0.172, 0.222, 0.003, 0.65));
    this.pose({ save: true });
  }
  detail(n) {
    if (this.layers === n) return;
    this.layers = n;
    for (const o of this.furs) o.count = n;
    this.fur.uniforms.shellCount.value = n;
  }
  show(visible) {
    this.root.visible = this.shadow.visible = visible;
  }
  place(x, y, z, yaw = 0, floor = 0) {
    this.root.position.set(x, y, z);
    this.root.rotation.y = yaw;
    this.shadow.position.set(x, floor + 0.016, z);
    this.shadow.rotation.y = yaw;
    this.shadow.scale.setScalar(1 + clamp(y - floor) * 0.28);
    this.shadow.children.forEach((o, i) => {
      o.material.opacity = (i === 0 ? 0.6 : i === 1 ? 0.54 : 0.69) * (1 - 0.75 * clamp((y - floor) * 1.5));
      if (i > 1) o.visible = y - floor < 0.07;
    });
  }
  pose({
    time = 0,
    phase = 0,
    run = 0,
    gallop = 1,
    jump = 0,
    lean = 0,
    look = 0,
    up = 0,
    sleep = 0,
    speak = 0,
    swipe = 0,
    save = false,
    menu = false,
    stumble = 0,
    blink = 0,
    tailUp = 0,
  } = {}) {
    const t = time + this.id * 0.713;
    const walk = run * (1 - gallop),
      fast = run * gallop;
    const f = phase * TAU;
    const flex = cos(f + 0.55);
    const ext = 1 + 0.145 * fast * flex + 0.18 * jump;
    const breathe = sin(t * 3.56) * 0.0038;
    const high = 1 - 0.59 * sleep;
    const front =
      (0.213 + breathe + fast * (0.012 - 0.024 * sin(f + 0.32)) + 0.007 * walk * sin(f * 2) - 0.041 * stumble) *
      high;
    const back =
      (0.213 +
        breathe * 0.65 +
        fast * (0.019 + 0.025 * sin(f + 0.41)) -
        0.007 * walk * sin(f * 2) -
        0.025 * stumble) *
      high;
    const center = (front + back) * 0.5 - flex * fast * 0.022;
    const chestZ = -0.14 * ext,
      rumpZ = 0.139 * ext;
    const neckY = front + 0.041 - run * 0.021 - sleep * 0.039;
    this.body.update(
      [
        [chestZ - 0.134, neckY + 0.029, 0.001, 0.001],
        [chestZ - 0.11, neckY + 0.007, 0.066, 0.068],
        [chestZ - 0.071, front + 0.013, 0.086, 0.099],
        [chestZ, front, 0.095, 0.115 * high ** 0.55],
        [chestZ * 0.58, mix(front, center, 0.46), 0.106, 0.111 * high ** 0.55],
        [0.004, center, 0.096, 0.095 * high ** 0.28],
        [0.079 * ext, mix(center, back, 0.57), 0.096, 0.092 * high ** 0.28],
        [rumpZ, back, 0.106, 0.107 * high ** 0.5],
        [rumpZ + 0.063, back - 0.004, 0.094, 0.091 * high ** 0.35],
        [rumpZ + 0.093, back - 0.006, 0.063, 0.061],
        [rumpZ + 0.11, back, 0.003, 0.004],
      ],
      section,
      save
    );
    this.head.position.set(
      lean * 0.017,
      neckY + 0.043 - 0.01 * run + 0.016 * jump + sleep * 0.006 + up * 0.017,
      chestZ - 0.125 - 0.027 * run - 0.021 * sleep
    );
    this.head.rotation.set(
      0.025 + 0.13 * jump - 0.1 * run + 0.034 * sin(f) * run + up - 0.085 * sleep,
      look + lean * 0.18,
      -lean * 0.18 + sleep * 0.105,
      'YXZ'
    );
    this.collar.position.set(0, neckY - 0.011, chestZ - 0.087);
    this.collar.rotation.x = -0.83 - 0.17 * run;
    this.bell.rotation.x = 0.45 + fast * 0.74 * sin(f + 0.72) + 0.1 * sin(t * 4);
    this.bell.rotation.z = 0.28 * sin(f) * run + 0.22 * lean;
    const bl = step(0.103, 0, Math.abs(mod(t + 0.43, 4.2) - 2.4));
    this.expression(
      clamp(sleep * 1.18 + Math.max(blink, menu ? 0 : bl) + stumble * 0.65),
      speak,
      run * 0.57 + stumble,
      Math.pow(Math.max(0, sin(3.8 * t)), 19) * sin(t * 26) * 0.05
    );
    for (let j = 0; j < 4; j++) {
      const { side: s, back: rear, tube, paw } = this.legs[j];
      const u = mod(phase + (rear ? 0.52 : 0) + s * 0.066, 1);
      const [gz, gy] = curve(gallopFoot, u);
      const [wz, wy] = curve(walkFoot, mod(phase + (rear ? 0.55 : 0) + (s > 0 ? 0.5 : 0), 1));
      const az = rear ? rumpZ : chestZ,
        ay = rear ? back : front;
      const slash = rear || s === 1 ? 0 : sin(swipe * PI);
      const x0 = s * (rear ? 0.067 : 0.058),
        xf = s * (0.065 + 0.014 * run + sleep * 0.008) + slash * 0.09;
      const za = az + (rear ? 0.017 : -0.006);
      let zf =
        za + gz * fast + wz * walk + s * 0.009 * (1 - run) + jump * (rear ? 0.128 : -0.127) - slash * 0.136;
      let yf = 0.028 + gy * fast + wy * walk + jump * 0.072 + slash * 0.159;
      zf = mix(zf, az + (rear ? -0.049 : -0.114), sleep);
      yf = mix(yf, 0.028, sleep);
      const zs = zf - za,
        ys = ay - yf;
      const tilt = -Math.atan2(zs, Math.max(0.02, ys));
      const leg = [];
      if (rear) {
        const bend = 0.075 * (1 - 0.33 * Math.abs(zs / 0.21));
        const kneeZ = za + 0.36 * zs - bend,
          kneeY = ay - 0.45 * ys;
        const hockZ = za + 0.75 * zs + bend * 0.7,
          hockY = ay - 0.721 * ys;
        leg.push(
          [x0 * 0.86, ay + 0.088, az, 0.002, 0.004, 0],
          [x0, ay + 0.048, az, 0.045, 0.061, 0],
          [x0, ay, za, 0.056, 0.078, 0],
          [x0, ay - 0.275 * ys, mix(za, kneeZ, 0.5), 0.056, 0.078, tilt * 0.39],
          [x0, kneeY, kneeZ + 0.015, 0.047, 0.063, tilt * 0.37],
          [xf, kneeY - 0.134 * ys, mix(kneeZ, hockZ, 0.47), 0.039, 0.057, tilt * 0.64],
          [xf, hockY, hockZ, 0.027, 0.034, tilt * 0.55],
          [xf, yf + ys * 0.14, zf * 0.53 + hockZ * 0.47, 0.022, 0.025, tilt],
          [xf, yf, zf, 0.021, 0.022, tilt],
          [xf, yf - 0.013, zf, 0.004, 0.004, tilt]
        );
      } else {
        const elbowZ = za + 0.43 * zs + 0.041 * (1 - 0.52 * jump);
        leg.push(
          [x0 * 0.91, ay + 0.075, za, 0.006, 0.004, 0],
          [x0, ay + 0.036, za, 0.039, 0.059, 0],
          [x0, ay - 0.01, za + 0.13 * zs, 0.047, 0.061, tilt * 0.47],
          [x0, ay - 0.247 * ys, mix(za, elbowZ, 0.7), 0.043, 0.052, tilt * 0.63],
          [x0, ay - 0.439 * ys, elbowZ, 0.032, 0.038, tilt * 0.8],
          [xf, ay - 0.71 * ys, mix(elbowZ, zf, 0.51), 0.026, 0.031, tilt],
          [xf, yf + 0.102 * ys, mix(elbowZ, zf, 0.92), 0.021, 0.024, tilt],
          [xf, yf, zf, 0.023, 0.023, tilt],
          [xf, yf - 0.012, zf, 0.006, 0.004, tilt]
        );
      }
      tube.update(leg, limb, save);
      paw.position.set(xf, yf, zf);
      paw.rotation.x = clamp(tilt, -1.35, 0.35) * clamp((yf - 0.03) * 17);
      this.stepShadows[j].position.set(xf, 0.004, zf - 0.008);
    }
    const tail = [];
    let tx = 0,
      ty = back + 0.037,
      tz = rumpZ + 0.063;
    for (let i = 0; i < 12; i++) {
      const a = i / 11;
      let h = 0.35 + 0.96 * (1 - run) + sin(t * 2 - a * 4) * 0.1 - 1.01 * step(0.6, 1, a) * (1 - run);
      h += run * (-0.55 + 0.15 * sin(f * 0.56 - a * 4) + 0.27 * a) + jump * 0.2;
      h += tailUp * (0.98 - a * 0.58);
      h = mix(h, -0.48 * (1 - step(0.09, 0.57, a)), sleep);
      const v = 0.32 * sin(t * 2.9 - a * 4) + 0.44 * lean + 0.3 * (1 - run) + sleep * a * 3;
      let radius = i === 11 ? 0.002 : 0.034 - 0.011 * a;
      if (i === 10) radius = 0.0185;
      tail.push([tx, ty, tz, radius, v, h]);
      tx += 0.038 * Math.sin(v) * Math.cos(h);
      ty += 0.038 * Math.sin(h);
      tz += 0.038 * Math.cos(v) * Math.cos(h);
    }
    this.tail.update(tail, tailSection, save);
    this.root.rotation.z = lean * 0.139;
  }
}
