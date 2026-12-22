import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { webkit } from 'playwright-core';
import { launchChrome, closeBrowser, launchFirefox } from '../tools/browser.mjs';
import { clips } from '../src/voices.js';
import { cutCalls } from '../tools/voice-chunks.mjs';

process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY = '1';
const engine = process.env.BROWSER_ENGINE || 'chrome';
const target = process.env.SITE || 'https://release.local/midnight-zoomies/';
const base = new URL(target);
const folder = resolve('.shots/site');
const content = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.mp3': 'audio/mpeg',
  '.css': 'text/css',
};
const launch = () =>
  engine === 'firefox' ? launchFirefox() : engine === 'webkit' ? webkit.launch() : launchChrome();
const cmd = (page, name) =>
  page
    .locator('[data-cmd="' + name + '"]:visible')
    .first()
    .click();
const shot = (p, name) => p.screenshot({ path: '.shots/site-' + engine + '-' + name + '.jpg', quality: 91 });
async function session(t, options = {}, hold = false) {
  const browser = await launch();
  t.after(() => closeBrowser(browser));
  const page = await browser.newPage(options);
  const errors = [],
    requests = [];
  page.setDefaultTimeout(18000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (
      m.type() === 'error' ||
      /GL_INVALID|WebGL.*INVALID|INCOMPLETE_FRAMEBUFFER|3D renderer unavailable/i.test(m.text())
    )
      errors.push(m.text().slice(0, 120));
  });
  page.on('request', (r) => {
    if (r.url().startsWith('https:') || r.url().startsWith('http:')) requests.push(r.url());
  });
  let release;
  const wait = new Promise((done) => (release = done));
  if (!process.env.SITE || hold)
    await page.route(base.origin + '/**', async (r) => {
      const { pathname } = new URL(r.request().url());
      if (hold && /\/main-.*\.js$/.test(pathname)) await wait;
      if (process.env.SITE) return r.continue();
      const file = resolve(folder, pathname.slice(base.pathname.length) || 'index.html');
      if (!file.startsWith(folder + sep)) return r.abort();
      const data = await readFile(file).catch(() => null);
      await r.fulfill({
        status: data ? 200 : 404,
        body: data || 'File missing',
        contentType: content[extname(file)] || 'application/octet-stream',
      });
    });
  await page.addInitScript(() => {
    window.addEventListener('game-ready', () => (window.onlineReady = true));
    window.notes = [];
    const original = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (time, offset, length) {
      if (this.buffer?.duration < 4 && offset > 0.04 && length > 0.12 && Number.isFinite(length)) {
        const samples = this.buffer.getChannelData(0),
          hz = this.buffer.sampleRate;
        let energy = 0;
        for (let i = Math.round(offset * hz); i < (offset + length) * hz; i++)
          energy += samples[i] * samples[i];
        const note = { time, offset, length, energy: energy / hz / length, rate: this.playbackRate.value };
        this.addEventListener('ended', () => (note.end = this.context.currentTime));
        notes.push(note);
      }
      return original.apply(this, arguments);
    };
  });
  return { page, release, requests, errors };
}

test(
  'Pages with one slow module: choose skin and map, cancel and re-enter 3D without losing a tap',
  { timeout: 55000 },
  async (t) => {
    const {
      page: p,
      release,
      errors,
      requests,
    } = await session(t, { viewport: { width: 1366, height: 768 } }, true);
    try {
      await p.goto(target, { waitUntil: 'commit' });
      await p.waitForSelector('[data-fast-start]');
      await cmd(p, 'skin-5');
      await cmd(p, 'maps');
      await cmd(p, 'map-1');
      await p.waitForFunction(() => document.querySelector('.starterShot').naturalWidth > 0);
      await shot(p, 'selection');
      assert.equal(await p.innerText('#currentCat'), '花卷');
      assert.equal(await p.innerText('.currentPlace b'), '日式住宅');
      await cmd(p, 'battle');
      await cmd(p, 'close');
      await cmd(p, 'duel');
      assert.match(await p.innerText('.entrance'), /花卷\s*\/\s*日式住宅/);
      release();
      await p.waitForSelector('#hud.battle #clockLeft');
      await p.waitForFunction(() => window.onlineReady);
      assert.equal(await p.locator('.foe').count(), 1);
      assert.equal(await p.locator('.lite').count(), 0);
      assert.ok(
        !requests.some((x) =>
          /\/(?:owner-|room-bank-|plan\d-|overhead-|bristles-|moves-|bundler-|jsQR-)/.test(x)
        ),
        'unrelated content fetched'
      );
      await p.keyboard.down('f');
      await p.waitForFunction(() => notes.length >= 1);
      await p.keyboard.up('f');
      const [note] = await p.evaluate(() => notes);
      assert.ok(note.energy > 0.00025, 'actual decoded sound must be audible');
      assert.ok(
        clips.some(
          (c) =>
            Math.abs(c.duration - note.length) < 0.0001 &&
            ['roll', 'hiss', 'growl', 'snarl', 'yowl'].includes(c.group)
        )
      );
      await p.waitForTimeout(320);
      await shot(p, 'fight');
      await cmd(p, 'pause');
      await cmd(p, 'home');
      assert.equal(await p.innerText('#currentCat'), '花卷');
      assert.equal(await p.innerText('.currentPlace b'), '日式住宅');
      await cmd(p, 'free');
      await p.waitForSelector('#hud.free #where');
      assert.ok(requests.some((u) => u.includes('/owner-')));
      assert.ok(requests.some((u) => u.includes('/room-bank-')));
      await p.waitForTimeout(450);
      await shot(p, 'explore');
      await cmd(p, 'pause');
      await cmd(p, 'home');
      for (const map of [3, 2, 0]) {
        await cmd(p, 'maps');
        await cmd(p, 'map-' + map);
        await p.locator('.loadingMap').waitFor({ state: 'detached' });
        await cmd(p, 'battle');
        await p.locator('.foe').first().waitFor();
        await p.waitForTimeout(267);
        await shot(p, 'map' + map);
        await cmd(p, 'pause');
        await cmd(p, 'home');
      }
      assert.deepEqual(errors, []);
    } finally {
      release();
      if (errors.length) console.log(errors.slice(0, 6));
      await p.close();
    }
  }
);

