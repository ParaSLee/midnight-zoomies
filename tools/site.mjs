import { ringModels } from './assets/ring.mjs';
import { meshDelta } from './assets/mesh-delta.mjs';
import { voiceChunks } from './voice-chunks.mjs';
// Static Pages distribution. Keep npm run build as a double-clickable,
// network-independent release, and make the public entry tiny and cacheable.
import { build, transform } from 'esbuild';
import { readFile, writeFile, mkdir, rm, copyFile } from 'node:fs/promises';
import { basename, dirname, join, relative } from 'node:path';
import sharp from 'sharp';
import { gzipSync } from 'node:zlib';
import { root, licenses } from './build.mjs';

const outdir = join(root, '.shots/site');
await rm(outdir, { recursive: true, force: true });
await mkdir(outdir, { recursive: true });
const read = (file) => readFile(join(root, 'src', file), 'utf8');
const target = ['chrome89', 'safari15', 'firefox91'];
// A small mip of each material goes into its module. This keeps every object
// shaded on a slow connection. Full maps are cached and uploaded separately.
// Start with half-resolution 2D sheets at the same frame coordinates.
// Upgrade in the background so phones can take input before HD downloads.
const canvasSheets = {
  name: 'stream-sheets',
  setup(builder) {
    builder.onLoad(
      { filter: /[\\/](?:plan[0-3]|bristles|moves|overhead)\.webp$/, namespace: 'file' },
      ({ path }) => {
        const key = basename(path);
        return {
          loader: 'js',
          contents: `import url from 'sheet-hd:${key}'; import preview from 'sheet-sd:${key}'; export default {url, preview}`,
        };
      }
    );
    builder.onResolve({ filter: /^sheet-(hd|sd):/ }, ({ path }) => {
      const [namespace, name] = path.split(':');
      return { path: name, namespace };
    });
    builder.onLoad({ filter: /.*/, namespace: 'sheet-sd' }, async ({ path }) => {
      const source = sharp(join(root, 'src/assets', path)),
        { width } = await source.metadata();
      return {
        loader: 'file',
        contents: await source
          .resize(Math.round(width / 2))
          .webp({ quality: 72, alphaQuality: 88 })
          .toBuffer(),
      };
    });
    builder.onLoad({ filter: /.*/, namespace: 'sheet-hd' }, async ({ path }) => ({
      loader: 'file',
      contents: await readFile(join(root, 'src/assets', path)),
    }));
  },
};
const materials = {
  name: 'stream-materials',
  setup(builder) {
    builder.onLoad({ filter: /\.webp$/, namespace: 'file' }, async ({ path }) => {
      const key = basename(path, '.webp');
      if (/^(?:plan|still|portrait|map|splash|bristles|moves|overhead)/.test(key)) return;
      const data = await readFile(path);
      const edge =
        key === 'cat' ? 768 : /^(?:oak|parquet|stone|tatami|owner|prints|wares)$/.test(key) ? 256 : 144;
      const small = await sharp(data)
        .resize(edge, edge, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 68, alphaQuality: 86 })
        .toBuffer();
      if (data.length < 8500 || small.length > data.length * 0.62) return;
      const preview = 'data:image/webp;base64,' + small.toString('base64');
      return {
        loader: 'js',
        contents: `import url from 'full:${key}'; export default {url, preview: ${JSON.stringify(preview)}, key:'${key}'};`,
      };
    });
    builder.onResolve({ filter: /^full:/ }, ({ path }) => ({
      path: path.slice(5) + '.webp',
      namespace: 'hd',
    }));
    builder.onLoad({ filter: /.*/, namespace: 'hd' }, async ({ path }) => ({
      loader: 'file',
      contents: await readFile(join(root, 'src/assets', path)),
    }));
  },
};
const opts = {
  absWorkingDir: root,
  outdir,
  target,
  bundle: true,
  minify: true,
  charset: 'utf8',
  assetNames: 'assets/[name]-[hash]',
  chunkNames: '[name]-[hash]',
  loader: { '.webp': 'file', '.mp3': 'file', '.bin': 'base64' },
  define: { __WEB__: 'true', __DEV__: 'false', __LITE__: 'false' },
  legalComments: 'inline',
};
const [bundle, shell, styles, notices] = await Promise.all([
  build({
    ...opts,
    plugins: [canvasSheets, materials, voiceChunks, ringModels, meshDelta],
    format: 'esm',
    entryNames: '[name]-[hash]',
    entryPoints: ['src/main.js'],
    metafile: true,
    splitting: true,
  }),
  read('shell.html'),
  Promise.all(['style.css', 'net/room.css', 'arcade.css', 'start.css'].map(read)).then((styles) =>
    transform(styles.join('\n'), { loader: 'css', target, minify: true, charset: 'utf8' })
  ),
  licenses(),
]);
const files = Object.entries(bundle.metafile.outputs);
const emitted = (key) => files.find(([, f]) => f.entryPoint === key)?.[0];
const preload = (entries) => {
  const found = new Set();
  function visit(key) {
    if (found.has(key) || !key) return;
    found.add(key);
    for (const { path, kind } of bundle.metafile.outputs[key].imports)
      if (kind === 'import-statement') visit(path);
  }
  entries.forEach((name) => visit(emitted('src/' + name + '.js')));
  return [...found].map((key) => './' + basename(key));
};
const core = preload(['main']);
const modules = {
  core,
  overhead: preload(['overhead']).filter((key) => !core.includes(key)),
  graphics: preload(['graphics', 'director', 'photo', 'rig']).filter((key) => !core.includes(key)),
};
const entry = await build({
  ...opts,
  format: 'iife',
  entryPoints: ['src/start.js'],
  write: false,
  define: { ...opts.define, __MODULES__: JSON.stringify(modules) },
});
const start = entry.outputFiles.find((f) => f.path.endsWith('.js'));
for (const file of entry.outputFiles)
  if (file !== start) {
    await mkdir(dirname(file.path), { recursive: true });
    await writeFile(file.path, file.contents);
  }
for (const lite of [false, true]) {
  const script = '<' + 'script>' + start.text.replaceAll('</script', '<\\/script') + '</script>';
  const html = shell
    .replace('<body>', lite ? '<body class="lite">' : '<body>')
    .replace('<!-- HERO -->', '')
    .replace(
      '<!-- TOUCHICON -->',
      '<link rel="apple-touch-icon" sizes="180x180" href="./icon.png"><link rel="license" href="./licenses.txt">'
    )
    .replace('<!-- STYLES -->', () => '<style>' + styles.code + '</style>')
    .replace('<!-- APP -->', () => script);
  const name = lite ? 'lite.html' : 'index.html';
  await writeFile(join(outdir, name), html);
  console.log(name, Buffer.byteLength(html), 'bytes,', gzipSync(html).length, 'gzip');
}
await writeFile(join(outdir, 'licenses.txt'), notices);
await writeFile(join(outdir, '.nojekyll'), '');
await copyFile(join(root, 'src/assets/icon.png'), join(outdir, 'icon.png'));
if (process.env.STATS)
  for (const [key, { bytes }] of files.filter(([k]) => k.endsWith('.js'))) {
    console.log(basename(key), bytes, gzipSync(await readFile(join(root, key))).length);
  }
