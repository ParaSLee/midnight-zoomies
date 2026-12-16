import { bed, mapId, touches } from './level.js';

import { step } from './math.js';

// Both the mesh and the soft support use the same placement. Ramp into the
// rounded border instead of stepping twelve centimetres up in a single tick.
export const pillowX = () => Math.min(bed.w * 0.5 - 0.394, 1.154);
export function pillowTop(p) {
  const x = Math.abs(p.x - bed.x - pillowX());
  const z = Math.abs(Math.abs(p.z - bed.z) - bed.d * 0.23);
  const nx = step(0.334, 0.214, x),
    nz = step(0.222, 0.172, z / bed.d);
  return bed.h + 0.091 * nx * nz;
}

// Shared by the rug meshes, the paw contacts and the footstep mixer.
// Width and depth are always in world space, regardless of the weave.
export const rugs = [
  [
    [0, 0.285, -4.339, 4.26, 4.39],
    [1, 9.35, -8.1, 7.84, 3.56],
    [2, 13.05, 0.31, 5.37, 4.66],
    [2, 10.35, 8.34, 4.73, 3.16],
    [1, -8.101, -7.327, 3.436, 3.617],
    [0, -7.584, -0.825, 3.633, 3.227],
  ],
  [[1, -7.267, 2.961, 3.07, 2.13]],
  [
    [0, 7.596, -10.449, 5.275, 4.893],
    [1, 16.417, -11.547, 7.18, 3.51],
    [2, 19.562, -1.283, 5.141, 4.66],
    [0, -1.334, -11.407, 4.462, 5.6],
    [1, 8.626, 2.687, 5.278, 4.67],
  ],
  [],
];
export const tatami = [
  [-0.164, -3.164, 9.39, 8.856],
  [-13.723, -2.566, 7.61, 9.996],
];
export function surfaceAt(p, y = 0) {
  if (y > 0.107) {
    if (p.ride >= 0) return 'deck';
    if (touches(p, bed, 0)) return 'cloth';
    return 'wood';
  }
  if (mapId === 3) return p.z < -12.627 ? 'wood' : 'stone';
  for (const [, x, z, w, d] of rugs[mapId]) {
    if (Math.abs(p.x - x) < w * 0.5 && Math.abs(p.z - z) < d * 0.5) return 'cloth';
  }
  if (mapId === 1)
    for (const [x, z, w, d] of tatami) {
      if (Math.abs(p.x - x) < w * 0.5 && Math.abs(p.z - z) < d * 0.5) return 'straw';
    }
  return 'wood';
}
