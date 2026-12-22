// Requires the local development server, Chromium and an FFmpeg build with libx264.
import { open } from './browser.mjs';
import { createReplay } from './replay.mjs';
import { createRoam } from './roam.mjs';
import { createArenaReel } from './arena-reel.mjs';
import { createBrawler } from './brawl.mjs';
import { createSocial } from './social.mjs';
import { createReel } from './reel.mjs';
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const fps = Number(process.env.FPS || 60);
const width = Number(process.env.WIDTH || 1280);
const ffmpeg = process.env.FFMPEG || 'ffmpeg';
const social = process.env.MODE === 'social';
const free = process.env.MODE === 'free';
const film = process.env.MODE === 'film';
const arena = process.env.MODE === 'arena';
const tall = arena && process.env.PORTRAIT === '1';
const maxSeconds = film || arena ? 51 : 35;
const file =
  process.argv[2] ||
  (arena
    ? tall
      ? '午夜猫车-竖屏实录.mp4'
      : '午夜猫车-飞扑连蹬.mp4'
    : social
      ? '午夜猫车-猫猫拳.mp4'
      : film
        ? '午夜猫车-四地图实录.mp4'
        : free
          ? '午夜猫车-自由探索.mp4'
          : '午夜猫车-实机演示.mp4');
const intro = Math.round(1.6 * fps);
const resultLength = arena || film || social ? 1 : Math.ceil(2.35 * fps);
const raw = '.shots/replay.pcm',
  take = '.shots/replay-video.mp4';
execFileSync(ffmpeg, ['-version']);
const { page, close, errors } = await open({
  w: tall ? 405 : width,
  dpr: tall ? width / 405 : 1,
  h: tall ? 720 : Math.round((width * 9) / 16),
  mobile: tall,
  params: 'static=1',
});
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
    arena ? 'slow' : 'medium',
    '-crf',
    arena ? '19' : film || social ? '19' : '18',
    ...(arena ? ['-maxrate', tall ? '6500k' : '9000k', '-bufsize', '14M'] : []),
    take,
  ],
  { stdio: ['pipe', 'ignore', 'inherit'] }
);
const exited = once(encoder, 'exit');
let f = 0;
try {
  await page.waitForFunction(() => window.dev && !document.querySelector('#load'));
  await page.evaluate(
    async ([src, free, reel, seconds, arena]) => {
      const d = window.dev;
      d.freeze();
      d.settings.classic = !arena;
      d.reset('menu');
      const makeDriver = (0, eval)('(' + src + ')');
      const drive = makeDriver();
      const filmCapture = reel && (0, eval)('(' + reel + ')')(d, makeDriver);
      window.recordTime = 0;
      window.offline = new OfflineAudioContext(2, 48000 * seconds, 48000);
      // Keep the real synth and its scheduling, mapping the audio clock to captured frames.
      const audio = new Proxy(window.offline, {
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
      await Promise.all([d.sound.foley.ready, d.sound.speech.ready]);
      if (!d.sound.speech.buffer) throw Error('Could not decode the speech bank');
      if (!d.sound.foley.buffer) throw Error('Could not decode the offline audio bank');
      const starts = new WeakMap();
      window.advanceCapture = (frame, fps, intro) => {
        window.recordTime = frame / fps;
        if (filmCapture) return filmCapture(fps);
        if (free && frame === Math.floor(fps * 0.17)) d.command('skin-1');
        if (frame === intro) d.command(free ? 'free' : 'race');
        if (d.game.phase !== 'result') {
          d.advance(1 / fps, drive);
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
    [
      arena
        ? 'function(){return {fight:' + createBrawler.toString() + '}}'
        : (free || social ? createRoam : createReplay).toString(),
      free,
      arena
        ? createArenaReel.toString()
        : social
          ? createSocial.toString()
          : film
            ? createReel.toString()
            : '',
      maxSeconds + 1,
      arena,
    ]
  );
  let shown = 0;
  for (; f < fps * maxSeconds && shown < resultLength; f++) {
    const phase = await page.evaluate((args) => window.advanceCapture(...args), [f, fps, intro]);
    if (phase === 'result' || phase === 'outro') shown++;
    const data = await page.screenshot({ type: 'jpeg', quality: 96, timeout: 12000 });
    if (arena && process.env.STILLS && f % Math.ceil(fps / 6) === 0)
      await writeFile(process.env.STILLS + '/frame-' + String(f).padStart(4, '0') + '.jpg', data);
    if (!encoder.stdin.write(data)) await once(encoder.stdin, 'drain');
    if (f % fps === 0) console.log(f / fps, phase);
  }
  encoder.stdin.end();
  assert.equal((await exited)[0], 0);
  assert.deepEqual(errors, []);
  assert.equal(shown, resultLength);
  const stats = await page.evaluate(() => window.dev.game.summary());
  if (arena) {
    const events = await page.evaluate(() => window.dev.capturedEvents);
    if (process.env.REEL_LOG) console.log(JSON.stringify(events));
    for (const type of ['flurry', ...(tall ? [] : ['clash']), 'knockout', 'damage', 'meow', 'technique'])
      assert.ok(
        events.some((e) => e[1] === type),
        'Missing ' + type
      );
    for (const kind of ['box', 'kick', 'pounce']) {
      assert.ok(
        events.some((e) => e[1] === 'damage' && e[6] === kind && !e[3]),
        'Missing ' + kind
      );
    }
    assert.ok(
      events.some((e) => e[1] === 'damage' && e[3]),
      'Missing replay contact'
    );
    assert.ok(
      events.some((e) => e[1] === 'damage' && e[5]),
      'Missing charged hit'
    );
    console.log('Real-time and replay events', events.length);
  } else if (social) {
    const events = await page.evaluate(() => window.dev.capturedEvents);
    for (const type of ['groom', 'clap', 'caught', 'touch', 'wake', 'break'])
      assert.ok(
        events.some((e) => e[0] === type),
        'Missing ' + type
      );
    assert.equal(events.filter((e) => e[0] === 'slap' && e[2] === 2).length, 2);
    console.log('Captured social interactions', events);
  } else if (free) {
    assert.ok(await page.evaluate(() => window.dev.game.allDone));
    assert.ok(stats.evaded > 0);
    console.log('Completed free roam', await page.evaluate(() => window.dev.game.tasks));
  } else {
    assert.equal(stats.rank, 1);
    assert.ok(stats.sleepWin);
    console.log(stats);
  }
  const s = await page.evaluate(async () => {
    const b = await window.offline.startRendering(),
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
    'volume=' + (social ? 2.15 : 1.32) + ',afade=t=out:st=' + (length - 0.35) + ':d=0.35',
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