test(
  'The lite site enters by touch in portrait, rotates and sends only the selected voice',
  { timeout: 43000 },
  async (t) => {
    const {
      page: p,
      release,
      requests,
      errors,
    } = await session(
      t,
      { isMobile: engine !== 'firefox', hasTouch: true, viewport: { width: 390, height: 844 } },
      true
    );
    try {
      await p.goto(new URL('lite.html?cat=墨宝', base).href, { waitUntil: 'commit' });
      await p.waitForSelector('[data-fast-start]');
      await p.waitForFunction(() => document.querySelector('.starterShot').naturalWidth > 0);
      assert.equal(await p.innerText('#currentCat'), '墨宝');
      await shot(p, 'phone');
      await p.tap('[data-cmd="battle"]');
      release();
      await p.waitForSelector('#hud.battle');
      assert.equal(await p.locator('.pad').count(), 3);
      await p.tap('.pad-meow');
      await p.waitForFunction(() => notes.length);
      await p.tap('.pad-paw');
      await p.setViewportSize({ width: 844, height: 390 });
      await p.waitForTimeout(260);
      await shot(p, 'phone-fight');
      assert.ok(
        requests.filter((u) => /\/\d+-.*\.mp3/.test(u)).length < 10,
        'must not fetch entire audio library'
      );
      assert.ok(!requests.some((u) => /\/(?:director|graphics|owner|room-bank|cat|bundler)-/.test(u)));
      assert.deepEqual(errors, []);
    } finally {
      release();
      await p.close();
    }
  }
);

test('A failed main module offers a retry and lite mode can return to 3D', { timeout: 56000 }, async (t) => {
  const { page: p, errors } = await session(t);
  await p.route(/\/main-[\w-]+\.js$/, (r) => r.abort(), { times: 1 });
  await p.goto(target, { waitUntil: 'commit' });
  await p.locator('#load.error #liteRetry').waitFor();
  await p.locator('#liteRetry').click();
  await p.waitForURL((u) => u.searchParams.get('lite') === '1');
  await p.waitForFunction(() => window.onlineReady);
  assert.ok(await p.locator('body.lite').count());
  errors.length = 0;
  await p.goto(new URL('lite.html', base).href);
  await p.waitForFunction(() => window.onlineReady);
  await cmd(p, 'settings');
  await cmd(p, 'renderer');
  await p.waitForURL(/\/index\.html$/);
  await p.waitForFunction(() => window.onlineReady);
  assert.equal(await p.locator('body.lite').count(), 0);
  assert.deepEqual(errors, []);
  await p.close();
});

test(
  'Every streamed MP3 region decodes to the samples used by the offline game',
  { timeout: 33000 },
  async (t) => {
    if (process.env.SITE) return t.skip('Local build validation');
    const { page: p } = await session(t);
    await p.route('https://audio.local/', (r) =>
      r.fulfill({ contentType: 'text/html', body: '<!doctype html>' })
    );
    await p.goto('https://audio.local/');
    const bank = await readFile('src/assets/voices.mp3');
    const cuts = cutCalls(bank);
    const report = await p.evaluate(
      async ({ bank, regions }) => {
        const offline = new OfflineAudioContext(1, 1, 24000);
        const decode = async (base64) =>
          offline.decodeAudioData(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)).buffer);
        const all = (await decode(bank)).getChannelData(0);
        const results = [];
        for (const { id, start, duration, offset, bytes } of regions) {
          const short = (await decode(bytes)).getChannelData(0);
          let a = Math.round(start * 24000),
            b = Math.round(offset * 24000);
          let error = 0,
            power = 0,
            n = Math.round(duration * 24000);
          for (let i = 0; i < n; i++) {
            error += (all[a + i] - short[b + i]) ** 2;
            power += all[a + i] ** 2;
          }
          results.push({ id, ratio: error / power, volume: power / n });
        }
        return results;
      },
      {
        bank: bank.toString('base64'),
        regions: cuts.map(({ bytes, offset }, i) => ({
          id: i,
          offset,
          bytes: bytes.toString('base64'),
          start: clips[i].start,
          duration: clips[i].duration,
        })),
      }
    );
    assert.deepEqual(
      report.filter(({ ratio, volume }) => !(ratio < 0.005 && volume > 0.0002)),
      []
    );
    await p.close();
  }
);
