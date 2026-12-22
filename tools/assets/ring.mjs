// The arena camera only sees distant props and furniture. Keep the live
// cat rigs, room planes and collision surfaces untouched. A second pack
// provides close-up models before the player can roam around the home.
import { readFile } from 'node:fs/promises';
import { inflateRawSync } from 'node:zlib';
import { packMesh } from './mesh-delta.mjs';
import { MeshoptSimplifier } from 'meshoptimizer';

const pad = (n) => (n + 3) & ~3;
const buffer = (v) => Buffer.from(v.buffer, v.byteOffset, v.byteLength);
async function background(name) {
  const data = inflateRawSync(await readFile(new URL('../../src/assets/' + name + '.bin', import.meta.url)));
  const length = data.readUInt32LE();
  const header = JSON.parse(data.subarray(4, 4 + length));
  const chunks = [];
  let pos = 4 + pad(length);
  for (const part of header) {
    const [key, material, , len] = part;
    const count = data.readUInt32LE(pos),
      n = data.readUInt32LE(pos + 4);
    const scale = data.readFloatLE(pos + 8);
    let at = data.byteOffset + pos + 12;
    const take = (T, n) => {
      const out = new T(data.buffer, at, n);
      at += out.byteLength;
      return out;
    };
    const coords = take(Int16Array, count * 3);
    const uv = take(Uint16Array, count * 2);
    const faces = Uint32Array.from(take(Uint16Array, n));
    const normals = take(Int8Array, count * 3);
    const vertices = Float32Array.from(coords, (x) => x / scale);
    const attrs = new Float32Array(5 * count);
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < 3; j++) attrs[5 * i + j] = normals[3 * i + j] / 127;
      for (let j = 0; j < 2; j++) attrs[5 * i + 3 + j] = uv[2 * i + j] / 65535;
    }
    const leaf = material.endsWith('Leaf');
    const seat = ['armchair', 'chester', 'settee', 'pillows0', 'pillows1'].includes(key);
    const ratio = leaf ? 0.31 : seat ? 0.22 : 0.125;
    const [low] = MeshoptSimplifier.simplifyWithAttributes(
      faces,
      vertices,
      3,
      attrs,
      5,
      [0.009, 0.009, 0.009, 0.03, 0.03],
      null,
      Math.min(n, Math.max(72, 3 * Math.floor((n * ratio) / 3))),
      seat ? 0.035 : 0.071,
      leaf ? ['Prune'] : ['Prune', 'Permissive']
    );
    const indices = low.length >= 24 ? low : faces;
    const [remap, used] = MeshoptSimplifier.compactMesh(indices);
    function gather(source, arity) {
      const target = new source.constructor(used * arity);
      for (let v = 0; v < count; v++)
        if (remap[v] < used) {
          for (let j = 0; j < arity; j++) target[remap[v] * arity + j] = source[v * arity + j];
        }
      return buffer(target);
    }
    const pre = Buffer.alloc(12);
    pre.writeUInt32LE(used);
    pre.writeUInt32LE(indices.length, 4);
    pre.writeFloatLE(scale, 8);
    const chunk = Buffer.concat([
      pre,
      gather(coords, 3),
      gather(uv, 2),
      buffer(Uint16Array.from(indices)),
      gather(normals, 3),
    ]);
    part[3] = chunk.length;
    chunks.push(chunk, Buffer.alloc(pad(chunk.length) - chunk.length));
    pos += pad(len);
  }
  const updated = Buffer.from(JSON.stringify(header));
  const meta = Buffer.alloc(4 + pad(updated.length));
  meta.writeUInt32LE(updated.length);
  updated.copy(meta, 4);
  return packMesh(Buffer.concat([meta, ...chunks]), name);
}

export const ringModels = {
  name: 'ring-models',
  setup(builder) {
    builder.onLoad({ filter: /ring-bank\.js$/ }, async () => {
      await MeshoptSimplifier.ready;
      const parts = await Promise.all(['furniture', 'objects'].map(background));
      return { loader: 'js', contents: 'export default ' + JSON.stringify({ preview: true, parts }) };
    });
  },
};
