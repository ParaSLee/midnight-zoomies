import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { restoreMesh } from '../../src/mesh-delta.js';

// Reorder vertex and index bytes for DEFLATE. Mesh order, weights, triangle
// winding and the on-disk artist files stay intact. The browser only needs
// the compact descriptor list and the inverse transform.
export function packMesh(raw, type) {
  const data = Buffer.from(raw);
  const fields = [];
  function field(start, count, stride) {
    if (!count) return;
    const wide = stride > 0,
      step = Math.abs(stride);
    const shift = wide ? 16 : 24;
    const source = wide
      ? new Uint16Array(raw.buffer, raw.byteOffset + start, count)
      : raw.subarray(start, start + count);
    for (let i = 0; i < count; i++) {
      const diff = source[i] - (i < step ? 0 : source[i - step]);
      const delta = (diff << shift) >> shift;
      const code = (delta << 1) ^ (delta >> 31);
      data[start + i] = code;
      if (wide) data[start + count + i] = code >>> 8;
    }
    fields.push([start, count, stride]);
  }
  function mesh(start) {
    const vertices = raw.readUInt32LE(start),
      indices = raw.readUInt32LE(start + 4);
    const pos = start + 12;
    field(pos, 3 * vertices, 3);
    field(pos + 6 * vertices, 2 * vertices, 2);
    field(pos + 10 * vertices, indices, 1);
    field(pos + 10 * vertices + 2 * indices, 3 * vertices, -3);
  }
  if (type === 'cat' || type === 'owner') mesh(0);
  else if (type === 'detail' || type === 'distance') {
    const size = type === 'detail' ? 4 : 2;
    for (let i = 0; i < raw.length; ) {
      const n = raw.readUIntLE(i, size);
      field(i + size, n, 1);
      i += size + 2 * n;
    }
  } else {
    const h = raw.readUInt32LE(0);
    const table = JSON.parse(raw.subarray(4, 4 + h));
    let pos = 4 + ((h + 3) & ~3);
    for (const [, , , len] of table) {
      mesh(pos);
      pos += (len + 3) & ~3;
    }
    assert.equal(pos, raw.length);
  }
  const compressed = deflateRawSync(data, { level: 9 });
  assert.ok(raw.equals(restoreMesh(inflateRawSync(compressed), fields)), 'Mesh did not round-trip: ' + type);
  return { packed: compressed.toString('base64'), fields };
}

export const meshDelta = {
  name: 'lossless-geometry',
  setup(build) {
    build.onLoad(
      { filter: /[\\/](?:cat|owner|detail|furniture|objects|distance)\.bin$/ },
      async ({ path }) => {
        const type = basename(path, '.bin');
        const buffer = await readFile(path);
        const result = packMesh(inflateRawSync(buffer), type);
        return { loader: 'js', contents: 'export default ' + JSON.stringify(result) };
      }
    );
  },
};
