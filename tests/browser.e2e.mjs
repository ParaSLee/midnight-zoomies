import test from 'node:test';
import assert from 'node:assert/strict';
import { open } from '../tools/browser.mjs';

const hasCDP = !['webkit', 'firefox'].includes(process.env.BROWSER_ENGINE);
const runBrowser = async (options, fn) => {
  const ctx = await open({ ...options, offline: true });
  const { page, errors, requests, shot, close } = ctx;
  try {
    page.setDefaultTimeout(7500);
    await page.locator('#load').waitFor({ state: 'detached' });
    assert.equal(await page.evaluate(() => typeof window.dev), 'undefined');
    const kind = options.lite || options.denyGL || options.rejectProgram ? '2d' : 'webgl2';
    assert.equal(await page.evaluate((k) => !!document.querySelector('#view').getContext(k), kind), true);
    const click = (cmd) =>
      page
        .locator('[data-cmd="' + cmd + '"]:visible')
        .first()
        .click();
    await fn({ ...ctx, click });
    assert.deepEqual(errors, []);
    assert.deepEqual(requests, []);
  } catch (error) {
    await shot(options.mobile ? 'failure-mobile' : 'failure-desktop').catch(() => {});
    throw error;
  } finally {
    await close();
  }
};

test(
  'Desktop: launch with network disabled, run to the finish, inspect, replay and explore',
  { timeout: 115000 },
  async () => {
    await runBrowser({ w: 1280, h: 720 }, async ({ page, wait, shot, click }) => {
      const key = (code) => page.keyboard.press(code);
      const read = (selector) => page.locator(selector).innerText();
      assert.equal(await read('#currentCat'), '汤圆');
      await click('skin-1');
      assert.equal(await read('#currentCat'), '年糕');
      await click('settings');
      await click('laps-3');
      await click('level-0');
      await click('music-0');
      await click('shake-0');
      await key('Escape');
      await page.reload();
      await page.locator('#load').waitFor({ state: 'detached' });
      assert.equal(await read('#currentCat'), '年糕');
      await click('settings');
      for (const command of ['level-0', 'laps-3', 'music-0', 'shake-0']) {
        assert.equal(await page.locator('[data-cmd="' + command + '"]').getAttribute('aria-pressed'), 'true');
      }
      for (const cmd of ['laps-1', 'level-1', 'music-1', 'shake-1']) await click(cmd);
      await page.getByText('完成', { exact: true }).click();
      await click('volume');
      assert.equal(await page.locator('[data-cmd="volume"]').getAttribute('aria-label'), '打开声音');
      await click('volume');
      await click('help');
      await wait(260);
      await shot('desktop-guide');
      await page.getByText('知道了', { exact: true }).click();
      await click('skin-0');
      await wait(630);
      await shot('desktop-menu');
      await click('race');
      await page.locator('#count').waitFor();
      await wait(570);
      await shot('desktop-start');
      await page.waitForFunction(() => document.querySelector('#timer').innerText !== '00:00.00');
      await page.keyboard.down('Shift');
      await wait(710);
      await key('Space');
      await wait(236);
      await key('e');
      await key('f');
      await page.keyboard.down('a');
      await wait(187);
      await page.keyboard.up('a');
      await shot('desktop-jump');
      await key('Escape');
      await page.locator('.sheet-pause').waitFor();
      const paused = await read('#timer');
      await click('settings');
      assert.equal(await page.locator('.sheet-settings [data-cmd="level-1"]').count(), 0);
      await click('tips-0');
      for (const mode of [0, 2, 1]) {
        await click('quality-' + mode);
        await wait(100);
      }
      await key('Escape');
      assert.equal(await read('#timer'), paused);
      await page.keyboard.up('Shift');
      await click('resume');
      await page.keyboard.down('w');
      await wait(200);
      assert.equal(await page.locator('#controls').isVisible(), false);
      assert.notEqual(await read('#timer'), paused);
      // React to prompts like a keyboard player, without any development hooks.
      for (let n = 0; n < 225; n++) {
        if (await page.locator('#challenge .hold').isVisible()) break;
        if (await page.locator('.callout.now').isVisible()) await key('Space');
        if (n % 21 === 11) await key('e');
        if (n % 32 === 15) await key('f');
        await wait(126);
      }
      await page.keyboard.up('w');
      await page.locator('#challenge .hold').waitFor({ timeout: 23000 });
      await page.keyboard.down('c');
      await page.locator('#challenge .judged').waitFor({ timeout: 7000 });
      await page.keyboard.up('c');
      assert.match(await read('#challenge'), /装睡成功/);
      await wait(750);
      await shot('desktop-nap');
      await page.locator('.sheet-result').waitFor();
      await wait(300);
      await shot('desktop-results');
      assert.match(await read('.sheet-result'), /装睡成功/);
      assert.equal(await page.locator('.stats>div').count(), 4);
      const best = await read('.finalTime b');
      console.log('Recorded time', best);
      const firstSheet = await read('.sheet-result');
      await click('replay');
      await page.locator('#replayBar').waitFor();
      const movie = () => page.locator('#replayFilm').getAttribute('aria-pressed');
      assert.equal(await movie(), 'true');
      await wait(3370);
      await shot('desktop-film');
      await click('angle');
      assert.equal(await movie(), 'false');
      await wait(450);
      await key('Space');
      assert.equal(await read('#replayToggle'), '继续');
      await shot('desktop-replay');
      const atPhoto = await read('#replayTimer');
      await click('photo');
      await page.locator('#studio').waitFor();
      await page.mouse.move(694, 317);
      await page.mouse.down();
      await page.mouse.move(815, 303, { steps: 5 });
      await page.mouse.up();
      await page.mouse.wheel(0, -135);
      await page.waitForFunction(() => Number(document.querySelector('#focal').value) > 39);
      await key('Escape');
      assert.equal(await read('#replayTimer'), atPhoto);
      assert.equal(await read('#replayToggle'), '继续');
      await click('hide');
      assert.equal(await page.locator('#replayBar').isVisible(), false);
      await page.mouse.click(700, 320);
      assert.equal(await page.locator('#replayBar').isVisible(), true);
      await key('v');
      assert.equal(await read('#replayAngle'), '正面');
      await key('b');
      assert.equal(await movie(), 'true');
      await click('film');
      assert.equal(await movie(), 'false');
      await click('toggle');
      await key('Escape');
      assert.equal(await read('.sheet-result'), firstSheet);
      await click('restart');
      await page.locator('#count').waitFor();
      assert.equal(await read('#timer'), '00:00.00');
      await key('Escape');
      await click('home');
      assert.equal(await read('#record b'), best);
      await page.reload();
      await page.locator('#load').waitFor({ state: 'detached' });
      assert.equal(await read('#record b'), best);
      await click('free');
      assert.equal(await page.locator('#tasks p').count(), 4);
      await click('tasks');
      assert.equal(await page.locator('#tasks p').count(), 0);
      await click('tasks');
      await page.keyboard.down('w');
      await wait(845);
      await page.keyboard.up('w');
      await page.mouse.move(510, 346);
      await page.mouse.down();
      await page.mouse.move(802, 404, { steps: 8 });
      await page.mouse.up();
      await key('Space');
      await key('f');
      await key('e');
      await wait(310);
      await shot('desktop-free');
      await key('q');
      await key('p');
      await click('home');
      assert.equal(await page.locator('#menu').isVisible(), true);
    });
  }
);

