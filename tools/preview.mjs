import { open } from './browser.mjs';
const [name = 'screen', params = '', size = '1366x768', delay = 500, mode] = process.argv.slice(2);
const [w, h] = size.split('x').map(Number);
const { page, wait, shot, close, errors } = await open({
  w,
  h,
  params,
  mobile: mode === 'mobile',
  offline: mode === 'offline',
});
try {
  await wait(+delay);
  await shot(name);
  console.log(await page.evaluate(() => window.dev?.stats?.() || document.title));
  if (errors.length) process.exitCode = 1;
} finally {
  await close();
}
