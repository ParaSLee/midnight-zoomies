import {
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  Object3D,
  PlaneGeometry,
  ShaderMaterial,
} from 'three';

// All contact shadows multiply the floor by a soft black oval. Their order
// relative to each other is immaterial. Preserve the scene hierarchy for
// paws, shoes and moving props and submit all visible ovals together.
export class ContactShadows {
  constructor(scene, texture) {
    this.scene = scene;
    this.targets = [];
    this.material = new ShaderMaterial({
      uniforms: { falloff: { value: texture } },
      transparent: true,
      depthWrite: false,
      vertexShader: `
        attribute float strength;
        varying vec2 st;
        varying float alpha;
        void main(){
          st=uv;
          alpha=strength;
          gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);
        }
      `,
      fragmentShader: `
        uniform sampler2D falloff;
        varying vec2 st;
        varying float alpha;
        void main(){
          gl_FragColor=vec4(0.,0.,0.,alpha*texture2D(falloff,st).a);
        }
      `,
    });
  }
  add(group, x, z, w, d, y, opacity) {
    const o = new Object3D();
    o.contactShadow = true;
    o.opacity = opacity;
    o.rotation.x = -Math.PI / 2;
    o.position.set(x, y, z);
    o.scale.set(w, d, 1);
    group.add(o);
    return o;
  }
  collect() {
    this.targets.length = 0;
    this.scene.traverse((o) => {
      if (o.contactShadow) this.targets.push(o);
    });
    if (this.mesh && this.strength.count >= this.targets.length) return;
    if (this.mesh) {
      this.mesh.removeFromParent();
      this.mesh.geometry.dispose();
      this.mesh.dispose();
    }
    const capacity = Math.max(128, this.targets.length);
    const geo = new PlaneGeometry(1, 1);
    const strength = (this.strength = new InstancedBufferAttribute(new Float32Array(capacity), 1));
    geo.setAttribute('strength', strength.setUsage(DynamicDrawUsage));
    const mesh = (this.mesh = new InstancedMesh(geo, this.material, capacity));
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.renderOrder = -1;
    mesh.count = 0;
    this.scene.add(mesh);
  }
  update() {
    if (!this.mesh) return;
    let used = 0;
    for (const o of this.targets) {
      if (o.opacity < 0.002) continue;
      let a = o;
      while (a && a.visible) a = a.parent;
      if (a) continue;
      this.mesh.setMatrixAt(used, o.matrixWorld);
      this.strength.array[used++] = o.opacity;
    }
    this.mesh.count = used;
    this.strength.needsUpdate = true;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