test(
  'Touch: press controls, use the joystick and sprint together, rotate screen and resume',
  { timeout: 40000 },
  async () => {
    await runBrowser({ w: 393, h: 852, mobile: true }, async ({ page, wait, shot }) => {
      const tap = (cmd) =>
        page
          .locator('[data-cmd="' + cmd + '"]:visible')
          .first()
          .tap();
      await tap('help');
      assert.match(await page.locator('.sheet').innerText(), /摇杆/);
      await page.getByText('知道了', { exact: true }).tap();
      await tap('free');
      await page.locator('#stick').waitFor();
      await wait(200);
      await shot('mobile-free');
      if (hasCDP) {
        const touch = await page.context().newCDPSession(page);
        const stick = await page.locator('#stick').boundingBox(),
          boost = await page.locator('.pad-boost').boundingBox();
        const pts = [
          { x: stick.x + stick.width * 0.5, y: stick.y + stick.height * 0.5, id: 1 },
          { x: boost.x + boost.width * 0.5, y: boost.y + boost.height * 0.5, id: 2 },
        ];
        const send = (type, touchPoints) => touch.send('Input.dispatchTouchEvent', { type, touchPoints });
        await send('touchStart', pts);
        pts[0].y -= stick.height * 0.4;
        await send('touchMove', pts);
        await wait(625);
        assert.equal(await page.locator('[data-press].active').count(), 2);
        assert.ok(
          await page
            .locator('#stamina')
            .evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a < 0.98)
        );
        await shot('mobile-stick');
        await send('touchEnd', []);
        await wait(110);
        assert.equal(await page.locator('[data-press].active').count(), 0);
        // A cancelled gesture or rotation must release the virtual controls
        // even when a separate finger is looking around and a third jumps.
        const jump = await page.locator('.pad-jump').boundingBox();
        const fingers = [
          { x: 127, y: 592, id: 1 },
          { x: 298, y: 331, id: 2 },
          { x: jump.x + jump.width * 0.5, y: jump.y + jump.height * 0.5, id: 3 },
        ];
        await send('touchStart', fingers);
        fingers[0].y -= 76;
        fingers[1].x -= 53;
        await send('touchMove', fingers);
        await wait(123);
        assert.equal(await page.locator('[data-press].active').count(), 2);
        await send('touchCancel', []);
        await wait(119);
        assert.equal(await page.locator('[data-press].active').count(), 0);
        await send('touchStart', pts);
        await page.setViewportSize({ width: 852, height: 393 });
        await wait(184);
        assert.equal(await page.locator('[data-press].active').count(), 0);
        await send('touchEnd', []);
        await page.setViewportSize({ width: 393, height: 852 });
        await touch.detach();
      }
      for (const name of ['jump', 'paw', 'meow']) await page.locator('.pad-' + name).tap();
      await tap('pause');
      await page.setViewportSize({ width: 844, height: 390 });
      await wait(315);
      await shot('mobile-landscape');
      await tap('settings');
      await wait(270);
      await shot('mobile-settings');
      await page.getByText('完成', { exact: true }).tap();
      await tap('resume');
      await wait(250);
      await tap('pause');
      await tap('home');
      await tap('race');
      await page.locator('#count').waitFor();
      await wait(3130);
      await page.locator('.pad-jump').tap();
      await wait(210);
      await shot('mobile-race');
      await tap('pause');
      await tap('home');
    });
  }
);

