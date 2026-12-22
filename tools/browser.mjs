import { chromium, firefox, webkit } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';

// Unload each isolated game (including audio and RTC) before asking the
// browser to exit. Closing a whole process with live peers can stall on macOS.
export async function closeBrowser(browser) {
  try {
    const contexts = browser.contexts();
    await Promise.all(contexts.flatMap((context) => context.pages()).map((page) => page.close()));
    await Promise.all(
      contexts.filter((context) => browser.contexts().includes(context)).map((context) => context.close())
    );
  } finally {
    await browser.close();
  }
}

export function launchChrome(args = []) {
  return chromium.launch({
    executablePath: process.env.CHROME_TEST_BIN,
    channel: process.env.BROWSER_CHANNEL || 'chrome',
    headless: true,
    args: ['--disable-backgrounding-occluded-windows', ...args],
  });
}

export async function launchFirefox() {
  if (process.platform !== 'darwin') return firefox.launch({ headless: true });
  // Keep the test build's application data separate from the desktop
  // browser profile. Only the spawned process sees this temporary home.
  const home = mkdtempSync(resolve(tmpdir(), 'zoomies-firefox-'));
  // Precreate these before macOS's folder service applies a deny-delete
  // ACL to a newly discovered home. Leave the user's actual folders alone.
  const cleanup = () => {
    try {
      rmSync(home, { recursive: true, force: true, maxRetries: 2 });
    } catch (e) {
      console.warn('Could not remove temporary Firefox home', home, e.code);
    }
  };
  try {
    for (const folder of ['Documents', 'Downloads', 'Library/Application Support', 'Library/Caches'])
      mkdirSync(resolve(home, folder), { recursive: true, mode: 0o700 });
    const b = await firefox.launch({ headless: true, env: { ...process.env, CFFIXED_USER_HOME: home } });
    b.once('disconnected', cleanup);
    return b;
  } catch (e) {
    cleanup();
    throw e;
  }
}

export async function open({
  w = 1366,
  h = 768,
  params = '',
  mobile = false,
  offline = false,
  dpr = 1,
  lite = false,
  denyGL = false,
  rejectProgram = false,
} = {}) {
  if (!existsSync('.shots')) mkdirSync('.shots');
  const engine = process.env.BROWSER_ENGINE;
  const browser =
    engine === 'firefox'
      ? await launchFirefox()
      : engine === 'webkit'
        ? await webkit.launch({ headless: true })
        : await launchChrome(['--autoplay-policy=no-user-gesture-required']);
  const page = await browser.newPage({
    viewport: { width: w, height: h },
    deviceScaleFactor: dpr,
    hasTouch: mobile,
    isMobile: mobile && engine !== 'firefox',
  });
  const errors = [],
    requests = [];
  if (denyGL)
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
        return kind.startsWith('webgl') ? null : original.call(this, kind, ...args);
      };
    });
  if (rejectProgram)
    await page.addInitScript(() => {
      const proto = WebGL2RenderingContext.prototype;
      const get = proto.getProgramParameter;
      proto.getProgramParameter = function (program, param) {
        if (!window.driverRejected && param === this.LINK_STATUS) {
          window.driverRejected = true;
          return false;
        }
        return get.call(this, program, param);
      };
    });
  if (offline) {
    // WebKit also disables file:// with setOffline. Block HTTP explicitly there.
    if (engine === 'webkit') await page.route(/^https?:/, (req) => req.abort('internetdisconnected'));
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
    if (
      m.type() === 'error' ||
      /GL_INVALID_|Framebuffer is incomplete|too many errors|WebGL.*INVALID_(?:OPERATION|FRAMEBUFFER)/i.test(
        m.text()
      )
    ) {
      if (errors.length < 8) errors.push(m.text().slice(0, 1000));
    }
    if (m.type() !== 'debug') console.log(m.type(), m.text().slice(0, 4400));
  });
  const url =
    (offline
      ? pathToFileURL(resolve(lite ? 'lite.html' : 'index.html')).href
      : 'http://127.0.0.1:' + (process.env.PORT || 4173) + (lite ? '/lite.html' : '/')) +
    (params ? '?' + params : '');
  try {
    await page.goto(url);
  } catch (err) {
    await closeBrowser(browser);
    throw err;
  }
  const shot = (name, opts = {}) =>
    page.screenshot({ path: '.shots/' + name + '.jpg', quality: 95, timeout: 12000, ...opts });
  const wait = (ms) => page.waitForTimeout(ms);
  const close = () => closeBrowser(browser);
  return { browser, page, errors, requests, shot, wait, close };
}
