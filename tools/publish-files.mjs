// Bundle the tested LAN archive and the public previews only after creating
// the web build. The LAN archive itself must not include these downloads.
import { copyFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { root } from './build.mjs';

const site = join(root, '.shots/site');
for (const name of ['index.html', 'lite.html', 'licenses.txt', '.nojekyll']) {
  if (!(await stat(join(site, name))).isFile()) throw new Error('Incomplete web build: ' + name);
}
for (const [source, name] of [
  ['lan.zip', 'lan.zip'],
  ['演示/午夜猫车-擂台.jpg', 'arena-v5.jpg'],
  ['演示/猫声试听.mp3', 'cat-calls.mp3'],
]) {
  const target = join(site, name);
  await copyFile(join(root, source), target);
  const { size } = await stat(target);
  if (!size) throw new Error('Empty asset: ' + source);
  console.log('Pages', name, size, 'bytes');
}