test(
  'Each location opens by touch, survives reload, and fits narrow and landscape screens',
  { timeout: 65000 },
  async () => {
    await runBrowser({ w: 320, h: 568, mobile: true }, async ({ page, wait, shot }) => {
      const tap = (cmd) =>
        page
          .locator('[data-cmd="' + cmd + '"]:visible')
          .first()
          .tap();
      const names = ['午夜公寓', '日式住宅', '美式住宅', '放学以后'];
      const fits = async (selector) => {
        const screen = page.viewportSize();
        const r = await page.locator(selector).boundingBox();
        assert.ok(
          r &&
            r.x >= -1 &&
            r.y >= -1 &&
            r.x + r.width <= screen.width + 1 &&
            r.y + r.height <= screen.height + 1,
          selector + ' outside ' + JSON.stringify(screen) + ' at ' + JSON.stringify(r)
        );
      };
      await tap('settings');
      await tap('quality-0');
      await page.getByText('完成', { exact: true }).tap();
      let prev = 0;
      for (const i of [1, 2, 3, 0]) {
        if (i === 3) await page.setViewportSize({ width: 740, height: 360 });
        await tap('maps');
        await page.locator('.locations').waitFor();
        await wait(290);
        await fits('.sheet-maps');
        assert.equal(await page.locator('.location').count(), 4);
        assert.equal(
          await page.locator('[data-cmd="map-' + prev + '"]').getAttribute('aria-pressed'),
          'true'
        );
        if (i === 1 || i === 3) await shot('locations-' + (i === 1 ? 'portrait' : 'landscape'));
        await tap('map-' + i);
        await page.locator('.loadingMap').waitFor({ state: 'detached' });
        assert.equal(await page.locator('.currentPlace b').innerText(), names[i]);
        if (i === 3) {
          await page.reload();
          await page.locator('#load').waitFor({ state: 'detached' });
          assert.equal(await page.locator('.currentPlace b').innerText(), names[i]);
        }
        await tap('free');
        await page.locator('#where').waitFor();
        await wait(300);
        assert.ok((await page.locator('#where').innerText()).length > 0);
        assert.ok(await page.locator('#view').evaluate((c) => c.width < c.clientWidth));
        await fits('#stick');
        await fits('.pad-jump');
        await fits('.pad-paw');
        await fits('.pad-boost');
        await page.locator('.pad-jump').tap();
        await tap('pause');
        await tap('home');
        prev = i;
      }
    });
  }
);

