import * as T from 'three';
import { walls, solids, mapId, bounds } from './level.js';
import { clamp, step } from './math.js';

// A low-frequency irradiance field follows the active floor plan. Four bands
// store L0 and the three first-order directional terms in a single 3D texture.
// Characters, floors and curtains can sample the same incoming light without
// tracing every lamp for every pixel, or illuminating through closed walls.
function portals() {
  const lamps = [];
  for (const b of walls) {
    if (!b.name.includes('窗') || b.h < 2) continue;
    const length = b.horiz ? b.w : b.d;
    const count = Math.max(1, Math.ceil(length / 1.62));
    const nx = b.horiz ? 0 : b.x < 0 ? 1 : -1,
      nz = b.horiz ? (b.z < 0 ? 1 : -1) : 0;
    for (let i = 0; i < count; i++) {
      const offset = ((i + 0.5) / count - 0.5) * length;
      lamps.push({
        x: b.x + (b.horiz ? offset : 0.247 * nx),
        y: b.name === '落地窗' ? 1.367 : 1.674,
        z: b.z + (b.horiz ? 0.247 * nz : offset),
        color: [0x608fef, 0xffdcad, 0xc9dffc, 0xffdab0][mapId],
        strength: ((mapId === 0 ? 1.423 : 1.896) * length) / count,
        radius: 6.132,
        nx,
        nz,
      });
    }
  }
  return lamps;
}
function boxes() {
  return solids
    .filter((o) => o.h > 0.192 && o.w * o.d > 0.109 && (!o.wall || o.h > 1.3))
    .map((o) => ({
      x: o.x,
      y: o.h,
      z: o.z,
      w: o.w * 0.49,
      d: o.d * 0.49,
      wall: !!o.wall,
      weight: o.wall ? 1 : o.h > 1.12 ? 0.82 : 0.62,
    }));
}

// A slab test in the XZ plane yields the height of the shadow at a whole
// column of samples. Only vertical fade and the cosine lobe vary with height.
function illuminate(data, layout, source, geometry) {
  const { w, ny, depth, bx, bz, dx, dz } = layout;
  const { x, y, z, color, radius: r, strength, nx, nz } = source;
  const red = ((color >> 16) & 255) / 255,
    green = ((color >> 8) & 255) / 255,
    blue = (color & 255) / 255;
  const nearby = geometry.filter(
    (o) =>
      Math.abs(o.x - x) < r + o.w &&
      Math.abs(o.z - z) < r + o.d &&
      !(Math.abs(o.x - x) < o.w + 0.043 && Math.abs(o.z - z) < o.d + 0.043 && y < o.y + 0.043)
  );
  const beginX = Math.max(0, Math.floor((x - r - bx) / dx));
  const endX = Math.min(w, Math.ceil((x + r - bx) / dx));
  const beginZ = Math.max(0, Math.floor((z - r - bz) / dz));
  const endZ = Math.min(depth, Math.ceil((z + r - bz) / dz));
  const portal = nx !== undefined;
  const pendant = !portal && y > 1.91;
  for (let j = beginZ; j < endZ; j++) {
    const az = bz + j * dz - z;
    const iz = 1 / (az || 0.00001);
    for (let i = beginX; i < endX; i++) {
      const ax = bx + i * dx - x;
      const radial = ax * ax + az * az;
      if (radial > r * r) continue;
      const ix = 1 / (ax || 0.00001);
      const range = Math.sqrt(radial);
      const incidence = portal ? clamp((nx * ax + nz * az + 0.24) / (range + 0.24), 0, 1) : 1;
      if (incidence === 0) continue;
      let shadow = -5,
        opacity = 0;
      for (const o of nearby) {
        const a = (o.x - o.w - x) * ix,
          b = (o.x + o.w - x) * ix;
        const c = (o.z - o.d - z) * iz,
          d = (o.z + o.d - z) * iz;
        const near = Math.max(Math.min(a, b), Math.min(c, d), 0.015);
        const far = Math.min(Math.max(a, b), Math.max(c, d), 1);
        if (near >= far) continue;
        const limit = y + (o.y - y) / (o.y >= y ? near : far);
        if (limit <= shadow) continue;
        shadow = limit;
        opacity = o.weight;
        if (shadow >= 3.2 && opacity === 1) break;
      }
      const spread = 0.112 + range * 0.077;
      const id = (j * w + i) * 12;
      const power = strength * (portal ? 0.46 + 0.54 * incidence : mapId === 0 ? 1 : 0.69);
      for (let k = 0; k < ny; k++) {
        const height = ((k + 0.5) * 3) / ny;
        const ay = height - y;
        const r2 = radial + ay * ay;
        const t = 1 - r2 / (r * r);
        if (t <= 0) continue;
        const inv = 1 / Math.sqrt(r2 + 0.114);
        const vig = pendant && mapId === 0 ? 0.321 + 1.045 * step(0.496, 0.961, -ay * inv) : 0.917;
        const intensity = (power * t * t * vig) / (1 + r2 * (portal ? 0.38 : 0.546));
        const transmitted = 1 - opacity * (1 - step(shadow - spread, shadow + spread, height));
        const direct = intensity * transmitted;
        const base = 0.348 * direct + 0.117 * intensity * (0.15 + 0.85 * transmitted);
        const weight = 0.502 * direct * inv;
        const at = id + k * w * depth * 12;
        data[at] += base * red;
        data[at + 1] += base * green;
        data[at + 2] += base * blue;
        data[at + 3] -= weight * ax * red;
        data[at + 4] -= weight * ax * green;
        data[at + 5] -= weight * ax * blue;
        data[at + 6] -= weight * ay * red;
        data[at + 7] -= weight * ay * green;
        data[at + 8] -= weight * ay * blue;
        data[at + 9] -= weight * az * red;
        data[at + 10] -= weight * az * green;
        data[at + 11] -= weight * az * blue;
      }
    }
  }
}

