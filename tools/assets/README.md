# 离线素材处理

[游戏资源目录](../../src/assets/)已包含两种发行版需要的压缩文件。修改玩法、构建或游玩都可以直接使用这些文件。需要重新烘焙场景、改变模型或更换录音时，再用这里的脚本。原始资产的项目页、作者和许可见 [CREDITS.md](../../CREDITS.md)。

以下命令均从仓库根目录执行。主项目依赖包含 Three.js、Playwright、esbuild、sharp 和 meshoptimizer。仍可在素材目录独立安装相同版本的 sharp 和 meshoptimizer。

```sh
npm ci
npm ci --prefix tools/assets
```

## 根据游戏场景生成图片

这两个脚本启动本机 Chrome，通过 Playwright 载入临时开发构建。它们会覆盖相应的 `src/assets` 文件，执行时无需另启开发服务器。

```sh
node tools/assets/cards.mjs
node tools/assets/overhead.mjs
npm run build
```

- `cards.mjs` 生成加载图、主屏幕图标、选猫头像、轻量版菜单和四张地图卡片。
- `overhead.mjs` 为轻量版生成房间俯视图、猫和人的姿态序列以及物品图集。像素布局和世界尺寸见 [tiles.js](../../src/tiles.js)。
- 墙上画作使用随仓库提供的 `prints.webp`。更换时保留 4 × 4 的布局。

## 更换模型与材质

原始高分辨率素材没有随仓库发布。下面以 `raw` 作为已备好素材的本地工作目录。角色处理脚本使用这两份模型的网格、骨骼名称及动画结构。替换模型前需要调整相应映射。

| 位置 | 输入内容 |
| --- | --- |
| `raw/ref/bengal-cat.glb` | Mint 的 Bengal Cat 原始 GLB。Python 脚本同时导出中间贴图 `cat.jpg` |
| `raw/ref/casual.glb` | Grab3D 的 Man in T-Shirt，带骨骼和动画的 GLB |
| `raw/ph/<id>/<id>.gltf` | Poly Haven 的 glTF、引用的二进制文件和贴图，保留文件内相对路径。两个叶片带透明度的盆栽还需要同目录的灰度遮罩 `alpha.jpg` |
| `raw/ph/<id>_Diffuse.jpg` | 地板、木皮、混凝土与织物的漫反射。三种带法线的地面另需 `<id>_nor_gl.jpg` 和 `<id>_Rough.jpg` |
| `raw/sky/<id>.jpg` | 上海、庭院、后院和校园的等距柱状全景 |
| `raw/sounds/<编号>.mp3` | 四位馆藏编号对应的原录音，保留开头的零 |

角色蒙皮需要 Python 3 和 NumPy。处理音频需要带 MP3 编码器的 FFmpeg，可用环境变量 `FFMPEG` 指定路径。只需运行改动所涉及的步骤。每个脚本顶部列出了具体的资源 ID 或文件名。

```sh
python3 tools/assets/rig.py raw/ref/bengal-cat.glb raw/ref
node tools/assets/lod.mjs
node tools/assets/actor.mjs raw/ref
node tools/assets/environment.mjs raw
node tools/assets/objects.mjs raw
node tools/assets/distance.mjs
node tools/assets/audio.mjs raw/sounds
```

更新 `furniture.bin` 或 `objects.bin` 后，运行 `node tools/assets/distance.mjs` 重建两份模型库共用的远景索引。这个步骤只用仓库内的两份压缩模型。加载器会按相同的模型顺序读取索引。

动作数据、模型和图片变动后，重新生成对应的图片并构建两个入口。用 `npm test` 和 `npm run test:browser` 检查动作接触与离线载入。

## 生成猫声库

默认构建直接使用 `src/assets/voices.mp3` 与 `src/assets/voices.js`。如需重做，将[猫声录音清单](../../CREDITS.md#猫声录音)中的 40 份原始 MP3 按四位编号保存到 `.shots/voice-work/raw/`，如 `0098.mp3`、`0817.mp3`。安装带 libmp3lame 的 FFmpeg，可用 `FFMPEG` 指定路径。

```sh
python3.12 -m venv .shots/voice-tools
.shots/voice-tools/bin/python -m pip install -r tools/assets/requirements-voices.txt
.shots/voice-tools/bin/python tools/assets/voices.py .shots/voice-work/raw
npm test
npm run test:site
```

`CUTS` 以秒指定原始区间。`ROLLS` 记录对峙长音、尾音和节拍数。每段的口型从处理后的波形提取，播放时按各猫的声调对齐。编码固定为 24 kHz、48 kbps 单声道，关闭 bit reservoir 与 Xing 头。更改参数时应同步修改 [voice-chunks.mjs](../voice-chunks.mjs)，并用浏览器核对两种发行方式下所有录音的采样误差。

修改飞扑、站拍、抱蹬或挣脱的动作后，保持开发服务器开启，执行 `SPRITES_ONLY=1 MOVES_ONLY=1 node tools/assets/overhead.mjs` 重新生成轻量版动作图集。网页构建会自动生成半分辨率预览和远景家具，源贴图与近景模型保持完整。

正式构建用 [mesh-delta.mjs](./mesh-delta.mjs) 把网格位置、UV、三角索引与法线转成整数差分，将高低字节分开后再压缩。原始文件保持不动。每次构建都会解码比对，数据不一致则终止构建。[回归测试](../../tests/streaming.test.mjs) 还会用游戏里的解码器逐字节核对六个模型文件。