test('A lost WebGL device pauses play, restores the scene and can resume', { timeout: 35000 }, async (t) => {
  await runBrowser({ w: 966, h: 544 }, async ({ page, click, wait }) => {
    await click('free');
    const supported = await page.evaluate(() => {
      const gl = document.querySelector('#view').getContext('webgl2');
      window.lostDevice = gl.getExtension('WEBGL_lose_context');
      return !!window.lostDevice;
    });
    if (!supported) {
      t.skip('This browser has no loss simulation extension');
      return;
    }
    for (let n = 0; n < 2; n++) {
      await page.evaluate(() => window.lostDevice.loseContext());
      await page.locator('#load').waitFor();
      await wait(187);
      assert.match(await page.locator('#load span').innerText(), /恢复/);
      await page.evaluate(() => window.lostDevice.restoreContext());
      await page.locator('#load').waitFor({ state: 'detached', timeout: 11000 });
      await page.locator('.sheet-pause').waitFor();
      const restored = await page.evaluate(() => {
        const gl = document.querySelector('#view').getContext('webgl2');
        return !gl.isContextLost() && gl.getError() === gl.NO_ERROR;
      });
      assert.ok(restored, 'All 3D passes should draw without errors after context restoration');
      await click('resume');
      await page.keyboard.down('w');
      await wait(251);
      await page.keyboard.up('w');
      const rendered = await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => {
              resolve(document.querySelector('#view').toDataURL('image/jpeg', 0.45).length);
            })
          )
      );
      assert.ok(rendered > 7000, 'Expected a rendered frame after restoring the device');
    }
  });
});

test(
  'Deny WebGL 2 on the main file, complete a race and replay with the canvas renderer',
  { timeout: 79000 },
  async () => {
    await runBrowser({ w: 1024, h: 612, denyGL: true }, async ({ page, click, shot, wait }) => {
      await page.locator('body.lite').waitFor();
      await click('skin-2');
      await click('race');
      await page.waitForFunction(() => document.querySelector('#timer').innerText !== '00:00.00');
      await page.keyboard.down('w');
      await wait(607);
      await shot('lite-line');
      await page.keyboard.press('Space');
      await wait(1251);
      await page.keyboard.press('e');
      await page.keyboard.press('f');
      await page.locator('#challenge .hold').waitFor({ timeout: 43000 });
      await page.keyboard.up('w');
      await page.keyboard.down('c');
      await page.locator('#challenge .judged').waitFor({ timeout: 7600 });
      await page.keyboard.up('c');
      await page.locator('.sheet-result').waitFor();
      assert.match(await page.locator('.sheet-result').innerText(), /装睡成功/);
      await click('replay');
      await click('angle');
      assert.equal(await page.locator('#replayAngle').innerText(), '近景');
      await click('film');
      assert.equal(await page.locator('#replayFilm').innerText(), '慢镜');
      await click('back');
      await click('home');
    });
  }
);

test(
  'A device that cannot link a 3D program can still play without a reload',
  { timeout: 21000 },
  async () => {
    await runBrowser({ rejectProgram: true, mobile: true, w: 390, h: 844 }, async ({ page, click, wait }) => {
      assert.equal(await page.evaluate(() => window.driverRejected), true);
      await page.locator('body.lite').waitFor();
      await click('free');
      await page.locator('#stick').waitFor();
      await page.locator('.pad-jump').tap();
      await wait(239);
      const n = await page.locator('#view').evaluate((c) => c.toDataURL('image/jpeg', 0.48).length);
      assert.ok(n > 8100);
      await click('pause');
      await click('home');
    });
  }
);

