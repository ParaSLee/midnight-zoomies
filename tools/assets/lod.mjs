// Index-only rig LOD. All levels address the very same bind coordinates,
// UVs and weights, which avoids a pose discontinuity on a threshold crossing.
import { MeshoptSimplifier } from 'meshoptimizer';
import { readFile } from 'node:fs/promises';
import { unpack } from '../../src/rig.js';
import { asset, compress } from './pack.mjs';
const { pos, normals, uv, index, weights, joint } = unpack(await readFile(asset('cat.bin'), 'base64'));
const vertices = pos.length / 3;
const attrs = new Float32Array(vertices * 8);
for (let j = 0; j < vertices; j++) {
  attrs.set(normals.subarray(3 * j, 3 * j + 3), 8 * j);
  attrs[8 * j + 3] = uv[2 * j] / 65535;
  attrs[8 * j + 4] = uv[2 * j + 1] / 65535;
  for (let k = 0; k < 4; k++) {
    const id = joint[4 * j + k];
    const w = weights[4 * j + k];
    if (id >= 7 && id < 23) attrs[8 * j + 5] += w * (1 + ((id - 7) % 4)) * 0.25;
    if (id >= 4 && id < 7) attrs[8 * j + 6] += w;
    if (id >= 5 && id <= 6) attrs[8 * j + 7] += w;
  }
}
const blocks = [];
for (const target of [8000, 3300]) {
  const [reduced, error] = MeshoptSimplifier.simplifyWithAttributes(
    Uint32Array.from(index),
    pos,
    3,
    attrs,
    8,
    [0.011, 0.011, 0.011, 0.075, 0.075, 0.052, 0.088, 0.037],
    null,
    3 * target,
    0.18,
    ['Prune']
  );
  const packed = Uint16Array.from(reduced);
  const header = Buffer.alloc(4);
  header.writeUInt32LE(packed.length);
  console.log(packed.length / 3 + ' triangles, ' + new Set(packed).size + ' vertices, error ' + error);
  blocks.push(header, Buffer.from(packed.buffer));
}
await compress('detail', Buffer.concat(blocks));
