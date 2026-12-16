export const TAU = Math.PI * 2,
  sin = Math.sin,
  cos = Math.cos,
  PI = Math.PI;
export const clamp = (v, low = 0, high = 1) => Math.max(low, Math.min(high, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => mix(a, b, 1 - Math.exp(-k * dt));
export const smooth = (t) => ((t = clamp(t)), t * t * (3 - 2 * t));
export const step = (a, b, t) => smooth((t - a) / (b - a));
export const angleDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export const dampAngle = (a, b, k, dt) => a + angleDiff(a, b) * (1 - Math.exp(-k * dt));
export const mod = (x, m) => ((x % m) + m) % m;
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export function rng(seed = 83921) {
  return (a = 0, b = 1) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return a + ((b - a) * (seed >>> 0)) / 4294967296;
  };
}
export function pick(random, arr) {
  return arr[Math.floor(random() * arr.length)];
}
export function timeText(n, precise = true) {
  if (!isFinite(n)) return '--:--' + (precise ? '.--' : '');
  const pad = (v) => String(Math.floor(v)).padStart(2, '0');
  return pad(n / 60) + ':' + pad(n % 60) + (precise ? '.' + pad((n * 100) % 100) : '');
}
// Catmull-Rom interpolation of radius and position tracks.
export function curve(pts, t, out = []) {
  const l = pts.length - 1,
    v = Math.max(0, Math.min(t, 1)) * l,
    i = Math.min(l - 1, Math.floor(v)),
    u = v - i;
  const a = pts[Math.max(0, i - 1)],
    b = pts[i],
    c = pts[i + 1],
    d = pts[Math.min(l, i + 2)];
  const aa = u * (u * (1 - u * 0.5) - 0.5),
    bb = u * u * (1.5 * u - 2.5) + 1,
    cc = u * (0.5 + u * (2 - 1.5 * u)),
    dd = u * u * (u - 1) * 0.5;
  for (let k = 0; k < b.length; k++) out[k] = a[k] * aa + b[k] * bb + c[k] * cc + d[k] * dd;
  return out;
}
