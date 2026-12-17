// Requires the local development server. Record real animation frame times.
// Input is scripted, but the browser drives both the game and the renderer.
import assert from 'node:assert/strict';
import { open } from './browser.mjs';
import { createBrawler } from './brawl.mjs';
import { createReplay } from './replay.mjs';
import { maps } from '../src/level.js';

const mode = process.env.MODE || 'battle';
assert.ok(['battle', 'duel', 'race'].includes(mode));
const mobile = process.env.TOUCH === '1';
const lite = process.env.LITE === '1';
const cycles = Number(process.env.CYCLES || 1);
const duration = Number(process.env.DURATION || 10);
const cpu = Number(process.env.CPU || 1);
const list = process.env.MAPS?.split(',').map(Number) ?? maps.map((_, i) => i);
assert.ok(list.length && list.every((i) => Number.isInteger(i) && maps[i]));
assert.ok(
  Number.isInteger(cycles) &&
    cycles > 0 &&
    Number.isFinite(duration) &&
    duration > 0 &&
    Number.isFinite(cpu) &&
    cpu >= 1
);
const params = process.env.LOW ? 'quality=low' : '';
const { page, errors, close } = await open({
  w: Number(process.env.WIDTH) || (mobile ? 393 : 1536),
  h: Number(process.env.HEIGHT) || (mobile ? 852 : 864),
  dpr: Number(process.env.DPR) || 2,
  mobile,
  lite,
  params,
});
try {
  let throttle;
  if (cpu !== 1) {
    throttle = await page.context().newCDPSession(page);
    await throttle.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  }
  await page.waitForFunction(() => window.dev && !document.querySelector('#load'), null, { timeout: 30000 });
  const info = await page.evaluate(() => ({
    css: [innerWidth, innerHeight],
    dpr: devicePixelRatio,
    renderer: window.dev.g.lite ? '2D' : '3D',
    startMs: Math.round(performance.now()),
    browser: navigator.userAgent,
  }));
  console.log(JSON.stringify({ ...info, mode, cpu }));
  assert.equal(info.renderer, lite ? '2D' : '3D');
  for (let round = 0; round < cycles; round++) {
    for (const id of list) {
      const result = await page.evaluate(
        async ({ id, duration, src, mode }) => {
          const { dev: d } = window;
          if (d.game.mode !== 'menu') d.reset('menu');
          const start = performance.now();
          if (id !== d.game.map) await d.command('map-' + id);
          if (d.game.map !== id) throw Error('Could not load requested map');
          const readyMs = Math.round(performance.now() - start);
          const input = (0, eval)('(' + src + ')')();
          d.reset(mode);
          const read = d.controls.read;
          d.controls.read = () => input(d.game);
          const frame = () => new Promise(requestAnimationFrame);
          for (let i = 0; d.game.phase === 'countdown'; i++) {
            await frame();
            if (i > 3200) throw Error('Countdown did not finish');
          }
          const first = await frame(),
            times = [],
            levels = new Set();
          let last = first;
          while (last - first < duration * 1000 && d.game.phase !== 'result') {
            const now = await frame();
            times.push(now - last);
            last = now;
            levels.add(d.g.budget.tier);
          }
          d.controls.read = read;
          const n = times.length;
          times.sort((a, b) => a - b);
          const precise = (v) => Math.round(v * 10) / 10;
          const r = d.g.renderer;
          return {
            readyMs,
            frames: n,
            seconds: precise((last - first) / 1000),
            fps: precise((n * 1000) / (last - first)),
            p95Ms: precise(times[Math.floor(0.95 * n)]),
            maxMs: precise(times[n - 1]),
            over100ms: times.filter((t) => t > 100).length,
            tiers: [...levels],
            pixels: d.stats().resolution,
            ...r?.info.memory,
            programs: r?.info.programs.length,
            glError: r?.getContext().getError() ?? 0,
            paused: d.game.paused,
          };
        },
        { id, duration, mode, src: (mode === 'race' ? createReplay : createBrawler).toString() }
      );
      console.log(JSON.stringify({ round: round + 1, map: maps[id].name, ...result }));
      assert.equal(result.glError, 0);
      assert.equal(result.paused, false);
      assert.ok(result.frames > 0);
      assert.deepEqual(errors, []);
    }
  }
  if (throttle) await throttle.detach();
} finally {
  await close();
}
