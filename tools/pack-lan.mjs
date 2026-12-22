import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { zipSync, strToU8 } from 'three/examples/jsm/libs/fflate.module.js';
import { resolve } from 'node:path';
import { releaseFiles } from './lan-assets.mjs';
import { root } from './build.mjs';

// Package only the release HTML, the relay and the launch instructions.
// No environment paths, secrets, local photos or development files.
const result = await build({
  absWorkingDir: root,
  entryPoints: ['tools/lan.mjs'],
  bundle: true,
  platform: 'node',
  target: 'node18',
  write: false,
  format: 'esm',
  charset: 'utf8',
  legalComments: 'inline',
  define: { 'process.env.WS_NO_BUFFER_UTIL': '"1"', 'process.env.WS_NO_UTF_8_VALIDATE': '"1"' },
  banner: {
    js: "import { createRequire as makeRequire } from 'node:module';const require=makeRequire(import.meta.url);",
  },
});
const mac = `#!/bin/zsh
cd -- "$(dirname -- "$0")" || exit 1
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
if ! command -v node >/dev/null; then
  echo "请先安装 Node.js 22 或更新版 https://nodejs.org/zh-cn/download"
  read -r "?按回车键退出"
  exit 1
fi
node tools/lan.mjs --open
if [ $? -ne 0 ]; then read -r "?未能启动，请检查上方的提示。按回车键退出"; fi
`;
const windows = `@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo 请先安装 Node.js 22 或更新版 https://nodejs.org/zh-cn/download
  pause
  exit /b 1
)
node tools/lan.mjs --open
if errorlevel 1 pause
`.replaceAll('\n', '\r\n');
const guide = `午夜猫车 5.0 · 局域网开房

1. 把电脑和手机连到同一可信 Wi-Fi，完整解压本包。保留 assets 文件夹和所有脚本。电脑需要 Node.js，推荐 22 或更新版。手机只要浏览器。
2. Mac 双击 Start-Mac.command，Windows 双击 Start-Windows.cmd。
   也可以在解压后的目录里打开终端，运行 node tools/lan.mjs 。
   终端会显示本机和同一 Wi-Fi 的访问地址。保持这个窗口开启。
3. 在电脑打开终端显示的本机地址，点「联机」→「创建房间」，大厅直接显示二维码和六位房间号。
   朋友扫房间二维码打开浏览器，可直接入座。点「邀请好友」可以放大二维码，也可以换成轻量版邀请。
   也可让朋友手动打开终端显示的同一 Wi-Fi 地址，点「联机」→「加入房间」，输入六位房间号。
4. 每人选一只猫。房主可选大乱斗、双人单挑、竞速或一起探索，负责切换地图、开局和暂停。房主关闭标签页会中断对局。
   若朋友无法连接，请核对电脑的 Wi-Fi 地址，检查本地网络访问权限，避免使用相互隔离的访客网络。
   电脑按 E 攻击、C 闪避或挣脱、F 猫叫。手机用摇杆和右侧三个按钮。\n   隔一小段距离攻击可飞扑，近身长按可站拍，向对手推方向并长按可抱住连蹬。猫叫会随战况切换，按住可以连续叫。
5. 结束后在终端按 Ctrl+C 或关闭窗口。仅供局域网使用，无需转发路由器端口。

在线游戏  https://paraslee.github.io/midnight-zoomies/
项目源码  https://github.com/ParaSLee/midnight-zoomies
`;
const entries = {};
function put(filename, content, executable = false) {
  entries['MidnightZoomies/' + filename] = [
    typeof content === 'string' ? strToU8(content) : content,
    {
      os: 3,
      attrs: ((executable ? 0o100755 : 0o100644) << 16) >>> 0,
      mtime: new Date(2025, 0, 1),
    },
  ];
}
const release = resolve(root, '.shots/site');
for (const name of await releaseFiles(release)) put(name, await readFile(resolve(release, name)));
put('CREDITS.md', await readFile(resolve(root, 'CREDITS.md')));
put('tools/lan.mjs', result.outputFiles[0].contents);
put('Start-Mac.command', mac, true);
put('Start-Windows.cmd', windows);
put('README.txt', '\ufeff' + guide);
const licenses = [];
for (const file of ['ws/LICENSE', 'qrcode/license', 'dijkstrajs/LICENSE.md'])
  licenses.push(file + '\n' + (await readFile(resolve(root, 'node_modules', file), 'utf8')));
put('NOTICE.txt', licenses.join('\n\n'));
const zip = zipSync(entries, { level: 6 });
await writeFile(resolve(root, 'lan.zip'), zip);
console.log('Built lan.zip, ' + Math.round(zip.length / 1024) + ' KiB');
