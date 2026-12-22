import { listen, resetSound, heard } from './hearing.mjs';
import test from 'node:test';
import { rateFor } from '../src/voices.js';
import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { webkit } from 'playwright-core';
import decode from 'jsqr';
import { createLan } from '../tools/lan.mjs';
import { launchChrome, closeBrowser, launchFirefox } from '../tools/browser.mjs';

const engine = process.env.BROWSER_ENGINE || 'chrome';
const launch = (name = engine) =>
  name === 'webkit' ? webkit.launch() : name === 'firefox' ? launchFirefox() : launchChrome();
const peerEngine = process.env.RTC_ENGINE || 'chrome';
const label = (cmd) => '[data-cmd="' + cmd + '"]:visible';
const click = (page, cmd) => page.locator(label(cmd)).first().click();
const shot = (page, name) =>
  page.screenshot({ path: '.shots/room-' + engine + '-' + name + '.jpg', quality: 90 });
const watch = async (page, url) => {
  await page.goto(url);
  await page.locator('#load').waitFor({ state: 'detached' });
  assert.equal(await page.evaluate(() => typeof window.dev), 'undefined');
};
const ready = async (page) => {
  await page.locator('#hud').waitFor();
  await page.locator('#modal').waitFor({ state: 'hidden' });
};
const lobby = async (page, n) =>
  page.waitForFunction((total) => document.querySelectorAll('.netSeat:not(.vacant)').length === total, n);
