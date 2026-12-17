// Render the selector artwork from the same 3D models and rooms that ship.
import { chromium } from 'playwright-core';
import { writeFile } from 'node:fs/promises';
import { bundle, root } from '../build.mjs';
import path from 'node:path';
import sharp from 'sharp';
import { coats } from '../../src/coats.js';

const html = await bundle(true);
const cameras = [
  [[-3.308, 1.393, -1.397], [0.968, 0.932, -6.042], 75],
  [[1.71, 1.384, -9.519], [-6.29, 1.041, -9.43], 72],
  [[9.41, 1.154, -8.392], [5.213, 0.845, -12.266], 73],
  [[-5.57, 1.316, 2.104], [0.481, 1.12, -4.718], 69],
];
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 544, height: 544 } });
  await page.route('http://preview.local/**', (route) =>
    route.fulfill({ status: 200, body: html, contentType: 'text/html' })
  );
  page.on('pageerror', console.error);
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text().slice(0, 500));
  });
  await page.goto('http://preview.local/?static=1');
  await page.waitForFunction(() => window.dev && !document.getElementById('load'));
  await page.evaluate(() => {
    window.dev.freeze();
    document.querySelector('#overlay').style.display = 'none';
  });
  async function save(name, w) {
    const png = await page.screenshot();
    if (name === 'portrait0') {
      const icon = await sharp(png).resize(180).png({ palette: true, colours: 256 }).toBuffer();
      await writeFile(path.join(root, 'src/assets/icon.png'), icon);
    }
    const card = await sharp(png).resize(w).webp({ quality: 88 }).toBuffer();
    await writeFile(path.join(root, 'src/assets', name + '.webp'), card);
    console.log('Rendered', name, card.length);
  }
  await page.setViewportSize({ width: 1560, height: 878 });
  await page.evaluate(async () => {
    for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
    window.dev.reset();
    window.dev.run(1.574);
  });
  await save('splash', 1200);
  for (let i = 0; i < coats.length; i++) {
    await page.evaluate((i) => {
      window.dev.settings.skin = i;
      window.dev.reset('menu');
      window.dev.run(1.574);
    }, i);
    const picture = await sharp(await page.screenshot())
      .resize(936)
      .webp({ quality: 78 })
      .toBuffer();
    await writeFile(path.join(root, 'src/assets', 'still' + i + '.webp'), picture);
  }
  await page.evaluate(() => {
    window.dev.settings.skin = 0;
    window.dev.reset();
  });
  await page.setViewportSize({ width: 544, height: 544 });
  await page.evaluate(async () => {
    for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
  });
  for (let i = 0; i < coats.length; i++) {
    await page.evaluate((id) => {
      const { view, g } = window.dev;
      const cat = view.cats[id];
      view.cats.forEach((c) => c.show(c === cat));
      cat.place(1.237, 0.015, -7.6, 2.478);
      cat.detail(7);
      cat.pose({ time: 0.534, run: 0.31, gallop: 0, speed: 0.87, phase: 0.016, look: 0.493, up: -0.063 });
      cat.root.updateMatrix();
      const target = cat.joints[4].clone().applyMatrix4(cat.root.matrix);
      target.y += 0.014;
      g.camera.clearViewOffset();
      g.camera.position.copy(target);
      g.camera.position.y += 0.007;
      g.camera.position.z += 0.52;
      g.camera.lookAt(target);
      g.camera.fov = id === 2 ? 29.7 : id === 3 ? 27.8 : 24.3;
      g.camera.updateProjectionMatrix();
      g.post.lens.value = 0.479;
      g.post.sharpness.value = 13;
      g.uniforms.mood.value = 0.794;
      g.render(0.265);
    }, i);
    await save('portrait' + i, 180);
  }
  await page.setViewportSize({ width: 1152, height: 636 });
  // Drain the resize refresh frames before setting the location camera.
  await page.evaluate(async () => {
    for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
  });
  for (let id = 0; id < cameras.length; id++) {
    await page.evaluate(
      async ({ id, cam: [pos, aim, fov] }) => {
        window.dev.reset();
        await window.dev.command('map-' + id);
        window.dev.reset('free');
        window.dev.run(0.068);
        const { view, g } = window.dev;
        view.cats.forEach((c) => c.show(false));
        view.things.treatGroup.visible = false;
        view.things.marks.visible = false;
        view.flair.root.visible = false;
        view.owner.root.visible = false;
        g.post.sharpness.value = 0;
        g.uniforms.mood.value = 0;
        g.camera.clearViewOffset();
        g.camera.position.set(...pos);
        g.camera.fov = fov;
        g.camera.lookAt(...aim);
        g.camera.updateProjectionMatrix();
        g.render(1.731);
      },
      { id, cam: cameras[id] }
    );
    await save('map' + id, 696);
  }
} finally {
  await browser.close();
}
