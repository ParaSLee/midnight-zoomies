import { group, batch } from './mesh.js';
import { PI, cos, sin, clamp, mix, step, angleDiff } from './math.js';
const skin = 0xe89b70,
  hair = 0x362331,
  night = 0x364b82,
  trim = 0x99b6de,
  ivory = 0xffdda3;
export class Owner {
  constructor(d) {
    this.d = d;
    this.g = d.g;
    this.root = group(d.g.scene);
    this.fill = this.g.light(0, -12, 0, 0xffd7af, 1.07, 2.3);
    this.hips = group(this.root);
    this.upper = group(this.hips);
    this.lower = group(this.hips);
    this.head = group(this.upper, 0, 0.735, 0);
    this.arms = [];
    this.legs = [];
    this.shadow = d.g.shadow(this.root, 0, 0, 0.96, 0.65, 0.017, 0.54);
    const shirt = group(this.upper);
    d.o(shirt, night, 0, 0.276, 0, 0.268, 0.407, 0.215, 'fabric', 26);
    d.o(shirt, night, 0, 0.457, -0.002, 0.307, 0.192, 0.174, 'fabric', 22);
    d.c(shirt, skin, 0, 0.624, 0, 0.103, 0.123, 0.197);
    d.c(shirt, trim, 0, 0.599, 0, 0.163, 0.18, 0.072, 'fabric');
    d.c(shirt, 0x20305b, 0, 0.552, 0, 0.183, 0.23, 0.052, 'fabric');
    for (let i = 0; i < 4; i++)
      d.o(shirt, ivory, 0, 0.137 + 0.112 * i, 0.212 - (i === 3 ? 0.014 : 0), 0.016, 0.016, 0.009, 'plain', 10);
    d.b(shirt, 0x556899, 0.137, 0.363, 0.166, 0.109, 0.099, 0.035, 0.023, 'fabric');
    d.b(shirt, trim, 0.137, 0.417, 0.172, 0.12, 0.02, 0.031, 0.007, 'fabric');
    d.o(shirt, ivory, 0.142, 0.37, 0.186, 0.016, 0.016, 0.011);
    d.o(shirt, 0x253359, 0, 0.021, 0, 0.264, 0.169, 0.206, 'fabric');
    d.c(shirt, 0x7b95c3, 0, 0.06, 0, 0.246, 0.245, 0.052, 'fabric').scale.z = 0.81;
    batch(shirt);
    const face = group(this.head);
    d.o(face, skin, 0, 0.047, 0, 0.203, 0.234, 0.191, 'plain', 30);
    d.o(face, skin, 0, -0.047, 0.031, 0.18, 0.136, 0.176, 'plain', 26);
    d.o(face, 0xe28058, 0, 0.013, 0.197, 0.052, 0.036, 0.039);
    d.o(face, hair, 0, 0.13, -0.052, 0.22, 0.205, 0.185, 'fabric', 20);
    for (let j = 0; j < 8; j++) {
      let v = j * 0.54 - 0.27;
      d.o(
        face,
        hair,
        0.174 * cos(v),
        0.175 + 0.024 * cos(3 * v),
        0.149 * sin(v),
        0.067,
        0.066,
        0.064,
        'fabric'
      );
    }
    for (let s of [-1, 1]) {
      d.o(face, skin, s * 0.197, 0.026, 0.004, 0.045, 0.064, 0.039);
      d.o(face, 0xc8755e, s * 0.21, 0.03, 0.029, 0.023, 0.032, 0.018);
      d.o(face, hair, s * 0.175, 0.113, 0.071, 0.038, 0.081, 0.042, 'fabric');
      d.o(face, hair, s * 0.076, 0.104, 0.172, 0.048, 0.011, 0.01).rotation.z = s * 0.18;
      d.o(face, hair, s * 0.049, -0.027, 0.202, 0.068, 0.023, 0.018, 'fabric').rotation.z = -s * 0.18;
      d.o(face, 0xdd8665, s * 0.129, -0.004, 0.151, 0.038, 0.016, 0.017);
    }
    d.c(face, night, 0, 0.299, -0.021, 0.078, 0.227, 0.153, 'fabric', 24);
    d.c(face, trim, 0, 0.226, -0.021, 0.219, 0.23, 0.063, 'fabric', 24);
    d.o(face, night, 0.077, 0.331, -0.018, 0.166, 0.075, 0.1, 'fabric');
    d.o(face, ivory, 0.216, 0.305, -0.006, 0.063, 0.064, 0.068, 'fabric');
    batch(face);
    this.sleepFace = group(this.head);
    this.wakeFace = group(this.head);
    for (let s of [-1, 1]) {
      d.tube(
        this.sleepFace,
        hair,
        [
          [s * 0.051, 0.054, 0.187],
          [s * 0.083, 0.044, 0.18],
          [s * 0.116, 0.054, 0.159],
        ],
        0.006
      );
      d.o(this.wakeFace, 0xfff2d2, s * 0.083, 0.049, 0.172, 0.036, 0.039, 0.019);
      d.o(this.wakeFace, 0x31202b, s * 0.077, 0.041, 0.188, 0.015, 0.022, 0.012);
      d.o(this.wakeFace, 0xffffff, s * 0.071, 0.046, 0.198, 0.004, 0.005, 0.004);
    }
    d.o(this.sleepFace, 0x713834, 0, -0.073, 0.202, 0.027, 0.017, 0.011);
    d.o(this.wakeFace, 0x50232e, 0, -0.076, 0.202, 0.047, 0.035, 0.013);
    d.o(this.wakeFace, 0xcc7368, 0, -0.094, 0.213, 0.03, 0.011, 0.007);
    batch(this.sleepFace);
    batch(this.wakeFace);
    for (let s of [-1, 1]) {
      const arm = group(this.upper, s * 0.259, 0.489, 0),
        sleeve = group(arm);
      d.o(sleeve, night, 0, -0.079, 0, 0.096, 0.18, 0.1, 'fabric');
      d.c(sleeve, night, 0, -0.176, 0, 0.093, 0.076, 0.269, 'fabric');
      d.o(sleeve, night, 0, -0.293, 0, 0.075, 0.076, 0.076, 'fabric');
      const elbow = group(arm, 0, -0.28, 0);
      d.c(elbow, night, 0, -0.136, 0, 0.077, 0.069, 0.287, 'fabric');
      d.c(elbow, trim, 0, -0.268, 0, 0.073, 0.073, 0.054, 'fabric');
      d.o(elbow, skin, 0, -0.345, 0.014, 0.061, 0.094, 0.063);
      d.o(elbow, skin, -s * 0.04, -0.343, 0.062, 0.03, 0.061, 0.033);
      batch(sleeve);
      batch(elbow);
      this.arms.push({ arm, elbow, s });
      const leg = group(this.lower, s * 0.126, 0, 0);
      const thigh = group(leg),
        knee = group(leg, 0, -0.4, 0);
      d.c(thigh, night, 0, -0.181, 0, 0.128, 0.104, 0.43, 'fabric');
      d.o(thigh, night, 0, -0.391, 0, 0.104, 0.115, 0.106, 'fabric');
      d.c(knee, night, 0, -0.191, 0, 0.11, 0.083, 0.395, 'fabric');
      d.c(knee, trim, 0, -0.367, 0, 0.092, 0.099, 0.066, 'fabric');
      d.o(knee, 0xdca166, 0, -0.439, 0.041, 0.097, 0.049, 0.158, 'fabric');
      d.o(knee, 0xf1bd76, 0, -0.417, 0.094, 0.099, 0.065, 0.108, 'fabric');
      for (let k of [-1, 1]) d.o(knee, 0x694133, 0.033 * k, -0.377, 0.165, 0.012, 0.014, 0.012);
      batch(thigh);
      batch(knee);
      this.legs.push({ leg, knee, s });
    }
  }
  pose(actor, t, visitor = null) {
    const { x, z, yaw, sit, stand, speed, surprise, checking } = actor;
    const walking = clamp(speed * 0.6),
      gait = t * 8.16,
      lie = 1 - sit;
    const breathe = 0.012 * sin(t * 2.68);
    this.root.position.set(x, 0, z);
    this.root.rotation.y = yaw;
    this.hips.position.y = mix(0.769, 0.878, stand) + walking * 0.029 * Math.abs(sin(gait));
    this.shadow.visible = stand > 0.7;
    this.upper.rotation.x = -PI * 0.5 * lie + breathe + sin(gait) * walking * 0.03 + checking * 0.41;
    this.lower.rotation.x = -PI * 0.5 * (1 - stand);
    this.head.rotation.set(
      0.137 + sin(t * 2.28) * 0.033 + sit * 0.123 + checking * 0.18,
      0.39 * lie + sin(t * 4.1) * sit * 0.24,
      0.087 * lie
    );
    const attentive = visitor && ['rise', 'chase', 'stand'].includes(actor.mode);
    let facing = yaw;
    if (attentive) {
      const dx = visitor.x - x,
        dz = visitor.z - z;
      const delta = angleDiff(yaw, Math.atan2(dx, dz));
      const look = clamp(delta, -1.24, 1.24) * sit * (1 - step(2.9, 6.65, Math.hypot(dx, dz)));
      this.head.rotation.y += 0.76 * look;
      this.upper.rotation.y = 0.24 * look;
      facing += look;
    } else this.upper.rotation.y = 0;
    // Warm fill follows the face during close indoor encounters.
    const fill = this.g.uniforms.lights.value[this.fill];
    fill.x = x + 0.87 * sin(facing);
    fill.z = z + 0.87 * cos(facing);
    fill.y = visitor && sit > 0.06 ? 0.84 + 0.945 * sit : -12;
    this.sleepFace.visible = sit < 0.18;
    this.wakeFace.visible = !this.sleepFace.visible;
    this.upper.scale.z = 1 + breathe * lie;
    const startle = surprise;
    for (const { s, arm, elbow } of this.arms) {
      arm.rotation.set(
        0.42 * lie + walking * sin(gait) * s * 0.67 - 0.32 * startle,
        s * 0.07,
        s * (0.18 + 0.22 * lie + startle * 1.03 + 0.14 * walking)
      );
      elbow.rotation.set(
        -1.62 * lie - 0.21 - 0.71 * walking - 0.72 * startle,
        s * 0.121,
        -s * (0.47 * lie + 0.04)
      );
    }
    for (const { s, leg, knee } of this.legs) {
      leg.rotation.set(-s * sin(gait) * 0.52 * walking + 0.145 * lie, 0, s * (0.047 + 0.025 * lie));
      knee.rotation.x = -0.169 * lie + Math.max(0, sin(gait + 0.98) * s) * 0.61 * walking;
    }
  }
}