const browserPage = async (browser, errors, mobile = false, landscape = false) => {
  const page = await browser.newPage({
    isMobile: mobile && browser.browserType().name() !== 'firefox',
    hasTouch: mobile,
    viewport: mobile
      ? landscape
        ? { width: 812, height: 375 }
        : { width: 390, height: 844 }
      : { width: 1280, height: 720 },
  });
  await listen(page);
  page.setDefaultTimeout(21000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' || m.text().includes('Invalid room message'))
      errors.push(m.text().slice(0, 570));
  });
  return page;
};
async function readQr(page) {
  const text = (await page.locator('#netOut').count()) ? await page.inputValue('#netOut') : null;
  await page.waitForFunction(() => document.getElementById('netQr')?.width > 320);
  const pixels = await page.evaluate(() => {
    const c = document.getElementById('netQr'),
      side = c.width;
    const data = c.getContext('2d').getImageData(0, 0, side, side).data;
    const bits = [];
    for (let i = 0; i < data.length; i += 4) bits.push(data[i] === 255 ? '0' : '1');
    return { pixels: bits.join(''), side };
  });
  const raw = new Uint8ClampedArray(pixels.pixels.length * 4).fill(255);
  for (let i = 0; i < pixels.pixels.length; i++) if (pixels.pixels[i] === '1') raw.fill(0, i * 4, i * 4 + 3);
  const qr = decode(raw, pixels.side, pixels.side).data;
  if (text) assert.equal(qr, text, 'Invitation and link must agree');
  else
    assert.equal(
      qr.split('#room=')[1],
      await page.innerText('.netRoomID b'),
      'A lobby QR can be used immediately'
    );
  return qr;
}
test(
  'LAN release: four independent clients, brawl, touch, reload, exploration, race and rematch',
  { timeout: 134000 },
  async (t) => {
    await mkdir('.shots', { recursive: true });
    const lan = await createLan({ port: 0, host: '127.0.0.1', root: process.env.LAN_ROOT || '.shots/site' });
    const browser = await launch();
    const errors = [],
      pages = [];
    t.after(async () => {
      await Promise.allSettled(pages.map((p) => p.close()));
      await Promise.all([lan.stop(), closeBrowser(browser)]);
    });
    try {
      for (let i = 0; i < 4; i++) {
        const other = engine === 'mixed' && (i === 1 || i === 2);
        const device = other ? await launch(i === 1 ? 'webkit' : 'firefox') : browser;
        if (other) t.after(() => closeBrowser(device));
        pages.push(await browserPage(device, errors, i === 1 || i === 3, i === 3));
      }
      const [a, b, c, d] = pages;
      const url = `http://127.0.0.1:${lan.port}/`;
      await watch(a, url);
      await click(a, 'skin-4');
      await click(a, 'net');
      await click(a, 'net-create');
      await lobby(a, 1);
      assert.ok(await a.isDisabled(label('net-start')));
      const original = await readQr(a);
      assert.equal(original.slice(0, -6), url + '#room=');
      await click(a, 'net-share');
      await click(a, 'net-lite');
      const invite = await readQr(a);
      assert.match(invite, /#room=\d{6}$/);
      assert.equal(invite.split('#')[0], url + 'lite.html');
      assert.equal(original.slice(-6), invite.slice(-6));
      await click(a, 'net-back');
      await Promise.all([watch(b, invite), watch(c, url + 'lite.html'), watch(d, invite)]);
      await click(c, 'net');
      await click(c, 'net-join');
      await c.fill('#netIn', invite.slice(-6));
      await c.keyboard.press('Enter');
      await Promise.all(pages.map((p) => lobby(p, 4)));
      await b.locator(label('net-cat-5')).tap();
      await a.waitForSelector('[data-cmd="net-cat-5"]:disabled');
      await b.waitForSelector('[data-cmd="net-cat-5"][aria-pressed="true"]');
      const assigned = await Promise.all(pages.map((p) => p.locator('.netBreed b').innerText()));
      assert.equal(new Set(assigned).size, 4);
      assert.equal(assigned[0], '墨宝');
      assert.equal(assigned[1], '花卷');
      // Link-only guests have not tapped yet. The browser requires one
      // gesture to enable Web Audio, so let everyone confirm their coat.
      for (const p of pages) await p.locator('.netChoose [aria-pressed="true"]').click();
      await click(a, 'net-map');
      await d.getByText('日式住宅', { exact: true }).last().waitFor();
      await a.waitForTimeout(320);
      await shot(a, 'roster');
      await shot(b, 'phone');
      await shot(d, 'landscape');
      assert.equal(await a.getAttribute(label('net-mode-battle'), 'aria-pressed'), 'true');
      assert.equal(await a.locator(label('net-mode-duel')).count(), 0);
      await click(a, 'net-start');
      await Promise.all(pages.map(ready));
      for (const p of pages) assert.equal(await p.locator('.foe').count(), 3);
      await a.keyboard.press('e');
      await Promise.all(
        pages.map((p) =>
          p.waitForFunction(
            () =>
              document.querySelector('#hp1').style.transform !== 'scaleX(1)' &&
              document.querySelector('#hp1').style.transform !== ''
          )
        )
      );
      const seat = await Promise.all(pages.map((p) => p.locator('#valhp').textContent()));
      assert.equal(seat.filter((val) => Number(val) < 100).length, 1);
      await Promise.all(pages.map(resetSound));
      // The host is the only guaranteed unhurt cat on this tick.
      await a.keyboard.press('f');
      // A victim's (asynchronously downloaded) hiss can still arrive
      // after clearing the probes. Identify this specific caller by pitch.
      const calls = await Promise.all(
        pages.map(async (p) => {
          const rate = rateFor(4, { group: 'roll' });
          await p.waitForFunction(
            (rate) => window.heard.some((e) => Math.abs(e.rate - rate) < 0.00001),
            rate
          );
          return p.evaluate((rate) => window.heard.find((e) => Math.abs(e.rate - rate) < 0.00001), rate);
        })
      );
      assert.equal(new Set(calls.map((c) => c.offset + ':' + c.len)).size, 1);
      for (const p of pages) assert.equal(await p.locator('.catLine').count(), 0);
      await shot(a, 'brawl');
      await shot(b, 'brawl-phone');
      await click(a, 'pause');
      await click(a, 'net-room');
      await Promise.all(pages.map((p) => lobby(p, 4)));
      await click(a, 'net-mode-free');
      await click(a, 'net-start');
      await Promise.all(pages.map(ready));
      // A struck cat hisses automatically and cannot interrupt that recording.
      await resetSound(a);
      await b.locator('[data-press="meow"]').tap();
      await heard(a);
      await a.keyboard.press('e');
      await Promise.all(
        pages.map((p) => p.waitForFunction(() => Number(document.querySelector('#ns')?.textContent) >= 55))
      );
      await a.waitForTimeout(470);
      await shot(a, 'cats');
      await shot(b, 'meow');
      await b.locator('[data-press="jump"]').tap();
      await b.locator('[data-press="paw"]').tap();
      await click(c, 'pause');
      await c.locator('.sheet-pause').waitFor();
      assert.equal(await a.isVisible('#onlineStatus'), false);
      await click(c, 'resume');
      await click(a, 'pause');
      await Promise.all([b, c, d].map((p) => p.getByText('房主暂停了游戏').waitFor()));
      await click(a, 'resume');
      await b.reload();
      await ready(b);
      assert.ok(Number(await b.innerText('#ns')) >= 55);
      await click(a, 'pause');
      await click(a, 'net-room');
      await Promise.all(pages.map((p) => lobby(p, 4)));
      assert.equal(await b.locator('.netBreed b').innerText(), '花卷');
      await click(a, 'net-mode-race');
      await click(a, 'net-start');
      await Promise.all(pages.map(ready));
      await a.keyboard.down('Shift');
      await b.locator('#count').waitFor();
      await c.waitForFunction(() => document.querySelector('#timer').innerText !== '00:00.00');
      await c.keyboard.press('f');
      await d.locator('[data-press="jump"]').tap();
      await Promise.all(pages.map((p) => p.locator('.sheet-scoreboard').waitFor({ timeout: 78000 })));
      await a.keyboard.up('Shift');
      for (const p of pages) {
        const rows = await p.locator('.netRank').allInnerTexts();
        assert.equal(rows.length, 4);
        assert.equal(rows.filter((s) => s.includes('已完赛')).length, 4);
        assert.ok(rows.every((text) => !text.includes('装睡')));
        const mine = await p.locator('.netRank.mine').innerText();
        assert.ok(mine.includes(assigned[pages.indexOf(p)]));
      }
      await a.waitForTimeout(330);
      await shot(a, 'result');
      await shot(d, 'result-wide');
      await shot(b, 'result-tall');
      await click(a, 'net-again');
      await Promise.all(pages.map(ready));
      await d.locator('#count').waitFor();
      await click(a, 'pause');
      await click(a, 'net-room');
      await Promise.all(pages.map((p) => lobby(p, 4)));
      await d.reload();
      await lobby(d, 4);
      await a.reload();
      await Promise.all(pages.map((p) => lobby(p, 4)));
      await click(b, 'net-leave');
      await lobby(a, 3);
      await click(a, 'net-leave');
      await c.getByText('房主已关闭房间', { exact: true }).waitFor();
      assert.equal(lan.rooms.size, 0);
      assert.deepEqual(errors, []);
    } catch (e) {
      console.error(
        'Room test errors',
        e.message,
        errors,
        await Promise.all(pages.map((p) => p.evaluate(() => window.heard.length).catch(() => -1)))
      );
      for (const [i, p] of pages.entries()) await shot(p, 'failure-' + i).catch(() => {});
      throw e;
    }
  }
);

// RTC_ENGINE can opt into testing a second browser family. Unassisted ICE
// discovery of local addresses depends on the browser's mDNS implementation.
test(
  'Standalone site: QR, WebRTC and two independent browsers (Chrome and ' + peerEngine + ')',
  { timeout: 158000 },
  async (t) => {
    const aBrowser = await launchChrome();

    const bBrowser = await launch(peerEngine);
    t.after(async () => {
      await Promise.all([a.close(), b.close()]);
      await Promise.all([closeBrowser(aBrowser), closeBrowser(bBrowser)]);
    });
    const errors = [];
    const a = await browserPage(aBrowser, errors),
      b = await browserPage(bBrowser, errors, true);
    const url = new URL('lite.html', process.env.ROOM_SITE || 'https://release.local/midnight-zoomies/').href;
    if (!process.env.ROOM_SITE) {
      const release = await readFile('lite.html');
      for (const p of [a, b])
        await p.route(url, (r) =>
          r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: release })
        );
    }
    await watch(a, url);
    await click(a, 'skin-4');
    await click(a, 'net');
    await click(a, 'net-create');
    await lobby(a, 1);
    const invite = await readQr(a);
    assert.equal(invite.slice(0, -6), url + '#room=');
    await watch(b, invite);
    await Promise.all([lobby(a, 2), lobby(b, 2)]);
    await click(b, 'net-cat-5');
    await a.waitForSelector('[data-cmd="net-cat-5"]:disabled');
    await click(a, 'net-mode-duel');
    await b.getByText('单挑', { exact: true }).last().waitFor();
    await click(a, 'net-start');
    await Promise.all([a, b].map(ready));
    assert.equal(await b.locator('.foe').count(), 1);
    await b.locator('[data-press="paw"]').tap();
    await a.waitForFunction(() => Number(document.querySelector('#valhp').textContent) < 100);
    // Let the guest's single hit decide the tiebreak at 75 seconds.
    // Both browsers render their own local row from the same final snapshot.
    const results = await Promise.all(
      [a, b].map(async (p) => {
        await p.locator('.fightRank').waitFor({ timeout: 102000 });
        assert.equal(await p.locator('.fightRank .localCat').count(), 1);
        return p.locator('.fightRank>div').allInnerTexts();
      })
    );
    const strip = (rows) => rows.map((row) => row.replace(/[你\s]/g, ''));
    assert.deepEqual(strip(results[0]), strip(results[1]));
    assert.match(results[1][1], /花卷\s*你/);
    assert.match(results[0][2], /墨宝\s*你/);
    await b.waitForTimeout(320);
    await shot(b, 'duel-win');
    await click(a, 'net-again');
    await Promise.all([a, b].map(ready));
    for (const p of [a, b])
      await p.waitForFunction(() => document.getElementById('valhp')?.textContent === '100');
    await click(a, 'pause');
    await click(a, 'net-room');
    await lobby(a, 2);
    await click(a, 'net-mode-free');
    await click(a, 'net-start');
    await ready(a);
    await ready(b);
    // A struck cat hisses automatically and cannot interrupt that recording.
    await resetSound(a);
    await b.locator('[data-press="meow"]').tap();
    await heard(a);
    await a.keyboard.press('e');
    await b.waitForFunction(() => Number(document.getElementById('ns').textContent) > 0);
    await click(a, 'pause');
    await b.getByText('房主暂停了游戏').waitFor();
    await click(a, 'net-room');
    await lobby(b, 2);
    await click(b, 'net-leave');
    await lobby(a, 1);
    assert.deepEqual(errors, []);
  }
);