test('The smaller offline file runs all locations by touch', { timeout: 35000 }, async () => {
  await runBrowser({ lite: true, mobile: true, w: 393, h: 808 }, async ({ page, wait, shot }) => {
    const tap = (cmd) =>
      page
        .locator('[data-cmd="' + cmd + '"]:visible')
        .first()
        .tap();
    await page.locator('body.lite').waitFor();
    for (const i of [0, 1, 2, 3]) {
      await tap('skin-' + i);
      await tap('maps');
      await tap('map-' + i);
      await page.locator('.loadingMap').waitFor({ state: 'detached' });
      await tap('free');
      await page.locator('#stick').waitFor();
      await page.locator('.pad-jump').tap();
      await wait(235);
      const n = await page.locator('#view').evaluate((c) => c.toDataURL('image/jpeg', 0.48).length);
      assert.ok(n > 8100);
      if (i === 1) {
        await shot('lite-portrait');
        await page.setViewportSize({ width: 808, height: 393 });
      }
      if (i === 3) await shot('lite-landscape');
      await tap('pause');
      await tap('home');
    }
  });
});

test(
  'Photo mode freezes a race, handles touch zoom and exports the current WebGL frame',
  { timeout: 37000 },
  async () => {
    await runBrowser({ mobile: true, w: 375, h: 812 }, async ({ page, shot, wait }) => {
      const tap = (code) =>
        page
          .locator('[data-cmd="' + code + '"]:visible')
          .first()
          .tap();
      const lens = (name) => page.locator('[data-action="' + name + '"]');
      await tap('race');
      await page.waitForFunction(() => document.querySelector('#timer').innerText !== '00:00.00');
      await wait(908);
      await tap('pause');
      const time = await page.locator('#timer').innerText();
      await tap('photo');
      await lens('1').tap();
      await wait(193);
      await shot('photo-portrait');
      assert.equal(await page.locator('#focal').inputValue(), '62');
      if (hasCDP) {
        const touch = await page.context().newCDPSession(page);
        const pinch = (type, a, b) =>
          touch.send('Input.dispatchTouchEvent', {
            type,
            touchPoints: a
              ? [
                  { x: a, y: 304, id: 1 },
                  { x: b, y: 304, id: 2 },
                ]
              : [],
          });
        await pinch('touchStart', 131, 241);
        await pinch('touchMove', 79, 325);
        await pinch('touchEnd');
        await touch.detach();
        assert.equal(await page.locator('#focal').inputValue(), '92');
      }
      await page.setViewportSize({ width: 568, height: 320 });
      await wait(158);
      await lens('0').tap();
      await lens('aperture').tap();
      assert.equal(await lens('aperture').getAttribute('aria-pressed'), 'false');
      await shot('photo-landscape');
      await lens('capture').tap();
      const proof = page.locator('.photoProof img');
      await proof.waitFor();
      const [w, h, bytes, spread] = await proof.evaluate(async (img) => {
        await img.decode();
        const blob = await (await fetch(img.src)).blob();
        const c = document.createElement('canvas');
        c.width = c.height = 40;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, 40, 40);
        const rgb = ctx.getImageData(0, 0, 40, 40).data.filter((_, i) => i % 4 === 1);
        const view = document.querySelector('#view');
        return [
          img.naturalWidth / view.width,
          img.naturalHeight / view.height,
          blob.size,
          Math.max(...rgb) - Math.min(...rgb),
        ];
      });
      assert.deepEqual([w, h], [1, 1]);
      assert.ok(bytes > 7200 && spread > 64, 'The exported file must contain a visible image');
      if (hasCDP) {
        const download = page.waitForEvent('download');
        await page.locator('.photoProof a').tap();
        const jpeg = await download;
        assert.match(jpeg.suggestedFilename(), /^午夜猫车-.+\.jpg$/);
        assert.equal(await jpeg.failure(), null);
      }
      await lens('again').tap();
      await lens('done').tap();
      await page.locator('.sheet-pause').waitFor();
      await shot('photo-return');
      assert.equal(await page.locator('#timer').innerText(), time);
      await tap('resume');
      await wait(272);
      assert.notEqual(await page.locator('#timer').innerText(), time);
      await page.keyboard.press('g');
      await page.locator('#studio').waitFor();
      await page.keyboard.press('Escape');
      await page.locator('.sheet-pause').waitFor();
    });
  }
);

