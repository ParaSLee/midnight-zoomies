// Compare fresh visits on the same browser, origin and throttled link.
// Use the actual first painted fight HUD, not just a completed HTML request.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { closeBrowser, launchChrome } from './browser.mjs';

const dir = resolve(process.argv[2] || '.shots/site');
const mbps = Number(process.env.MBPS || 4);
const count = Number(process.env.RUNS || 3);
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.mp3': 'audio/mpeg',
  '.bin': 'application/octet-stream',
};
const cache = new Map();
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  const file = resolve(dir, '.' + (path.endsWith('/') ? path + 'index.html' : path));
  if (!file.startsWith(dir + sep)) return res.writeHead(403).end();
  try {
    if (!cache.has(file)) {
      const raw = await readFile(file);
      const type = types[extname(file)] || 'application/octet-stream';
      const zipped = type.startsWith('text/');
      cache.set(file, { type, zipped, data: zipped ? gzipSync(raw, { level: 6 }) : raw });
    }
    const { type, zipped, data } = cache.get(file);
    res
      .writeHead(200, {
        'Content-Type': type,
        'Content-Length': data.length,
        ...(zipped ? { 'Content-Encoding': 'gzip' } : {}),
        'Cache-Control': 'public, max-age=600',
      })
      .end(data);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const browser = await launchChrome();
const base = process.env.SITE || 'http://127.0.0.1:' + server.address().port + '/';
const url = process.env.LITE ? new URL('lite.html', base).href : base;
try {
  for (let i = 0; i < count; i++) {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    page.on('pageerror', (e) => console.error(e.message));
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    if (mbps > 0)
      await cdp.send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 60,
        downloadThroughput: 125000 * mbps,
        uploadThroughput: 125000 * mbps,
      });
    await page.addInitScript(() => {
      window.addEventListener('game-ready', () => (window.readyAt = performance.now()), { once: true });
    });
    for (const warm of process.env.WARM ? [false, true] : [false]) {
      if (warm) await page.goto('about:blank');
      await page.goto(url, { waitUntil: 'commit', timeout: 90000 });
      await page.waitForFunction(
        () =>
          document.querySelector('[data-cmd="battle"]')?.getBoundingClientRect().width > 0 &&
          (!document.getElementById('load') || document.querySelector('[data-fast-start]')),
        null,
        { timeout: 95000 }
      );
      const menu = await page.evaluate(() => performance.now());
      await page.locator('[data-cmd="battle"]:visible').first().click({ timeout: 95000 });
      await page.waitForFunction(
        () => document.querySelector('#hud.battle:not([hidden]) #clockLeft') && window.readyAt,
        null,
        { timeout: 95000 }
      );
      const result = await page.evaluate(async () => {
        await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
        const data = [
          ...performance.getEntriesByType('navigation'),
          ...performance.getEntriesByType('resource'),
        ];
        const kb = data.reduce((sum, r) => sum + r.transferSize, 0) / 1000;
        return {
          fcp: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime || 0),
          game: Math.round(window.readyAt),
          fight: Math.round(performance.now()),
          kb: Math.round(kb),
          lite: document.body.classList.contains('lite'),
        };
      });
      console.log(JSON.stringify({ mbps, i, warm, menu: Math.round(menu), ...result }));
    }
    await page.context().close();
  }
} finally {
  server.close();
  await closeBrowser(browser);
}
