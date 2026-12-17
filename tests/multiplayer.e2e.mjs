import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { chromium, webkit } from 'playwright-core';
import decode from 'jsqr';
import { createLan } from '../tools/lan.mjs';
import { closeBrowser, launchFirefox } from '../tools/browser.mjs';

const engine = process.env.BROWSER_ENGINE || 'chrome';
const chrome = () =>
  chromium.launch({
    channel: process.env.BROWSER_CHANNEL || 'chrome',
    args: ['--disable-backgrounding-occluded-windows'],
  });
const launch = (name = engine) =>
  name === 'webkit' ? webkit.launch() : name === 'firefox' ? launchFirefox() : chrome();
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
  page.setDefaultTimeout(12500);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' || m.text().includes('Invalid room message'))
      errors.push(m.text().slice(0, 570));
  });
  return page;
};
async function readQr(page) {
  const text = await page.inputValue('#netOut');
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
  assert.ok(qr === text, 'Rendered QR must decode to exactly the same text');
  return text;
}
test(
  'LAN release: four independent clients, brawl, touch, reload, exploration, race and rematch',
  { timeout: 134000 },
  async (t) => {
    await mkdir('.shots', { recursive: true });
    const lan = await createLan({ port: 0, host: '127.0.0.1' });
    t.after(lan.stop);
    const browser = await launch();
    const errors = [],
      pages = [];
    t.after(() => closeBrowser(browser));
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
      await click(a, 'net-share');
      await click(a, 'net-lite');
      const invite = await readQr(a);
      assert.match(invite, /#room=\d{6}$/);
      assert.equal(invite.split('#')[0], url + 'lite.html');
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
      await b.locator('[data-press="chatter"]').tap();
      await Promise.all(
        pages.map((p) =>
          p.waitForFunction(() =>
            [...document.querySelectorAll('.catLine')].some((b) => b.textContent.includes('内个'))
          )
        )
      );
      await shot(a, 'brawl');
      await shot(b, 'brawl-phone');
      await click(a, 'pause');
      await click(a, 'net-room');
      await Promise.all(pages.map((p) => lobby(p, 4)));
      await click(a, 'net-mode-free');
      await click(a, 'net-start');
      await Promise.all(pages.map(ready));
      await a.keyboard.press('e');
      await Promise.all(
        pages.map((p) => p.waitForFunction(() => Number(document.querySelector('#ns')?.textContent) >= 55))
      );
      await b.locator('[data-press="meow"]').tap();
      await a.waitForFunction(() => document.querySelectorAll('.catLine').length > 0);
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
      console.error('Room test errors', errors);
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
    const aBrowser = await chrome();
    t.after(() => closeBrowser(aBrowser));
    const bBrowser = await launch(peerEngine);
    t.after(() => closeBrowser(bBrowser));
    const errors = [];
    const a = await browserPage(aBrowser, errors),
      b = await browserPage(bBrowser, errors, true);
    const url = 'http://127.0.0.1:4139/lite.html';
    const release = await readFile('lite.html');
    for (const p of [a, b])
      await p.route(url, (r) =>
        r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: release })
      );
    await watch(a, url);
    await click(a, 'skin-4');
    await click(a, 'net');
    await click(a, 'net-create');
    await click(a, 'net-invite');
    const invite = await readQr(a);
    assert.ok(invite.startsWith(url + '#MZ3Q1.'));
    await watch(b, invite);
    assert.equal(await b.inputValue('#netIn'), invite.split('#')[1]);
    assert.equal(b.url(), url);
    await click(b, 'net-accept');
    const answer = await readQr(b);
    assert.ok(answer.startsWith('MZ3A1.'));
    await a.fill('#netIn', answer);
    await click(a, 'net-reply');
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
    await a.keyboard.press('e');
    await b.waitForFunction(() => Number(document.getElementById('ns').textContent) > 0);
    await b.locator('[data-press="meow"]').tap();
    await a.waitForFunction(() => document.querySelectorAll('.catLine').length > 0);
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
  'Direct room: reuse a lobby, issue three distinct invitations and connect 3D with top view',
  { timeout: 95000 },
  async (t) => {
    const root = 'http://127.0.0.1:4140/';
    const source = await readFile('index.html'),
      lite = await readFile('lite.html');
    const browser = await chrome(),
      clients = await chrome(),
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
    await click(host, 'net-invite');
    await host.locator('#netQr').waitFor();
    await click(host, 'net-back');
    await lobby(host, 1);
    for (let n = 1; n <= 3; n++) {
      const guest = await openPeer();
      pages.push(guest);
      await click(host, 'net-invite');
      await host.locator('#netOut').waitFor();
      if (n === 1) await click(host, 'net-lite');
      // A friend may change coats while an invitation is being scanned.
      if (n === 2) await click(pages[1], 'net-cat-5');
      const invite = await readQr(host);
      assert.ok(invite.startsWith(root + 'lite.html#MZ3Q' + n + '.'));
      await watch(guest, invite);
      await click(guest, 'net-accept');
      const answer = await readQr(guest);
      await host.fill('#netIn', answer);
      await click(host, 'net-reply');
      await Promise.all(pages.map((p) => lobby(p, n + 1)));
      if (n === 1) await click(host, 'net-mode-duel');
      if (n === 2) assert.equal(await host.getAttribute(label('net-mode-battle'), 'aria-pressed'), 'true');
    }
    await host.waitForSelector('[data-cmd="net-cat-5"]:disabled');
    assert.equal(await host.locator(label('net-invite')).count(), 0);
    await click(host, 'net-start');
    await Promise.all(pages.map(ready));
    await pages[3].locator('[data-press="meow"]').tap();
    await host.locator('.catLine').first().waitFor();
    await host.waitForFunction(() => document.querySelectorAll('.foe').length === 3);
    await click(host, 'pause');
    await click(host, 'net-room');
    await Promise.all(pages.map((p) => lobby(p, 4)));
    await click(pages[2], 'net-leave');
    await lobby(host, 3);
    assert.ok(await host.locator(label('net-invite')).isVisible());
    await click(host, 'net-leave');
    for (const guest of [pages[1], pages[3]]) await guest.locator('.net-entry').waitFor();
    assert.deepEqual(errors, []);
  }
);