test(
  'A constrained touch device can play and resume with storage and audio unavailable',
  { timeout: 32500 },
  async () => {
    await runBrowser({ w: 412, h: 915, dpr: 3, mobile: true }, async ({ page, click, wait }) => {
      await page.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', {
          configurable: true,
          get() {
            throw new DOMException('Disabled', 'SecurityError');
          },
        });
        for (const key of ['AudioContext', 'webkitAudioContext'])
          Object.defineProperty(window, key, { configurable: true, value: undefined });
        Object.defineProperty(navigator, 'hardwareConcurrency', { configurable: true, value: 2 });
      });
      await page.reload();
      await page.locator('#load').waitFor({ state: 'detached' });
      const size = await page.locator('#view').evaluate((c) => c.width * c.height);
      assert.ok(size > 90000 && size < 562000, 'Pixel budget on limited devices');
      await click('skin-1');
      await click('maps');
      await click('map-2');
      await page.locator('.loadingMap').waitFor({ state: 'detached' });
      assert.equal(await page.locator('.currentPlace b').innerText(), '美式住宅');
      await click('free');
      await page.locator('.pad-meow').tap();
      await page.locator('.pad-jump').tap();
      await wait(172);
      await page.evaluate(() => window.dispatchEvent(new Event('blur')));
      await page.locator('.sheet-pause').waitFor();
      await page.setViewportSize({ width: 915, height: 412 });
      await click('resume');
      await wait(339);
      await page.locator('.pad-paw').tap();
      await click('pause');
      await click('home');
      assert.equal(await page.locator('#currentCat').innerText(), '年糕');
    });
  }
);

test(
  'Two new cats: touch call, high five, glancing hit and reply work offline',
  { timeout: 36000 },
  async () => {
    await runBrowser({ mobile: true, w: 390, h: 844 }, async ({ page, shot }) => {
      const tap = (cmd) =>
        page
          .locator('[data-cmd="' + cmd + '"]:visible')
          .first()
          .tap();
      const paw = () => page.locator('[data-press="paw"]').tap();
      await tap('skin-5');
      assert.equal(await page.textContent('#currentCat'), '花卷');
      await tap('free');
      await page.locator('[data-press="meow"]').tap();
      await page.locator('#hints').getByText(/击掌/).waitFor();
      await paw();
      await page.waitForFunction(() => document.getElementById('ns').textContent === '86');
      await page.getByText('成交！', { exact: true }).waitFor();
      await shot('phone-high-five');
      await tap('pause');
      await tap('home');
      await page.setViewportSize({ width: 844, height: 390 });
      await tap('skin-4');
      assert.equal(await page.textContent('#currentCat'), '墨宝');
      await tap('free');
      await paw();
      await page.waitForFunction(() => document.getElementById('ns').textContent === '55');
      await page.getByText('还你的！', { exact: true }).waitFor();
      await shot('phone-counter');
      await tap('pause');
      await tap('home');
      await tap('net');
      await tap('net-help');
      assert.ok((await page.locator('a[download]').getAttribute('href')).endsWith('/lan.zip'));
      await tap('net-back');
      await tap('net-join');
      await page.fill('#netIn', 'wrong answer');
      await tap('net-accept');
      await page
        .locator('#netError')
        .getByText(/粘贴房主/)
        .waitFor();
      await tap('net-back');
      await tap('net-back');
      await tap('race');
      await page.locator('#count').waitFor();
    });
  }
);

test(
  'Character links preview either new coat without replacing the saved cat',
  { timeout: 25000 },
  async () => {
    await runBrowser({ w: 1040, h: 620, lite: true }, async ({ page, click }) => {
      const base = page.url();
      await click('skin-2');
      for (const name of ['墨宝', '花卷', null, '不存在']) {
        await page.goto(name ? base + '?cat=' + encodeURIComponent(name) : base);
        await page.waitForSelector('#currentCat');
        assert.equal(await page.innerText('#currentCat'), !name || name === '不存在' ? '芝麻' : name);
      }
      await click('skin-5');
      await page.reload();
      await page.waitForSelector('#currentCat');
      assert.equal(await page.innerText('#currentCat'), '花卷');
    });
  }
);
