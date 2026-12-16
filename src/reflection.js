import * as T from 'three';

// One local reflection probe for each map's largest glazed room. Bake only
// the static set. Dynamic actors are picked up in the screen-space pass.
// [probe x,y,z, minimum x, maximum x, minimum z, maximum z]
const rooms = [
  [0.16, 1.317, -4.64, -4.6, 5.3, -10.4, 1.48],
  [0.18, 1.33, -4.49, -4.94, 4.62, -11.8, 1.29],
  [7.953, 1.413, -11.64, 2.678, 13.52, -16.47, -7.51],
  [-0.54, 1.36, -3.77, -6.918, 7.102, -8.291, 2.796],
];

export const probeUniforms = () => ({
  roomCube: { value: null },
  probeLevel: { value: 0 },
  probeMin: { value: new T.Vector3() },
  probeMax: { value: new T.Vector3() },
  probeOrigin: { value: new T.Vector3() },
});

export function bakeReflection(g, map) {
  const u = g.uniforms;
  u.roomCube.value = null;
  u.probeLevel.value = 0;
  if (g.lightweight || g.tier === 0) return;
  const [x, y, z, left, right, near, far] = rooms[map];
  const res = g.compact ? 128 : 256;
  const target = (g.reflection ??= new T.WebGLCubeRenderTarget(res, {
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
    magFilter: T.LinearFilter,
    depthBuffer: true,
  }));
  const camera = new T.CubeCamera(0.036, 45, target);
  camera.layers.set(3);
  camera.position.set(x, y, z);
  u.probeMin.value.set(left - 0.08, -0.02, near - 0.08);
  u.probeMax.value.set(right + 0.08, 3.06, far + 0.08);
  u.probeOrigin.value.copy(camera.position);
  const mood = u.mood.value,
    cast = u.castStrength.value,
    depth = u.castMap.value;
  // Disable the sampler as well. On context restoration the cube is baked
  // before the first moving shadow pass. Sampling here would allocate its
  // depth texture with the previous preset’s dimensions.
  u.castMap.value = null;
  u.mood.value = 0;
  u.castStrength.value = 0;
  g.visibility.all();
  try {
    camera.update(g.renderer, g.scene);
    u.roomCube.value = target.texture;
    u.probeLevel.value = g.compact ? 0.913 : 1;
  } finally {
    g.renderer.setRenderTarget(null);
    u.mood.value = mood;
    u.castStrength.value = cast;
    u.castMap.value = depth;
  }
}

export const probeShader = `
uniform samplerCube roomCube;
uniform vec3 probeMin,probeMax,probeOrigin;
uniform float probeLevel;
// Project the reflected ray onto the room, then sample from the probe's
// centre. The closest plane, not the camera, anchors the virtual reflection.
vec3 localReflection(vec3 p,vec3 ray,float lod){
  if(probeLevel<.01)return vec3(0.);
  vec2 edge=min(p.xz-probeMin.xz,probeMax.xz-p.xz);
  if(min(edge.x,edge.y)<0.)return vec3(0.);
  vec3 boundary=mix(probeMin,probeMax,step(vec3(0.),ray));
  vec3 t=abs(boundary-p)/max(vec3(.00001),abs(ray));
  vec3 hit=p+ray*min(t.x,min(t.y,t.z));
  vec3 radiance=textureLod(roomCube,hit-probeOrigin,lod).rgb;
  #ifndef EXTERIOR
    radiance*=smoothstep(.0,1.18,min(edge.x,edge.y));
  #endif
  return radiance;
}`;
