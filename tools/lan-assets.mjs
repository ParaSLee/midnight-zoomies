import { readdir } from 'node:fs/promises';
import { resolve } from 'node:path';

// The LAN server and its archive use the same public file allowlist.
// No path passed in by a guest is ever opened on disk.
export async function releaseFiles(root) {
  const entries = await readdir(root, { withFileTypes: true });
  const allowed = new Set(['index.html', 'lite.html', 'licenses.txt', 'icon.png']);
  const paths = [];
  for (const file of entries) {
    if (file.isFile() && (allowed.has(file.name) || /^[\w-]+-[A-Z0-9]{8}\.js$/.test(file.name)))
      paths.push(file.name);
    if (file.isDirectory() && file.name === 'assets') {
      for (const asset of await readdir(resolve(root, 'assets'), { withFileTypes: true })) {
        if (asset.isFile() && /^[\w-]+-[A-Z0-9]{8}\.(?:webp|mp3)$/.test(asset.name))
          paths.push('assets/' + asset.name);
      }
    }
  }
  if (!paths.includes('index.html') || !paths.includes('lite.html'))
    throw new Error('找不到游戏页面，请完整解压开房包');
  return paths.sort();
}
