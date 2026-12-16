// Generate only extra index buffers from already packed geometry. No raw
// assets or network access are required to rebuild this distance level.
import { readFile } from 'node:fs/promises';
import { inflateRawSync } from 'node:zlib';
import { MeshoptSimplifier } from 'meshoptimizer';
import { asset, compress } from './pack.mjs';
const chunks = [];
for (const library of ['furniture', 'objects']) {
  const data = inflateRawSync(await readFile(asset(library + '.bin')));
  const length = data.readUInt32LE();
  const header = JSON.parse(data.subarray(4, 4 + length));
  let cursor = 4 + ((length + 3) & ~3);
  for (const [name, mat, , bytes] of header) {
    const count = data.readUInt32LE(cursor),
      n = data.readUInt32LE(cursor + 4);
    const scale = data.readFloatLE(cursor + 8);
    let start = data.byteOffset + cursor + 12;
    const take = (Type, size) => {
      const v = new Type(data.buffer, start, size);
      start += v.byteLength;
      return v;
    };
    const pos = Float32Array.from(take(Int16Array, count * 3), (v) => v / scale);
    const uv = take(Uint16Array, count * 2);
    const indices = Uint32Array.from(take(Uint16Array, n));
    const normals = take(Int8Array, count * 3);
    const attrs = new Float32Array(count * 5);
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < 3; j++) attrs[5 * i + j] = normals[3 * i + j] / 127;
      for (let j = 0; j < 2; j++) attrs[5 * i + 3 + j] = uv[2 * i + j] / 65535;
    }
    // Respect UV seams. Do not decimate foliage across the alpha cards.
    const [reduced] = MeshoptSimplifier.simplifyWithAttributes(
      indices,
      pos,
      3,
      attrs,
      5,
      [0.012, 0.012, 0.012, 0.083, 0.083],
      null,
      Math.max(144, 3 * Math.floor(n * 0.097)),
      0.028,
      mat.endsWith('Leaf') ? ['LockBorder'] : ['Prune']
    );
    const packed = Uint16Array.from(reduced.length < n * 0.81 ? reduced : []);
    const block = Buffer.alloc(2);
    block.writeUInt16LE(packed.length);
    chunks.push(block, Buffer.from(packed.buffer));
    console.log(name, mat, n / 3, '->', (packed.length || n) / 3);
    cursor += (bytes + 3) & ~3;
  }
}
await compress('distance', Buffer.concat(chunks));
