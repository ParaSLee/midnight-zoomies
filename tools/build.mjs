import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const root = fileURLToPath(new URL('../', import.meta.url));

export async function bundle(dev = false) {
  const read = (file) => readFile(path.join(root, file), 'utf8');
  const [js, html, css, license] = await Promise.all([
    build({
      entryPoints: [path.join(root, 'src/main.js')],
      bundle: true,
      minify: !dev,
      format: 'iife',
      target: ['chrome100', 'safari16'],
      write: false,
      charset: 'utf8',
      legalComments: 'inline',
      define: { __DEV__: JSON.stringify(dev) },
    }),
    read('src/shell.html'),
    read('src/style.css'),
    read('node_modules/three/LICENSE'),
  ]);
  return html
    .replace('<!-- STYLES -->', () => '<style>\n' + css + '\n</style>')
    .replace(
      '<!-- APP -->',
      () =>
        '<!--\n' +
        license +
        '\n-->\n<script>\n' +
        js.outputFiles[0].text.replaceAll('</script', '<\\/script') +
        '\n</script>'
    );
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const html = await bundle(false);
  await writeFile(path.join(root, 'index.html'), html);
  console.log('Built standalone index.html, ' + Math.round(Buffer.byteLength(html) / 1024) + ' KiB');
}
