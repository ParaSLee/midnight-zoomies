// Pack small CC0 objects into a single mip-safe atlas to batch room details.
import path from 'node:path';
import sharp from 'sharp';
import { Matrix4, Vector3, Quaternion } from 'three';
import { asset, compress, gltf, simplify } from './pack.mjs';

const objects = [
  ['cardboard_box_01', 'parcel', 820],
  ['book_encyclopedia_set_01', 'library', 327, [0, 1, 2, 3]],
  ['wicker_basket_01', 'wicker', 6800],
  ['wicker_basket_02', 'weave', 2100, [0]],
  ['ceramic_vase_01', 'glaze', 1840],
  ['ceramic_vase_03', 'slender', 1460],
  ['food_apple_01', 'apple', 531],
  ['football', 'soccer', 575, [1]],
  ['american_football', 'gridiron', 632],
  [
    'tea_set_01',
    'tea',
    1070,
    { 0: 'square', 1: 'cup', 2: 'saucer', 3: 'soup', 4: 'cream', 5: 'teapot', 8: 'cream', 9: 'teapot' },
  ],
  ['potted_plant_04', 'succulent', 1150, [0, 2, 3]],
  ['ceiling_fan', 'fan', 1200, { 0: 'fan', 1: 'blades' }],
  ['boombox', 'cassette', 1223],
  ['binder_notebook', 'notebook', 510, { 0: 'notes', 1: 'notebook' }],
];
const span = 448,
  margin = 8,
  active = span - margin * 2,
  cols = 4,
  edge = span * cols;
const metadata = [],
  body = [],
  tiles = [],
  seen = new Map();
for (const [id, name, n, filter] of objects) {
  const dir = path.join(process.argv[2], 'ph', id);
  const source = await gltf(path.join(dir, id + '.gltf'));
  const { doc } = source;
  for (const [i, node] of doc.nodes.entries()) {
    if (node.mesh === undefined) continue;
    const include =
      !filter ||
      (Array.isArray(filter) && filter.includes(i)) ||
      (filter && !Array.isArray(filter) && filter[i]);
    if (!include) continue;
    const key = typeof include === 'string' ? include : name;
    const m = new Matrix4().compose(
      new Vector3().fromArray(node.translation || [0, 0, 0]),
      new Quaternion().fromArray(node.rotation || [0, 0, 0, 1]),
      new Vector3().fromArray(node.scale || [1, 1, 1])
    );
    for (const primitive of doc.meshes[node.mesh].primitives) {
      const ref = doc.materials[primitive.material].pbrMetallicRoughness.baseColorTexture.index;
      const image = path.join(dir, doc.images[doc.textures[ref].source].uri);
      if (!seen.has(image)) {
        if (tiles.length >= cols * cols) throw Error('Atlas full');
        const left = (tiles.length % cols) * span,
          top = Math.floor(tiles.length / cols) * span;
        const input = await sharp(image)
          .resize(active, active)
          .extend({
            left: margin,
            right: margin,
            top: margin,
            bottom: margin,
            extendWith: 'copy',
          })
          .png()
          .toBuffer();
        tiles.push({ input, left, top });
        seen.set(image, [left + margin, top + margin]);
      }
      const data = simplify(source, primitive, n);
      const count = data.readUInt32LE();
      const base = data.byteOffset + 12 + 6 * count;
      const uv = new Uint16Array(data.buffer, base, 2 * count);
      const offsets = seen.get(image);
      for (let i = 0; i < uv.length; i++)
        uv[i] = Math.round((uv[i] * active + offsets[i % 2] * 65535) / edge);
      metadata.push([key, 'wares', m.toArray().map((x) => Math.round(1e6 * x) / 1e6), data.length]);
      body.push(data, Buffer.alloc((4 - (data.length % 4)) % 4));
    }
  }
}
const json = Buffer.from(JSON.stringify(metadata));
const size = Buffer.alloc(4);
size.writeUInt32LE(json.length);
await compress('objects', Buffer.concat([size, json, Buffer.alloc((4 - (json.length % 4)) % 4), ...body]));
await sharp({ create: { width: edge, height: edge, background: '#aaa', channels: 3 } })
  .composite(tiles)
  .webp({ quality: 79, effort: 5 })
  .toFile(asset('wares.webp'));
