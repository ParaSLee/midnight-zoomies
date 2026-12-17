# 离线素材处理

[游戏资源目录](../../src/assets/)已包含两种发行版需要的压缩文件。修改玩法、构建或游玩都可以直接使用这些文件。需要重新烘焙场景、改变模型或更换录音时，再用这里的脚本。原始资产的项目页、作者和许可见 [CREDITS.md](../../CREDITS.md)。

以下命令均从仓库根目录执行。主项目依赖提供 Three.js、Playwright 和 esbuild。子目录单独安装 sharp 和 meshoptimizer。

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

## 生成猫语库

日常开发直接使用提交的 `src/assets/voices.mp3` 和 `src/assets/voices.js`。需要修改台词或重新录制时，使用 Python 3.12、FFmpeg 和单独的工作目录。模型与原录音只用于离线处理。

1. 下载 [sherpa-onnx 的 Kokoro 多语言模型 v1.1](https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-multi-lang-v1_1.tar.bz2)。此版本使用的归档 SHA-256 为 `b78e1ac42b852e839cceaafbe88f66806bf5860992d1d7b9a3f2ad1198427aed`。解压到 `.shots/voice-work/kokoro-multi-lang-v1_1/`，该目录包含 `model.onnx`、`voices.bin`、`tokens.txt`、`lexicon-zh.txt` 和 `espeak-ng-data/`。
2. 按[猫语库来源表](../../CREDITS.md#猫语库)中的编号，将 39 份原始 MP3 放入 `.shots/voice-work/raw/`，文件名使用四位数字，如 `0098.mp3`。时间码对应原 MP3，重新编码可能移动剪切点。
3. 在仓库根目录执行下列命令。设置 `FFMPEG` 可指定工具路径。

```sh
python3.12 -m venv .shots/voice-tools
.shots/voice-tools/bin/python -m pip install -r tools/assets/requirements-voices.txt
.shots/voice-tools/bin/python tools/assets/voices.py .shots/voice-work
npm test
npm run test:browser
```

`takes/` 会缓存朗读结果，修改台词或参数后需删除对应的语音缓存再运行。`cuts/` 保留经过处理的单条 WAV 供试听。片段按发声角色和台词键编号，在成品 MP3 中保留静音间隔，口型按每秒 40 个样本记录。更新素材时应同时提交音频和索引。
