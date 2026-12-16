import { chromium, webkit } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { existsSync, mkdirSync } from 'node:fs';

export async function open({ w = 1366, h = 768, params = '', mobile = false, offline = false } = {}) {
  if (!existsSync('.shots')) mkdirSync('.shots');
  const browser =
    process.env.BROWSER_ENGINE === 'webkit'
      ? await webkit.launch({ headless: true })
      : await chromium.launch({
          channel: process.env.BROWSER_CHANNEL || 'chrome',
          headless: true,
          args: [
            '--enable-webgl',
            '--ignore-gpu-blocklist',
            '--autoplay-policy=no-user-gesture-required',
            '--disable-backgrounding-occluded-windows',
          ],
        });
  const page = await browser.newPage({
    viewport: { width: w, height: h },
    deviceScaleFactor: 1,
    hasTouch: mobile,
    isMobile: mobile,
  });
  const errors = [],
    requests = [];
  if (offline) {
    // WebKit also disables file:// with setOffline. Block HTTP explicitly there.
    if (process.env.BROWSER_ENGINE === 'webkit')
      await page.route(/^https?:/, (req) => req.abort('internetdisconnected'));
    else await page.context().setOffline(true);
  }
  page.on('request', (request) => {
    if (/^https?:/.test(request.url())) requests.push(request.url());
  });
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e);
  });
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
    if (m.type() !== 'debug') console.log(m.type(), m.text().slice(0, 4400));
  });
  const url =
    (offline
      ? pathToFileURL(resolve('index.html')).href
      : 'http://127.0.0.1:' + (process.env.PORT || 4173) + '/') + (params ? '?' + params : '');
  try {
    await page.goto(url);
  } catch (err) {
    await browser.close();
    throw err;
  }
  const shot = (name, opts = {}) =>
    page.screenshot({ path: '.shots/' + name + '.jpg', quality: 95, timeout: 12000, ...opts });
  const wait = (ms) => page.waitForTimeout(ms);
  const close = () => browser.close();
  return { browser, page, errors, requests, shot, wait, close };
}
