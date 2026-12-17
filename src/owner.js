import * as T from 'three';
import { group, mesh } from './mesh.js';
import { expression, faceUniforms } from './expression.js';
import { cos, sin, step } from './math.js';
import { Rig, texture, unpack } from './rig.js';
import shirt from './assets/owner.webp';
import owner from './assets/owner.bin';

const model = unpack(owner);
export class Owner {
  constructor(d) {
    this.g = d.g;
    this.root = group(d.g.scene);
    this.fill = this.g.light(0, -12, 0, 0xffd7af, 0.73, 2.21);
    this.rig = new Rig(model, 24);
    this.material = this.g.material({
      type: 'ACTOR PERSON',
      tex: texture(shirt),
      gloss: 0.046,
      uniforms: { ...faceUniforms(), outfit: { value: this.g.map } },
    });
    this.mesh = mesh(this.root, this.rig.geo, this.material);
    this.mesh.geometry.boundingSphere = new T.Sphere(new T.Vector3(0, 0.88, 0), 1.57);
    this.head = group(this.root);
    this.shadow = this.g.shadow(this.root, 0, 0, 0.87, 0.68, 0.013, 0.43);
    this.steps = [0, 1].map(() => this.g.shadow(this.root, 0, 0, 0.37, 0.564, 0.012, 0.77));
  }
  pose(actor, person, _bed, t, visitor, cat = visitor) {
    const { x, z, yaw, sit, stand } = actor;
    this.root.position.set(x, 0, z);
    this.root.rotation.y = yaw;
    this.rig.bones = person.bones;
    const M = person.bones;
    this.head.position.set(0, 1.652, 0.008).applyMatrix4(M[17]);
    const walk = stand > 0.51;
    this.shadow.visible = walk;
    for (let i = 0; i < this.steps.length; i++) {
      const s = this.steps[i];
      s.visible = walk;
      s.position.set(i ? -0.166 : 0.159, 0.013, 0.026).applyMatrix4(M[i ? 7 : 3]);
      s.opacity = 0.78 * (1 - step(0.021, 0.173, s.position.y));
      s.position.y = 0.012;
    }
    const fill = this.g.uniforms.lights.value[this.fill];
    fill.x = x + 0.94 * sin(person.facing);
    fill.z = z + 0.94 * cos(person.facing);
    fill.y = visitor && sit > 0.06 ? 0.86 + 0.91 * sit : -12;
    expression(this.material.uniforms, actor, M[17], cat, t);
    const near = Math.hypot(x - this.g.camera.position.x, z - this.g.camera.position.z) < 13;
    this.mesh.visible = near && !this.g.visibility.hidden(this.g.camera.position, x, z, 1.217, 2.09);
    if (this.mesh.visible && (this.time !== t || this.prevPose !== person)) {
      this.rig.update();
      this.time = t;
      this.prevPose = person;
    }
  }
}
