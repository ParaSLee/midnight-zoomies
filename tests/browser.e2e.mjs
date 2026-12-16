import test from 'node:test';
import assert from 'node:assert/strict';
import { open } from '../tools/browser.mjs';

const isWebKit = process.env.BROWSER_ENGINE === 'webkit';
const runBrowser = async (options, fn) => {
  const ctx = await open({ ...options, offline: true });
  const { page, errors, requests, shot, close } = ctx;
  try {
    page.setDefaultTimeout(7500);
    await page.locator('#load').waitFor({ state: 'detached' });
    assert.equal(await page.evaluate(() => typeof window.dev), 'undefined');
    assert.equal(await page.evaluate(() => !!document.querySelector('#view').getContext('webgl2')), true);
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
      await click('angle');
      await wait(450);
      await key('Space');
      assert.equal(await read('#replayToggle'), '继续');
      await shot('desktop-replay');
      await click('hide');
      assert.equal(await page.locator('#replayBar').isVisible(), false);
      await page.mouse.click(700, 320);
      assert.equal(await page.locator('#replayBar').isVisible(), true);
      await key('v');
      assert.equal(await read('#replayAngle'), '正面');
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
      if (!isWebKit) {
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
