import { build } from 'esbuild';
import { meshDelta } from './assets/mesh-delta.mjs';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const root = fileURLToPath(new URL('../', import.meta.url));

// The top view still needs the same quaternion and matrix math for the
// actor's collision volumes. Omit WebGL and its shader library entirely.
export const licenses = async () => {
  const files = {
    'Three.js': 'node_modules/three/LICENSE',
    'cannon-es': 'node_modules/cannon-es/LICENSE',
    'fflate 0.8.2': 'licenses/fflate.txt',
    qrcode: 'node_modules/qrcode/license',
    dijkstrajs: 'node_modules/dijkstrajs/LICENSE.md',
    jsQR: 'node_modules/jsqr/LICENSE',
    PeerJS: 'node_modules/peerjs/LICENSE',
    'peerjs-js-binarypack': 'node_modules/peerjs-js-binarypack/LICENSE',
    eventemitter3: 'node_modules/eventemitter3/LICENSE',
    'webrtc-adapter': 'node_modules/webrtc-adapter/LICENSE.md',
    sdp: 'node_modules/sdp/LICENSE',
    '@msgpack/msgpack': 'node_modules/@msgpack/msgpack/LICENSE',
  };
  return (
    await Promise.all(
      Object.entries(files).map(
        async ([name, file]) => name + '\n' + (await readFile(path.join(root, file), 'utf8'))
      )
    )
  ).join('\n');
};
const coreOnly = {
  name: 'three-core',
  setup(build) {
    build.onResolve({ filter: /^three$/ }, () => ({
      path: path.join(root, 'node_modules/three/src/Three.Core.js'),
    }));
  },
};
export async function bundle(dev = false, lite = false) {
  const read = (file) => readFile(path.join(root, file), 'utf8');
  const [js, html, css, notices, splash, touchIcon] = await Promise.all([
    build({
      entryPoints: [path.join(root, 'src/main.js')],
      bundle: true,
      plugins: lite ? [coreOnly] : dev ? [] : [meshDelta],
      loader: { '.bin': 'base64', '.mp3': 'base64', '.webp': 'dataurl' },
      minify: !dev,
      format: 'iife',
      target: ['chrome89', 'safari15', 'firefox91'],
      write: false,
      charset: 'utf8',
      legalComments: 'inline',
      define: { __WEB__: 'false', __DEV__: JSON.stringify(dev), __LITE__: JSON.stringify(lite) },
    }),
    read('src/shell.html'),
    Promise.all(['src/style.css', 'src/net/room.css', 'src/arcade.css'].map(read)).then((styles) =>
      styles.join('\n')
    ),
    licenses(),
    readFile(path.join(root, lite ? 'src/assets/still0.webp' : 'src/assets/splash.webp'), 'base64'),
    readFile(path.join(root, 'src/assets/icon.png'), 'base64'),
  ]);
  return html
    .replace(
      '<!-- HERO -->',
      () => '<img class="loadingShot" alt="" src="data:image/webp;base64,' + splash + '">'
    )
    .replace(
      '<!-- TOUCHICON -->',
      () => '<link rel="apple-touch-icon" sizes="180x180" href="data:image/png;base64,' + touchIcon + '">'
    )
    .replace('<!-- STYLES -->', () => '<style>\n' + css + '\n</style>')
    .replace(
      '<!-- APP -->',
      () =>
        '<!--\n' +
        notices +
        '\n-->\n<script>\n' +
        js.outputFiles[0].text
          .replace(/^([\t ]*#(?:if|elif)\b[^\n]*?\S)[ \t]+$/gm, '$1')
          .replace(/^[ \t]+$/gm, '')
          .replaceAll('</script', '<\\/script') +
        '\n</script>'
    );
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const name of ['index', 'lite']) {
    const html = await bundle(false, name === 'lite');
    await writeFile(path.join(root, name + '.html'), html);
    console.log('Built standalone ' + name + '.html, ' + Math.round(Buffer.byteLength(html) / 1024) + ' KiB');
  }
}
