// Pre-render the same rooms and skeletons for browsers without WebGL 2.
// This tool is only needed when changing the 3D art, poses or floor plans.
import { chromium } from 'playwright-core';
import { writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import path from 'node:path';
import sharp from 'sharp';
import { bundle, root } from '../build.mjs';
import { coats } from '../../src/coats.js';
import { maps } from '../../src/level.js';
import { poseMove, prepareMoves, POUNCE, BOX, REACH, GRIP, PINNED } from '../../src/moves.js';
import {
  cats,
  bristles,
  skills,
  expressions,
  person,
  reaching,
  items,
  kinds,
  itemSpan,
} from '../../src/tiles.js';
const html = await bundle(true);
const save = async (name, data) => {
  await writeFile(path.join(root, 'src/assets', name + '.webp'), data);
  console.log(name, data.byteLength);
};
const png = (url) => Buffer.from(url.split(',')[1], 'base64');
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (err) => {
    errors.push(err);
    console.error(err.message);
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      errors.push(msg.text());
      console.error(msg.text().slice(0, 500));
    }
  });
  await page.route('http://render.local/**', (r) =>
    r.fulfill({ status: 200, body: html, contentType: 'text/html' })
  );
  await page.goto('http://render.local/?static=1');
  await page.waitForFunction(() => window.dev && !document.getElementById('load'));
  await page.evaluate(async () => {
    window.dev.freeze();
    document.querySelector('#overlay').style.display = 'none';
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
    const { g } = window.dev;
    const r = g.renderer,
      target = new g.target.constructor(16, 16);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const camera = new g.sun.constructor();
    camera.up.set(0, 0, -1);
    window.capture = ({ root, x, z, w, h, width, height, clip = 3, alpha = true, offset = 0 }) => {
      const sc = g.scene;
      const hide = [];
      for (let q of sc.children)
        if (q !== root && q.visible && (alpha || q !== g.contactShadows.mesh)) {
          q.visible = false;
          hide.push(q);
        }
      root.visible = true;
      target.setSize(width, height);
      const bg = sc.background;
      sc.background = null;
      r.setClearColor(0x000000, 0);
      g.uniforms.castStrength.value = 0;
      g.uniforms.mood.value = alpha ? 0.175 : 0;
      g.uniforms.focus.value.set(x, 0.52, z);
      camera.position.set(x, 5, z + offset);
      camera.lookAt(x, 0, z + offset);
      Object.assign(camera, {
        left: -w * 0.5,
        right: w * 0.5,
        top: h * 0.5,
        bottom: -h * 0.5,
        near: 5 - clip,
        far: 7,
      });
      camera.updateProjectionMatrix();
      r.setRenderTarget(target);
      r.render(sc, camera);
      const pixels = new Uint8Array(width * height * 4);
      r.readRenderTargetPixels(target, 0, 0, width, height, pixels);
      r.setRenderTarget(null);
      const image = new ImageData(width, height);
      for (let i = 0; i < height; i++) {
        const o = i * 4 * width;
        image.data.set(pixels.subarray(o, o + width * 4), (height - 1 - i) * 4 * width);
      }
      for (let j = 3; j < image.data.length; j += 4) image.data[j] = alpha && image.data[j] === 0 ? 0 : 255;
      canvas.width = width;
      canvas.height = height;
      ctx.putImageData(image, 0, 0);
      sc.background = bg;
      for (const q of hide) q.visible = true;
      return canvas.toDataURL();
    };
  });
  if (!process.env.SPRITES_ONLY)
    for (const [id, profile] of maps.entries()) {
      const { xmin, xmax, zmin, zmax } = profile.plan.bounds;
      const w = xmax - xmin,
        h = zmax - zmin;
      const ppm = Math.min(84, 2226 / Math.max(w, h));
      const width = Math.round(w * ppm),
        height = Math.round(h * ppm);
      const img = await page.evaluate(
        async ({ id, camera }) => {
          window.dev.reset();
          await window.dev.command('map-' + id);
          window.dev.reset('free');
          window.dev.run(0.02);
          const { view, g } = window.dev;
          g.visibility.all();
          view.home.startLine.visible = false;
          for (const m of view.home.vacuumModels) m.visible = false;
          view.home.root.traverse((q) => {
            if (q.isSprite) q.visible = false;
          });
          return window.capture({ ...camera, root: view.home.root });
        },
        {
          id,
          camera: {
            x: (xmin + xmax) / 2,
            z: (zmin + zmax) / 2,
            w,
            h,
            width,
            height,
            alpha: false,
            clip: 2.052,
          },
        }
      );
      await save(
        'plan' + id,
        await sharp(png(img))
          .resize(width, height)
          .removeAlpha()
          .modulate({ brightness: 1.098 })
          .webp({ quality: 74, effort: 5 })
          .toBuffer()
      );
    }
  if (!process.env.ROOMS_ONLY) {
    // Render each pose at twice the texel density and downsample the edges
    // in premultiplied alpha to keep whiskers and tails visible.
    const cells = [];
    await page.evaluate(async () => {
      window.dev.reset();
      await window.dev.command('map-0');
      window.dev.reset('free');
      window.dev.run(0.025);
    });
    const allProps = [];
    async function tile(spec, id, model, extra = {}, span = spec.span) {
      const { w, h, y, cols, offset } = spec;
      const data = await page.evaluate(
        ({ id, model, extra, opts }) => {
          const { game, view, g } = window.dev;
          const { x, z } = opts;
          let root;
          if (model === 'cat') {
            const c = view.cats[extra.skin ?? Math.floor(id / 28)];
            c.show(true);
            c.place(x, 0, z, 0, 0);
            c.detail(5);
            c.pose(extra);
            root = c.root;
          } else if (model === 'owner') {
            Object.assign(game.owner, {
              x,
              z,
              yaw: 0,
              checking: 0,
              gesture: 0,
              lastSeen: { x, y: 0, z: z + 0.638 },
              sit: 1,
              stand: 1,
              mode: 'chase',
              speed: 0,
              turning: 0,
              cycle: 0,
              motion: 0,
              crouch: 0,
              ...extra,
            });
            const body = game.person;
            const t = 4 + id;
            body.solve(game.owner, { h: 0.59 }, t);
            view.owner.pose(game.owner, body, { h: 0.59 }, t);
            view.owner.mesh.visible = true;
            view.owner.rig.update();
            root = view.owner.root;
            view.owner.shadow.visible = false;
            view.owner.steps.forEach((q) => (q.visible = false));
          } else {
            const name = extra.name;
            const i = game.props.findIndex((p) => p.kind === name);
            if (i === -1 && id < 14) return null;
            root =
              id === 14 ? view.home.vacuumModels[0] : id === 15 ? view.things.gold : view.things.props[i];
            if (!root) return null;
            g.scene.add(root);
            root.position.set(x, 0.29, z);
            root.rotation.set(id === 15 ? -Math.PI / 2 : 0, 0, 0);
            root.traverse((q) => {
              if (q.isSprite || q.material?.transparent) q.visible = false;
            });
          }
          const url = window.capture({ ...opts, root });
          if (model === 'item') root.visible = false;
          return url;
        },
        {
          id,
          model,
          extra,
          opts: { x: 0.021, z: 2.68, width: w * 2, height: h * 2, w: span, h: (span * h) / w, offset },
        }
      );
      if (!data) return;
      cells.push({
        left: (spec.x || 0) + (id % cols) * w,
        top: y + Math.floor(id / cols) * h,
        input: await sharp(png(data)).resize(w, h).png().toBuffer(),
      });
      return true;
    }
    if (!process.env.MOVES_ONLY) {
      for (let i = 0; i < coats.length; i++) {
        for (let j = 0; j < 28; j++) {
          const pose =
            j < 12
              ? { phase: j / 12, run: 1, gallop: 1, time: 0.18 + j * 0.026, speed: 3.8 }
              : j < 18
                ? { phase: (j - 12) / 6, run: 0.876, gallop: 0, time: 0.18 + (j - 12) / 12, speed: 1.3 }
                : [
                    {},
                    { run: 0.22, land: 0.826 },
                    { jump: 1, run: 0.925, rise: 1 },
                    { jump: 1, run: 0.963, rise: 0 },
                    { jump: 1, run: 0.949, rise: -1 },
                    { sleep: 1 },
                    { run: 0.526, swipe: 0.47 },
                    { stumble: 1 },
                    { look: 0.27, time: 1 },
                    { look: -0.24, time: 1.5 },
                  ][j - 18];
          await tile(cats, i * 28 + j, 'cat', pose);
        }
        const paw = (side) => ({
          swipe: 0.37,
          aim: { leg: side > 0 ? 1 : 0, side, x: side * 0.193, y: 0.25, z: -0.337 },
        });
        const faces = [
          paw(-1),
          paw(1),
          { action: { flinch: 1, pin: 0.75, twist: 0.291, arch: 0.67 }, stumble: 0.91 },
          { action: { stamp: 1, arch: 1, pin: 0.88 } },
          { action: { groom: 1, age: 0.5, blink: 0.47 } },
          { action: { pin: 1, arch: 1 }, speak: 1, up: 0.25 },
          { action: { pin: 1, arch: 1, twist: 0.34 } },
        ];
        for (const [j, pose] of faces.entries())
          await tile(expressions, i * expressions.cols + j, 'cat', { ...pose, skin: i });
      }
      for (let id = 0; id < 24; id++) {
        const pose =
          id < 12
            ? { cycle: id / 12, motion: 1.391, speed: 1.391 }
            : id < 18
              ? { cycle: (id - 12) / 6, motion: 2.347, speed: 2.347 }
              : [
                  { mode: 'asleep', sit: 0, stand: 0 },
                  { sit: 0.47, stand: 0 },
                  { sit: 1, stand: 0 },
                  { sit: 1, stand: 0.44 },
                  {},
                  { checking: 1, crouch: 0.91 },
                ][id - 18];
        await tile(person, id, 'owner', pose);
      }
      for (let id = 0; id < 8; id++) {
        const gesture = (1 + (id % 4)) * 0.25;
        await tile(reaching, id, 'owner', {
          checking: 1,
          crouch: 0.65 + 0.33 * gesture,
          gesture,
          arm: id >= 4 ? -1 : 1,
        });
      }
      for (let id = 0; id < 4; id++) {
        if (id)
          await page.evaluate(async (id) => {
            window.dev.reset();
            await window.dev.command('map-' + id);
            window.dev.reset('free');
            window.dev.run(0.026);
          }, id);
        for (const [i, name] of kinds.entries()) {
          if (allProps.includes(name)) continue;
          if (await tile(items, i, 'item', { name }, itemSpan(i))) allProps.push(name);
        }
      }
      assert.deepEqual(
        kinds.filter((n) => !allProps.includes(n)),
        []
      );
      assert.equal(cells.length, (28 + expressions.cols) * coats.length + 24 + 8 + 16);
      const atlas = await sharp({
        create: {
          width: cats.w * cats.cols,
          height: reaching.y + reaching.h,
          channels: 4,
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        },
      })
        .composite(cells)
        .webp({ quality: 86, alphaQuality: 82, effort: 5 })
        .toBuffer();
      await save('overhead', atlas);
      cells.length = 0;
      for (let i = 0; i < coats.length; i++) {
        const poses = [
          ...Array.from({ length: 8 }, (_, j) => ({
            time: 0.17 + j * 0.04,
            phase: j / 8,
            run: 0.9,
            gallop: 0.76,
            speed: 2.78,
          })),
          { time: 0.125 },
          ...[-1, 1].map((s) => ({
            swipe: 0.362,
            aim: { leg: s === 1 ? 1 : 0, side: s, x: s * 0.196, y: 0.25, z: -0.338 },
          })),
          { jump: 1, run: 0.86, rise: 0.32 },
          { stumble: 0.72 },
          { time: 0.41, speak: 1, look: 0.31, up: 0.184 },
          ...Array.from({ length: 4 }, (_, i) => ({
            sprawl: i === 0 ? 0.59 : 1,
            sleep: 1,
            time: 0.19 + i * 0.122,
          })),
        ];
        for (const [j, pose] of poses.entries())
          await tile(bristles, i * bristles.cols + j, 'cat', {
            ...pose,
            skin: i,
            fluff: j < 14 ? 1 : 0,
            action: { pin: 0.94, arch: j < 8 ? 0.48 : 0.94 },
          });
      }
      assert.equal(cells.length, bristles.cols * coats.length);
      await save(
        'bristles',
        await sharp({
          create: {
            width: bristles.w * bristles.cols,
            height: coats.length * bristles.h,
            channels: 4,
            background: { r: 0, g: 0, b: 0, alpha: 0 },
          },
        })
          .composite(cells)
          .webp({ quality: 86, alphaQuality: 82, effort: 5 })
          .toBuffer()
      );
    }
    cells.length = 0;
    // Same normalized poses as the pad sweeps and the real-time rig.
    const moves = [
      [POUNCE, 0.09],
      [POUNCE, 0.38],
      [BOX, 0.1],
      [BOX, 0.22],
      [BOX, 0.31],
      [BOX, 0.43],
      [REACH, 0.118],
      [REACH, 0.223],
      [PINNED, 0.105],
      [PINNED, 0.36],
      ...[-1, 1].flatMap((side) => [0.119, 0.25, 0.421].map((t) => [GRIP, t, side])),
    ];
    assert.equal(moves.length, skills.cols);
    for (let skin = 0; skin < coats.length; skin++) {
      for (const [i, [move, moveTime, side]] of moves.entries()) {
        const c = { act: { pin: 0.7, arch: 0.32 } };
        prepareMoves(c);
        Object.assign(c, { move, moveTime, grip: { side } });
        poseMove(c, 1 / 90);
        const jump = i === 1 ? 1 : 0;
        await tile(skills, skin * skills.cols + i, 'cat', {
          skin,
          time: moveTime,
          jump,
          run: jump * 0.81,
          fluff: 0.42,
          action: c.act,
        });
      }
    }
    await save(
      'moves',
      await sharp({
        create: {
          width: skills.w * skills.cols,
          height: coats.length * skills.h,
          channels: 4,
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        },
      })
        .composite(cells)
        .webp({ quality: 86, alphaQuality: 82, effort: 5 })
        .toBuffer()
    );
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
