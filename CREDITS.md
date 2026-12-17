# 《午夜猫车》素材与许可

本作的关卡、任务、竞速规则、镜头、界面、实时渲染与动作控制由本项目实现。参考视频用于观察第三人称视角、跨越家具和装睡等表演，没有把视频帧、原声或原视频打入游戏或演示。

## 角色

- [Mint · Bengal Cat](https://mint.gg/free-3d-models/bengal-cat) 的原始网格与贴图按页面标注的 CC0 使用。离线处理调整了身形与口鼻区，重新分配骨骼权重并生成细节层级。程序驱动身体、眼睛、毛发、耳朵、下颌、须、尾巴及四肢，生成不同花色。
- [Grab3D · Man in T-Shirt](https://grab3d.com/models/characters/man-in-t-shirt/) 的角色、贴图与骨骼动画按页面标注的 CC0 使用。重新简化网格、采样步行与跑步，在游戏中叠加视线、转身、起床、停步与俯身等动作。

墨宝和花卷的体型、花色和眼睛参考了两张家猫照片，头像和游戏中的猫都由游戏模型渲染。项目不包含原照片。

## 猫咪互动

叫阵的停顿、转头和接话参考了 [「老吴」底层代码](https://www.bilibili.com/video/BV1WNJy6jEG2/) 和 [两只猫贴脸对峙](https://www.bilibili.com/video/BV1ZwLR6WE89/)。跺爪和舔爪后回击的节奏参考了 [老吴撼地掌](https://www.bilibili.com/video/BV1i8bk69ERr/) 和 [舔着舔着就打起来了](https://www.bilibili.com/video/BV1Ru411z7QQ/)。动作由游戏骨骼驱动，叫声由 Web Audio 与下方音效库混合生成，未使用这些视频的画面或录音。

## 房间与物品

下列模型、材质与环境全景来自 [Poly Haven 的 CC0 素材库](https://polyhaven.com/license)。游戏使用经过简化、裁选、压缩或合图的版本。

| 资源 | 作者 |
| --- | --- |
| [Cardboard Box 01](https://polyhaven.com/a/cardboard_box_01) | Rahul Chaudhary |
| [Book Encyclopedia Set 01](https://polyhaven.com/a/book_encyclopedia_set_01) | John Malcolm |
| [Wicker Basket 01](https://polyhaven.com/a/wicker_basket_01) | Kuutti Siitonen |
| [Wicker Basket 02](https://polyhaven.com/a/wicker_basket_02) | Kuutti Siitonen |
| [Ceramic Vase 01](https://polyhaven.com/a/ceramic_vase_01) | James Ray Cock |
| [Ceramic Vase 03](https://polyhaven.com/a/ceramic_vase_03) | James Ray Cock |
| [Food Apple 01](https://polyhaven.com/a/food_apple_01) | Oliver Harries |
| [Football](https://polyhaven.com/a/football) | Amal Kumar |
| [American Football](https://polyhaven.com/a/american_football) | Riley Queen |
| [Tea Set 01](https://polyhaven.com/a/tea_set_01) | James Ray Cock、Rico Cilliers、Jurita Burger |
| [Potted Plant 04](https://polyhaven.com/a/potted_plant_04) | James Ray Cock |
| [Ceiling Fan](https://polyhaven.com/a/ceiling_fan) | Ulan Cabanilla |
| [Boombox](https://polyhaven.com/a/boombox) | Thomas Paul Mouilleron |
| [Binder Notebook](https://polyhaven.com/a/binder_notebook) | DaDrood |
| [Sofa 02](https://polyhaven.com/a/sofa_02) | Kirill Sannikov |
| [Sofa 03](https://polyhaven.com/a/sofa_03) | Fran Calvente |
| [Potted Plant 01](https://polyhaven.com/a/potted_plant_01) | Rico Cilliers |
| [Potted Plant 02](https://polyhaven.com/a/potted_plant_02) | Rico Cilliers |
| [Throw Pillows 01](https://polyhaven.com/a/throw_pillows_01) | Serhii Khromov |
| [Mid Century Lounge Chair](https://polyhaven.com/a/mid_century_lounge_chair) | Kuutti Siitonen |
| [Modern Ceiling Lamp 01](https://polyhaven.com/a/modern_ceiling_lamp_01) | James Ray Cock |
| [Wooden Floor 01](https://polyhaven.com/a/wooden_floor_01) | Charlotte Baglioni、Rico Cilliers |
| [Herringbone Parquet](https://polyhaven.com/a/herringbone_parquet) | Jenelle van Heerden、Sergej Majboroda |
| [Tatami Mat Borderless](https://polyhaven.com/a/tatami_mat_borderless) | Charlotte Baglioni |
| [Oak Veneer 01](https://polyhaven.com/a/oak_veneer_01) | Jenelle van Heerden |
| [Concrete Floor 03](https://polyhaven.com/a/concrete_floor_03) | Rob Tuytel、Matterfield |
| [Poly Wool Herringbone](https://polyhaven.com/a/poly_wool_herringbone) | colormass、Rico Cilliers |
| [Shanghai Bund](https://polyhaven.com/a/shanghai_bund) | Greg Zaal |
| [Chinese Garden](https://polyhaven.com/a/chinese_garden) | Andreas Mischok |
| [Garden Nook](https://polyhaven.com/a/garden_nook) | Dimitrios Savva、Jarod Guest |
| [Residential Garden](https://polyhaven.com/a/residential_garden) | Greg Zaal、Rico Cilliers |

室内画框和美术教室中的 16 幅小图由 OpenAI 图像生成工具为本项目创作，统一编码到 `src/assets/prints.webp`。标题加载画面、猫咪头像、地图卡片、实机截图和演示封面来自本作实时渲染画面。轻量版的俯视地图与角色动作图集也用本作场景和模型渲染。

## 声音

游戏从 BigSoundBank 上以 CC0 发布的录音中选取片段，调整采样率、滤波、音量与循环边界，合并为 `foley.mp3`。运行时由 Web Audio 处理距离、左右声像、音高与混音，另有合成音效和音乐。

| 原始录音 | 录音者 |
| --- | --- |
| [0098 · 猫叫](https://bigsoundbank.com/small-mewing-of-a-cat-s0098.html) | Joseph SARDIN |
| [1890 · 猫的短叫](https://bigsoundbank.com/meow-cat-2-s1890.html) | Joseph SARDIN |
| [0165 · 木地板脚步](https://bigsoundbank.com/man-footsteps-on-the-wooden-floor-s0165.html) | DavidGreck |
| [1643 · 瓷片碎裂 1](https://bigsoundbank.com/broken-plate-1-s1643.html) | Joseph SARDIN |
| [1645 · 瓷片碎裂 3](https://bigsoundbank.com/broken-plate-3-s1645.html) | Joseph SARDIN |
| [0247 · 金属罐](https://bigsoundbank.com/tin-can-2-s0247.html) | DenisChardonnet |
| [1734 · 键盘敲击](https://bigsoundbank.com/quick-keyboard-s1734.html) | Joseph SARDIN |
| [0981 · 猫呼噜](https://bigsoundbank.com/cat-purring-2-s0981.html) | Joseph SARDIN |
| [1289 · 雨声](https://bigsoundbank.com/rain-on-concrete-s1289.html) | Joseph SARDIN |
| [0999 · 鸟鸣](https://bigsoundbank.com/wake-birds-3-s0999.html) | Joseph SARDIN |
| [2396 · 蝉鸣](https://bigsoundbank.com/cicada-1-short-s2396.html) | Joseph SARDIN |

[CC0 1.0 全文](https://creativecommons.org/publicdomain/zero/1.0/legalcode)适用于上述明确标注 CC0 的来源素材。

## 程序依赖

- [Three.js](https://github.com/mrdoob/three.js) 用于渲染和矩阵运算，[cannon-es](https://github.com/pmndrs/cannon-es) 用于刚体物理，[fflate](https://github.com/101arrowz/fflate) 用于解压模型。三者的 MIT 许可全文随生成的 `index.html` 和 `lite.html` 分发。
- 邀请二维码使用 [qrcode](https://github.com/soldair/node-qrcode) 和 [dijkstrajs](https://github.com/tcort/dijkstrajs)，扫码识别使用 [jsQR](https://github.com/cozmo/jsQR)。对应 MIT 与 Apache 2.0 许可随两个 HTML 文件分发。局域网服务使用 [ws](https://github.com/websockets/ws)，其 MIT 许可随开房包中的 `NOTICE.txt` 分发。
- 开发与离线处理使用 esbuild、Playwright、NumPy、sharp、meshoptimizer 和 FFmpeg。工具的源码入口位于 [tools](./tools) 目录。玩游戏无需安装这些工具。
