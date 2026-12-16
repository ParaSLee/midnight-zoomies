import path from 'node:path';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { Vector3, Quaternion, Matrix4 } from 'three';
import { asset, gltf, simplify, compress, webp } from './pack.mjs';

const root = process.argv[2],
  file = (name) => path.join(root, 'ph', name);
const models = [
  ['sofa_02', 'settee', 2600, 530],
  ['sofa_03', 'chester', 3900, 640],
  ['mid_century_lounge_chair', 'armchair', 2850, 510],
  ['throw_pillows_01', 'pillows', 2010, 384],
  ['potted_plant_02', 'taro', 2220, 384],
  ['potted_plant_01', 'fern', 1560, 384],
  ['modern_ceiling_lamp_01', 'pendant', 1610, 320],
];
let index = [],
  payload = [],
  done = new Set();
for (const [name, longName, budget, size] of models) {
  const source = await gltf(file(name + '/' + name + '.gltf'));
  const { doc } = source;
  for (const [j, node] of doc.nodes.entries()) {
    if (node.mesh === undefined) continue;
    if ((name === 'potted_plant_02' && j === 2) || (name === 'potted_plant_01' && j === 1)) continue; // individual gravel
    const m = doc.meshes[node.mesh];
    const M = new Matrix4().compose(
      new Vector3(...(node.translation || [])),
      new Quaternion(...(node.rotation || [])),
      new Vector3(...(node.scale || [1, 1, 1]))
    );
    for (const primitive of m.primitives) {
      const mat = doc.materials[primitive.material];
      if (mat.alphaMode === 'BLEND') continue;
      const tex = mat.pbrMetallicRoughness?.baseColorTexture;
      if (!tex) continue;
      const pth = doc.images[doc.textures[tex.index].source].uri;
      const leaves = mat.alphaMode === 'MASK';
      const model = longName === 'pillows' ? longName + j : longName;
      const material = longName + (leaves ? 'Leaf' : '');
      if (!done.has(material)) {
        const input = file(name + '/' + pth);
        if (leaves) {
          const alpha = await sharp(file(name + '/alpha.jpg'))
            .resize(512)
            .greyscale()
            .raw()
            .toBuffer({ resolveWithObject: true });
          const out = await sharp(input)
            .resize(512)
            .joinChannel(alpha.data, { raw: alpha.info })
            .webp({ quality: 78, alphaQuality: 82 })
            .toFile(asset(material + '.webp'));
          assert.deepEqual([out.width, out.height, out.channels], [512, 512, 4]);
        } else await webp(input, material, size, 78);
        done.add(material);
      }
      // Separate leaf islands must keep their UV coverage. Pruning those
      // components to hit a triangle count can leave a nearly bare stem.
      const data = leaves
        ? simplify(source, primitive, longName === 'fern' ? 2810 : 1770, false, ['Permissive'])
        : simplify(source, primitive, budget);
      index.push([model, material, M.toArray().map((k) => Math.round(k * 100000) / 100000), data.length]);
      payload.push(data, Buffer.alloc((4 - (data.length % 4)) % 4));
    }
  }
}
const info = Buffer.from(JSON.stringify(index));
const header = Buffer.alloc(4);
header.writeUInt32LE(info.length);
await compress(
  'furniture',
  Buffer.concat([header, info, Buffer.alloc((4 - (info.length % 4)) % 4), ...payload])
);

for (const [name, code, w, normal] of [
  ['wooden_floor_01', 'oak', 1024, 768],
  ['herringbone_parquet', 'parquet', 1024, 640],
  ['tatami_mat_borderless', 'tatami', 768, 512],
  ['oak_veneer_01', 'timber', 512],
  ['concrete_floor_03', 'stone', 640],
  ['poly_wool_herringbone', 'wool', 384],
]) {
  await webp(file(name + '_Diffuse.jpg'), code, w, code === 'oak' ? 83 : 76);
  if (normal) {
    const channel = async (src, which) =>
      sharp(file(name + '_' + src + '.jpg'))
        .resize(normal)
        .extractChannel(which)
        .raw()
        .toBuffer();
    const layers = await Promise.all([channel('nor_gl', 0), channel('nor_gl', 1), channel('Rough', 0)]);
    const pixels = Buffer.alloc(3 * normal * normal);
    for (let i = 0; i < normal * normal; i++) {
      for (let j = 0; j < 3; j++) pixels[3 * i + j] = layers[j][i];
    }
    await sharp(pixels, { raw: { width: normal, height: normal, channels: 3 } })
      .webp({ quality: 80 })
      .toFile(asset(code + 'Normal.webp'));
  }
}
for (const [src, name, w] of [
  ['shanghai_bund', 'bund', 3072],
  ['chinese_garden', 'garden', 1792],
  ['garden_nook', 'backyard', 1664],
  ['residential_garden', 'campus', 1664],
])
  await webp(path.join(root, 'sky', src + '.jpg'), name, w, 76);
