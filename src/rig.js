import * as T from 'three';
import { restoreMesh } from './mesh-delta.js';
import { inflateSync } from 'three/examples/jsm/libs/fflate.module.js';

const cache = new Map();
let maxEdge = 4096;
export function limitTextures(edge) {
  maxEdge = edge;
}
function resize(t, image) {
  t.image = image;
  const length = Math.max(image.naturalWidth, image.naturalHeight);
  if (length > maxEdge) {
    const canvas = document.createElement('canvas');
    const ratio = maxEdge / length;
    canvas.width = Math.round(image.naturalWidth * ratio);
    canvas.height = Math.round(image.naturalHeight * ratio);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      t.image = canvas;
    }
  }
}

// Cap upgrades to two transfers and one GPU upload per animation frame.
// Discard an obsolete map's late images without binding them to the new one.
const uploads = [];
let inflight = 0,
  dirty = false;
const priority = { cat: 10, owner: 9, oak: 8, parquet: 8, stone: 8, tatami: 8, prints: 7, wares: 6 };
export function refineTextures() {
  if (uploads.length) {
    const { src, t, image } = uploads.shift();
    if (cache.get(src) === t) {
      // A mip size change needs a new immutable WebGL storage allocation.
      t.dispose();
      resize(t, image);
      t.needsUpdate = true;
    }
  }
  if (!dirty || inflight >= 2 || navigator.connection?.saveData) return;
  const next = [...cache.entries()].filter(([src, t]) => src.preview && !t.upgrading && t.image?.complete);
  dirty = next.length > 0;
  next.sort(([a], [b]) => (priority[b.key] || 0) - (priority[a.key] || 0));
  for (const [src, t] of next.slice(0, 2 - inflight)) {
    t.upgrading = true;
    const image = new Image();
    image.decoding = 'async';
    image.fetchPriority = 'low';
    inflight++;
    image.onload = () => {
      inflight--;
      if (cache.get(src) === t) uploads.push({ src, t, image });
    };
    image.onerror = () => {
      inflight--;
    };
    image.src = src.url;
  }
}
export function texture(src, repeat = false) {
  if (cache.has(src)) return cache.get(src);
  const image = new Image();
  const t = new T.Texture(image);
  t.flipY = false;
  t.userData.asset = true;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
  t.ready = new Promise((resolve, reject) => {
    // An embedded WebP may fire load even when a WebView declines decode().
    image.onload = () => {
      image.onload = image.onerror = null;
      resize(t, image);
      if (src.preview) dirty = true;
      t.needsUpdate = true;
      resolve(t);
    };
    image.onerror = () => {
      cache.delete(src);
      reject(new Error('Texture decode failed'));
    };
    image.src = src.preview || src;
  });
  cache.set(src, t);
  return t;
}
export function releaseTextures(used) {
  for (const [key, t] of cache) {
    if (used?.has(t)) continue;
    t.dispose();
    if (used) cache.delete(key);
  }
}
export const readyTextures = () => Promise.all(Array.from(cache.values(), (t) => t.ready));

export function bytes(data) {
  const src = atob(data.packed || data),
    a = new Uint8Array(src.length);
  for (let i = 0; i < a.length; ++i) a[i] = src.charCodeAt(i);
  return restoreMesh(inflateSync(a), data.fields);
}

export function unpack(data) {
  const block = bytes(data);
  let cursor = block.byteOffset;
  function take(Type, length) {
    const a = new Type(block.buffer, cursor, length);
    cursor += a.byteLength;
    return a;
  }
  const [count, indices] = take(Uint32Array, 2);
  const [scale] = take(Float32Array, 1);
  const pos = Float32Array.from(take(Int16Array, 3 * count), (n) => n / scale);
  const uv = take(Uint16Array, 2 * count);
  const index = take(Uint16Array, indices);
  const normals = Float32Array.from(take(Int8Array, 3 * count), (n) => n / 127);
  const joint = take(Uint8Array, 4 * count);
  const weights = Float32Array.from(take(Uint8Array, 4 * count));
  for (let i = 0; i < weights.length; i += 4) {
    const sum = weights[i] + weights[i + 1] + weights[i + 2] + weights[i + 3] || 1;
    for (let j = 0; j < 4; j++) weights[i + j] /= sum;
  }
  return { pos, normals, uv, index, joint, weights };
}

