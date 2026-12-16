// Requires the local development server, Chromium and an FFmpeg build with libx264.
import { open } from './browser.mjs';
import { createReplay } from './replay.mjs';
import { createRoam } from './roam.mjs';
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const fps = Number(process.env.FPS || 60);
const width = Number(process.env.WIDTH || 1280);
const ffmpeg = process.env.FFMPEG || 'ffmpeg';
const free = process.env.MODE === 'free';
const file = process.argv[2] || (free ? '午夜猫车-自由探索.mp4' : '午夜猫车-实机演示.mp4');
const intro = Math.round(1.6 * fps);
const resultLength = Math.ceil(2.35 * fps);
const raw = '.shots/replay.pcm',
  take = '.shots/replay-video.mp4';
execFileSync(ffmpeg, ['-version']);
const { page, close, errors } = await open({ w: width, h: Math.round((width * 9) / 16), params: 'static=1' });
const encoder = spawn(
  ffmpeg,
  [
    '-loglevel',
    'error',
    '-y',
    '-f',
    'image2pipe',
    '-framerate',
    String(fps),
    '-vcodec',
    'mjpeg',
    '-i',
    'pipe:0',
    '-an',
    '-vf',
    'scale=in_range=pc:out_range=tv,format=yuv420p',
    '-c:v',
    'libx264',
    '-preset',
    'medium',
    '-crf',
    '18',
    take,
  ],
  { stdio: ['pipe', 'ignore', 'inherit'] }
);
const exited = once(encoder, 'exit');
let f = 0;
try {
  await page.evaluate(
    ([src, free]) => {
      const d = window.dev;
      d.freeze();
      d.reset('menu');
      window.drive = (0, eval)('(' + src + ')')();
      window.recordTime = 0;
      window.offline = new OfflineAudioContext(2, 48000 * 36, 48000);
      // Keep the real synth and its scheduling, mapping the audio clock to captured frames.
      const audio = new Proxy(offline, {
        get(t, key) {
          if (key === 'currentTime') return window.recordTime;
          if (key === 'state') return 'running';
          const a = Reflect.get(t, key, t);
          return typeof a === 'function' ? a.bind(t) : a;
        },
      });
      window.AudioContext = function () {
        return audio;
      };
      d.sound.unlock();
      if (!d.sound.ctx) throw Error('Offline audio initialization failed');
      window.starts = new WeakMap();
      window.advanceCapture = (frame, fps, intro) => {
        window.recordTime = frame / fps;
        if (free && frame === Math.floor(fps * 0.17)) d.command('skin-1');
        if (frame === intro) d.command(free ? 'free' : 'race');
        if (d.game.phase !== 'result') {
          const start = Math.floor((frame * 90) / fps),
            end = Math.floor(((frame + 1) * 90) / fps);
          for (let i = start; i < end; i++) {
            window.recordTime = i / 90;
            d.advance(1 / 90, drive(d.game));
          }
          d.sound.update(d.game);
          d.render(1 / fps);
        }
        for (const animation of document.getAnimations()) {
          if (!starts.has(animation)) {
            starts.set(animation, frame);
            animation.pause();
          }
          animation.currentTime = ((frame - starts.get(animation)) * 1000) / fps;
        }
        return free && d.game.elapsed >= 22.78 ? 'outro' : d.game.phase;
      };
    },
    [(free ? createRoam : createReplay).toString(), free]
  );
  let shown = 0;
  for (; f < fps * 35 && shown < resultLength; f++) {
    const phase = await page.evaluate((args) => window.advanceCapture(...args), [f, fps, intro]);
    if (phase === 'result' || phase === 'outro') shown++;
    const data = await page.screenshot({ type: 'jpeg', quality: 96, timeout: 12000 });
    if (!encoder.stdin.write(data)) await once(encoder.stdin, 'drain');
    if (f % fps === 0) console.log(f / fps, phase);
  }
  encoder.stdin.end();
  assert.equal((await exited)[0], 0);
  assert.deepEqual(errors, []);
  assert.equal(shown, resultLength);
  const stats = await page.evaluate(() => dev.game.summary());
  if (free) {
    assert.ok(await page.evaluate(() => dev.game.allDone));
    assert.ok(stats.evaded > 0);
    console.log('Completed free roam', await page.evaluate(() => dev.game.tasks));
  } else {
    assert.equal(stats.rank, 1);
    assert.ok(stats.sleepWin);
    console.log(stats);
  }
  const s = await page.evaluate(async () => {
    const b = await offline.startRendering(),
      l = b.getChannelData(0),
      r = b.getChannelData(1);
    const pcm = new Int16Array(b.length * 2);
    for (let i = 0; i < l.length; i++) {
      pcm[i * 2] = Math.round(Math.max(-1, Math.min(1, l[i])) * 32767);
      pcm[i * 2 + 1] = Math.round(Math.max(-1, Math.min(1, r[i])) * 32767);
    }
    const bytes = new Uint8Array(pcm.buffer),
      parts = [];
    for (let i = 0; i < bytes.length; i += 24576)
      parts.push(btoa(String.fromCharCode(...bytes.subarray(i, i + 24576))));
    return parts.join('');
  });
  await writeFile(raw, Buffer.from(s, 'base64'));
} finally {
  if (!encoder.stdin.writableEnded) encoder.stdin.end();
  await close();
}
const length = (f / fps).toFixed(4);
execFileSync(
  ffmpeg,
  [
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-i',
    take,
    '-f',
    's16le',
    '-ar',
    '48000',
    '-ac',
    '2',
    '-i',
    raw,
    '-t',
    length,
    '-c:v',
    'copy',
    '-af',
    'volume=1.32,afade=t=out:st=' + (length - 0.35) + ':d=0.35',
    '-c:a',
    'aac',
    '-b:a',
    '160k',
    '-movflags',
    '+faststart',
    file,
  ],
  { stdio: 'inherit' }
);
console.log(file, length + ' seconds, ' + fps + ' fps');