test(
  'Direct room: reuse a lobby, join three guests with one QR or room number and connect 3D with top view',
  { timeout: 95000 },
  async (t) => {
    const root = 'http://127.0.0.1:4140/';
    const source = await readFile('index.html'),
      lite = await readFile('lite.html');
    const browser = await launchChrome(),
      clients = await launchChrome(),
      errors = [];
    t.after(() => closeBrowser(browser));
    t.after(() => closeBrowser(clients));
    async function openPeer(first = false) {
      const page = await browserPage(first ? browser : clients, errors, !first);
      await page.route(root, (r) =>
        r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: source })
      );
      await page.route(root + 'lite.html', (r) =>
        r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: lite })
      );
      return page;
    }
    const host = await openPeer(true);
    const pages = [host];
    await watch(host, root);
    await click(host, 'skin-4');
    await click(host, 'net');
    await click(host, 'net-create');
    await lobby(host, 1);
    await host.waitForFunction(() => document.querySelector('#netQr')?.width > 320);
    await shot(host, 'open');
    await click(host, 'net-share');
    await click(host, 'net-lite');
    const invite = await readQr(host);
    assert.equal(invite.slice(0, -6), root + 'lite.html#room=');
    assert.match(invite.slice(-6), /^\d{6}$/);
    for (let n = 1; n <= 3; n++) {
      const guest = await openPeer();
      pages.push(guest);
      if (n === 2) {
        await click(pages[1], 'net-cat-5');
        await watch(guest, root + 'lite.html');
        await click(guest, 'net');
        await click(guest, 'net-join');
        await guest.fill('#netIn', invite.slice(-6));
        await guest.press('#netIn', 'Enter');
      } else await watch(guest, invite);
      await Promise.all(pages.map((p) => lobby(p, n + 1)));
      if (n === 1) await click(host, 'net-mode-duel');
      if (n === 2) assert.equal(await host.getAttribute(label('net-mode-battle'), 'aria-pressed'), 'true');
    }
    await host.waitForSelector('[data-cmd="net-cat-5"]:disabled');
    assert.equal(await host.locator(label('net-share')).count(), 0);
    const extra = await openPeer();
    await watch(extra, invite);
    await extra.getByText(/房间已满/).waitFor();
    await extra.close();
    await click(host, 'net-start');
    await Promise.all(pages.map(ready));
    await resetSound(host);
    await pages[3].locator('[data-press="meow"]').tap();
    await heard(host);
    await host.waitForFunction(() => document.querySelectorAll('.foe').length === 3);
    await click(host, 'pause');
    await click(host, 'net-room');
    await Promise.all(pages.map((p) => lobby(p, 4)));
    await click(pages[2], 'net-leave');
    await lobby(host, 3);
    assert.ok(await host.locator(label('net-share')).first().isVisible());
    await click(host, 'net-leave');
    for (const guest of [pages[1], pages[3]]) await guest.locator('.net-entry').waitFor();
    assert.deepEqual(errors, []);
  }
);
