// Offline-only conversion. The game itself needs neither loaders nor a network.
import { readFile, writeFile } from 'node:fs/promises';
import { deflateRawSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
await MeshoptSimplifier.ready;

export const asset = (name) => fileURLToPath(new URL('../../src/assets/' + name, import.meta.url));
export async function gltf(file) {
  const bytes = await readFile(file);
  let doc, buffer;
  if (file.endsWith('.glb')) {
    const len = bytes.readUInt32LE(12);
    doc = JSON.parse(bytes.subarray(20, 20 + len));
    buffer = bytes.subarray(28 + len);
  } else {
    doc = JSON.parse(bytes);
    buffer = await readFile(path.join(path.dirname(file), doc.buffers[0].uri));
  }
  function view(n) {
    const v = doc.bufferViews[n],
      begin = v.byteOffset || 0;
    return buffer.subarray(begin, begin + v.byteLength);
  }
  function get(n) {
    const a = doc.accessors[n];
    const Type = {
      5120: Int8Array,
      5121: Uint8Array,
      5122: Int16Array,
      5123: Uint16Array,
      5125: Uint32Array,
      5126: Float32Array,
    }[a.componentType];
    const width = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type];
    const v = doc.bufferViews[a.bufferView];
    const offset = (v.byteOffset || 0) + (a.byteOffset || 0);
    const stride = (v.byteStride || width * Type.BYTES_PER_ELEMENT) / Type.BYTES_PER_ELEMENT;
    const values = new Type(buffer.buffer, buffer.byteOffset + offset, stride * (a.count - 1) + width);
    if (stride === width) return values;
    const out = new Type(width * a.count);
    for (let k = 0; k < a.count; k++)
      for (let j = 0; j < width; j++) out[k * width + j] = values[k * stride + j];
    return out;
  }
  return { doc, view, get };
}

export function simplify(source, primitive, target, actor = false, flags = ['Prune']) {
  const { get } = source;
  const a = primitive.attributes;
  const p = get(a.POSITION),
    n = get(a.NORMAL),
    uv = get(a.TEXCOORD_0);
  let indices = Uint32Array.from(get(primitive.indices));
  const attributes = new Float32Array((p.length / 3) * 5);
  for (let j = 0, k = 0; j < p.length; j += 3, k += 5) {
    attributes[k] = n[j];
    attributes[k + 1] = n[j + 1];
    attributes[k + 2] = n[j + 2];
    attributes[k + 3] = uv[(2 * j) / 3];
    attributes[k + 4] = uv[(2 * j) / 3 + 1];
  }
  if (indices.length > target * 3) {
    const [next] = MeshoptSimplifier.simplifyWithAttributes(
      indices,
      p,
      3,
      attributes,
      5,
      [0.027, 0.027, 0.027, 0.16, 0.16],
      null,
      target * 3,
      0.32,
      flags
    );
    indices = next;
  }
  const [remap, count] = MeshoptSimplifier.compactMesh(indices);
  if (count >= 65536) throw Error('Needs further simplification');
  function pack(values, width, Type, factor) {
    const out = new Type(count * width);
    for (let i = 0; i < remap.length; i++) {
      const k = remap[i];
      if (k >= count) continue;
      for (let j = 0; j < width; j++) {
        const v = Math.round(values[i * width + j] * factor);
        out[k * width + j] = v;
        if (out[k * width + j] !== v) throw Error('Quantization overflow ' + v);
      }
    }
    return out;
  }
  const scale = Math.min(65536, Math.floor(32766 / p.reduce((m, v) => Math.max(m, Math.abs(v)), 0)));
  const header = Buffer.alloc(12);
  header.writeUInt32LE(count, 0);
  header.writeUInt32LE(indices.length, 4);
  header.writeFloatLE(scale, 8);
  const data = [
    header,
    pack(p, 3, Int16Array, scale),
    pack(uv, 2, Uint16Array, 65535),
    Uint16Array.from(indices),
    pack(n, 3, Int8Array, 127),
  ];
  if (actor) {
    const joints = pack(get(a.JOINTS_0), 4, Uint8Array, 1);
    const weights = pack(get(a.WEIGHTS_0), 4, Uint8Array, 255);
    for (let i = 0; i < weights.length; i += 4) {
      const sorted = [i, i + 1, i + 2, i + 3].map((j) => [weights[j], joints[j]]).sort((a, b) => b[0] - a[0]);
      for (let j = 0; j < 4; j++) [weights[i + j], joints[i + j]] = sorted[j];
    }
    data.push(joints, weights);
  }
  console.log(count, 'vertices', indices.length / 3, 'triangles');
  return Buffer.concat(data.map((a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength)));
}
export async function compress(name, buffer) {
  const compressed = deflateRawSync(buffer, { level: 9 });
  console.log(name, compressed.byteLength);
  await writeFile(asset(name + '.bin'), compressed);
}
export async function webp(src, name, size = 1024, quality = 80) {
  const output = sharp(src)
    .resize(size, size, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality, effort: 6 });
  const { size: bytes } = await output.toFile(asset(name + '.webp'));
  console.log(name, bytes);
}