export function detailLevels(data, reduced) {
  const packed = bytes(reduced);
  const v = new DataView(packed.buffer, packed.byteOffset, packed.byteLength);
  const sets = [data.index];
  for (let i = 0; i < packed.length; ) {
    const count = v.getUint32(i, true);
    sets.push(new Uint16Array(packed.buffer, packed.byteOffset + i + 4, count));
    i += 4 + 2 * count;
  }
  let start = 0;
  data.faces = new Uint16Array(sets.reduce((n, a) => n + a.length, 0));
  data.ranges = sets.map((set, i) => {
    const used = i ? Uint16Array.from(new Set(set)).sort() : null;
    data.faces.set(set, start);
    const range = { start, count: set.length, used };
    start += set.length;
    return range;
  });
  return data;
}

// Skin once per visible character, then reuse the exact same buffers for depth,
// silhouette hair shells and colour. Bind-space attributes are shared across coats.
export class Rig {
  constructor(data, boneCount) {
    this.data = data;
    this.bones = Array.from({ length: boneCount }, () => new T.Matrix4());
    const geo = (this.geo = new T.BufferGeometry());
    const dynamic = (a) => new T.BufferAttribute(a.slice(), 3).setUsage(T.DynamicDrawUsage);
    geo.setIndex(new T.BufferAttribute(data.faces || data.index, 1));
    if (data.ranges) this.setDetail(0);
    geo.setAttribute('uv', new T.BufferAttribute(data.uv, 2, true));
    geo.setAttribute('position', dynamic(data.pos));
    geo.setAttribute('normal', dynamic(data.normals));
    geo.setAttribute('rest', new T.BufferAttribute(data.rest || data.pos, 3));
  }
  setDetail(level) {
    if (this.level === level) return;
    this.level = level;
    const { start, count, used } = this.data.ranges[level];
    this.geo.setDrawRange(start, count);
    this.used = used;
  }
  update() {
    const { pos, normals, joint, weights } = this.data;
    const attrs = this.geo.attributes;
    const out = attrs.position.array,
      n = attrs.normal.array;
    const bones = this.bones;
    const used = this.used;
    const count = used ? used.length : pos.length / 3;
    for (let vertex = 0; vertex < count; vertex++) {
      const idx = used ? used[vertex] : vertex,
        i = idx * 3,
        j = idx * 4;
      const x = pos[i],
        y = pos[i + 1],
        z = pos[i + 2];
      const u = normals[i],
        v = normals[i + 1],
        w = normals[i + 2];
      let x1 = 0,
        y1 = 0,
        z1 = 0,
        u1 = 0,
        v1 = 0,
        w1 = 0;
      for (let k = j; k < j + 4; ++k) {
        const a = weights[k];
        if (a === 0) break;
        const m = bones[joint[k]].elements;
        x1 += a * (x * m[0] + y * m[4] + z * m[8] + m[12]);
        y1 += a * (x * m[1] + y * m[5] + z * m[9] + m[13]);
        z1 += a * (x * m[2] + y * m[6] + z * m[10] + m[14]);
        u1 += a * (u * m[0] + v * m[4] + w * m[8]);
        v1 += a * (u * m[1] + v * m[5] + w * m[9]);
        w1 += a * (u * m[2] + v * m[6] + w * m[10]);
      }
      out[i] = x1;
      out[i + 1] = y1;
      out[i + 2] = z1;
      n[i] = u1;
      n[i + 1] = v1;
      n[i + 2] = w1;
    }
    attrs.position.needsUpdate = attrs.normal.needsUpdate = true;
  }
}
