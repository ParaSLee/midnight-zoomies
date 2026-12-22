import * as T from 'three';
import { bytes, texture } from './rig.js';
import { group, mesh } from './mesh.js';
import bank from './ring-bank.js';
import wares from './assets/wares.webp';
import armchair from './assets/armchair.webp';
import chester from './assets/chester.webp';
import settee from './assets/settee.webp';
import fern from './assets/fern.webp';
import fernLeaf from './assets/fernLeaf.webp';
import taro from './assets/taro.webp';
import taroLeaf from './assets/taroLeaf.webp';
import pendant from './assets/pendant.webp';
import pillows from './assets/pillows.webp';
import timber from './assets/timber.webp';
import wool from './assets/wool.webp';

const albedo = { wares, armchair, chester, settee, fern, fernLeaf, taro, taroLeaf, pendant, pillows };
export const woodGrain = () => texture(timber, true);
export const upholstery = () => texture(wool, true);

let reduced, next;
function loadModels(packed) {
  const data = bytes(packed);
  const headerSize = new DataView(data.buffer, data.byteOffset, 4).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(data.subarray(4, 4 + headerSize)));
  const library = {};
  let cursor = 4 + ((headerSize + 3) & ~3);
  for (const [name, material, matrix, length] of header) {
    let offset = data.byteOffset + cursor;
    const take = (Type, count) => {
      const a = new Type(data.buffer, offset, count);
      offset += a.byteLength;
      return a;
    };
    const [count, indices] = take(Uint32Array, 2);
    const [scale] = take(Float32Array, 1);
    const geo = new T.BufferGeometry();
    const attr = (name, input, size, factor) =>
      geo.setAttribute(
        name,
        new T.Float32BufferAttribute(
          Float32Array.from(input, (n) => n / factor),
          size
        )
      );
    attr('position', take(Int16Array, count * 3), 3, scale);
    attr('uv', take(Uint16Array, count * 2), 2, 65535);
    geo.setIndex(new T.BufferAttribute(take(Uint16Array, indices), 1));
    attr('normal', take(Int8Array, count * 3), 3, 127);
    if (reduced) {
      const n = reduced[next] + (reduced[next + 1] << 8);
      next += 2;
      if (n) geo.userData.far = new Uint16Array(reduced.buffer, reduced.byteOffset + next, n);
      next += n * 2;
    }
    geo.applyMatrix4(new T.Matrix4().fromArray(matrix));
    geo.computeBoundingBox();
    const e = (library[name] ??= { bounds: new T.Box3(), meshes: [] });
    e.meshes.push({ material, geo });
    e.bounds.union(geo.boundingBox);
    cursor += (length + 3) & ~3;
  }
  for (const { bounds, meshes } of Object.values(library)) {
    const center = bounds.getCenter(new T.Vector3());
    const size = bounds.getSize(new T.Vector3());
    for (const { geo } of meshes) {
      geo.translate(-center.x, -bounds.min.y, -center.z);
      geo.scale(1 / size.x, 1 / size.y, 1 / size.z);
    }
  }
  return library;
}
function unpackBank({ parts, distance }) {
  reduced = distance ? bytes(distance) : null;
  next = 0;
  const loaded = Object.assign({}, ...parts.map(loadModels));
  if (reduced && next !== reduced.length) throw Error('Furniture level mismatch');
  return loaded;
}
let library = unpackBank(bank);
let ready = !bank.preview;
export const closeupsReady = () => ready;
export async function loadCloseups() {
  if (ready) return;
  const { default: full } = await import('./room-bank.js');
  if (ready) return;
  library = unpackBank(full);
  ready = true;
}
const coolWhite = 0xffffff;
export function furnish(d, p, model, x, y, z, width, height, depth, ry = 0, tint = coolWhite) {
  const a = group(p, x, y, z, ry);
  a.scale.set(width, height, depth);
  d.modelMaterials ??= {};
  for (const { material, geo } of library[model].meshes) {
    const leaf = material.endsWith('Leaf');
    const m = (d.modelMaterials[material] ??= d.g.material({
      tex: texture(albedo[material]),
      gloss: leaf ? 0.114 : 0.058,
      type: leaf ? 'CUTOUT FOLIAGE' : material === 'wares' ? 'WARES' : '',
      vertexColors: true,
      side: leaf ? T.DoubleSide : T.FrontSide,
    }));
    d.obj(mesh(a, geo, m), tint);
  }
  return a;
}
