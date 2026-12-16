// Original recordings supplied by BigSoundBank under CC0. See CREDITS.md.
// Source files in the input folder are named by their four-digit catalog id.
import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { asset } from './pack.mjs';
const ff = process.env.FFMPEG || 'ffmpeg';
const rate = 24000;
const samples = [
  ['call0', '0098', 0.067, 0.752, 117],
  ['call1', '0098', 2.17, 0.616, 118],
  ['call2', '0098', 1.026, 0.851, 97],
  ['call3', '0098', 3.197, 0.821, 114],
  ['chirrup', '1890', 0.16, 1.927, 135],
  ['step0', '0165', 1.067, 0.346, 53],
  ['step1', '0165', 1.691, 0.376, 53],
  ['step2', '0165', 2.911, 0.322, 53],
  ['step3', '0165', 3.537, 0.429, 53],
  ['ceramic0', '1643', 0.035, 1.193, 85],
  ['ceramic1', '1645', 0.079, 1.22, 85],
  ['tin', '0247', 0, 0.699, 97],
  ['keyboard', '1734', 0.267, 0.884, 128],
  ['purr', '0981', 2.763, 5.762, 44, 0.23],
  ['rain', '1289', 7.9, 5.728, 118, 0.34],
  ['birds', '0999', 2.167, 10.54, 382, 0.39],
  ['cicada', '2396', 0.272, 4.362, 525, 0.201],
];
const buffers = [],
  offsets = {};
let position = 0;
function add(a) {
  buffers.push(Buffer.from(a.buffer, a.byteOffset, a.byteLength));
  position += a.length;
}
function fade(a, len) {
  const f = Math.round(len * rate);
  if (f) {
    for (let j = 0; j < f; j++) {
      const t = (j / f) * Math.PI * 0.5;
      const i = a.length - f + j;
      a[j] = a[j] * Math.sin(t) + a[i] * Math.cos(t);
    }
    return a.subarray(0, a.length - f);
  }
  for (let i = 0; i < Math.round(rate * 0.006); i++) a[i] *= i / (rate * 0.006);
  for (let i = 0; i < Math.round(rate * 0.041); i++) a[a.length - i - 1] *= i / (rate * 0.041);
  return a;
}
for (const [name, src, from, len, hi, loop = 0] of samples) {
  const data = execFileSync(
    ff,
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-ss',
      String(from),
      '-i',
      path.join(process.argv[2], src + '.mp3'),
      '-t',
      String(len),
      '-af',
      'highpass=f=' + hi,
      '-ac',
      '1',
      '-ar',
      String(rate),
      '-f',
      'f32le',
      '-',
    ],
    { maxBuffer: 4096000 }
  );
  const a = fade(new Float32Array(data.buffer, data.byteOffset, data.byteLength / 4), loop);
  let peak = 0.0001;
  for (const s of a) peak = Math.max(peak, Math.abs(s));
  for (let j = 0; j < a.length; j++) a[j] = (0.891 * a[j]) / peak;
  add(new Float32Array(0.094 * rate));
  offsets[name] = [position / rate, a.length / rate];
  add(a);
}
add(new Float32Array(rate * 0.187));
execFileSync(
  ff,
  [
    '-hide_banner',
    '-loglevel',
    'error',
    '-f',
    'f32le',
    '-ar',
    String(rate),
    '-ac',
    '1',
    '-i',
    '-',
    '-c:a',
    'libmp3lame',
    '-b:a',
    '64k',
    '-y',
    asset('foley.mp3'),
  ],
  { input: Buffer.concat(buffers) }
);
await writeFile(asset('samples.json'), JSON.stringify(offsets, null, 2) + '\n');
console.log('Packed', samples.length, 'sounds into', (position / rate).toFixed(2), 'seconds');