export function bakeLights(g, lamps) {
  const { xmin, xmax, zmin, zmax } = bounds;
  const spanX = xmax - xmin,
    spanZ = zmax - zmin;
  const coarse = matchMedia('(pointer:coarse)').matches;
  const spacing = coarse ? 0.321 : 0.247,
    ny = coarse ? 8 : 11;
  // WebGL 2 guarantees at least 256 cells in each dimension.
  const w = Math.min(224, Math.ceil(spanX / spacing) + 1),
    depth = Math.min(224, Math.ceil(spanZ / spacing) + 1);
  const layout = { w, ny, depth, bx: xmin, bz: zmin, dx: spanX / (w - 1), dz: spanZ / (depth - 1) };
  const geometry = boxes(),
    cells = ny * w * depth;
  const values = new Float32Array(cells * 12);
  for (const source of [...lamps, ...portals()]) illuminate(values, layout, source, geometry);
  const bytes = new Uint8Array(cells * 16);
  for (let b = 0; b < 4; b++) {
    for (let i = 0; i < cells; i++) {
      const a = i * 12 + b * 3,
        offset = (b * cells + i) * 4;
      for (let c = 0; c < 3; c++) {
        const v = values[a + c];
        bytes[offset + c] =
          b === 0 ? Math.min(255, Math.round(Math.sqrt(v) * 132)) : Math.round(clamp(v * 59 + 128, 0, 255));
      }
      bytes[offset + 3] = 255;
    }
  }
  const t = new T.Data3DTexture(bytes, w, depth, ny * 4);
  t.minFilter = T.LinearFilter;
  t.magFilter = T.LinearFilter;
  t.needsUpdate = true;
  const u = g.uniforms;
  u.irradiance.value?.dispose();
  u.irradiance.value = t;
  u.field.value.set(
    0.5 / w - (xmin * (1 - 1 / w)) / spanX,
    0.5 / depth - (zmin * (1 - 1 / depth)) / spanZ,
    (1 - 1 / w) / spanX,
    (1 - 1 / depth) / spanZ
  );
  u.cellHeight.value = 0.5 / ny;
}
