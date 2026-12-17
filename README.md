# 午夜猫车 · Midnight Zoomies 3.0

半夜，四只猫站在餐厅的黄黑格起跑线上。穿过客厅，越过扫地机器人，踩着主人的床抄近路。冲线时听见脚步声了？赶快趴下装睡。

**[开始游戏](https://paraslee.github.io/midnight-zoomies/)**　·　[以流畅画质打开](https://paraslee.github.io/midnight-zoomies/?quality=low)　·　[轻量俯视版](https://paraslee.github.io/midnight-zoomies/lite.html)

[![《午夜猫车》选猫画面](./演示/午夜猫车-封面.jpg)](https://paraslee.github.io/midnight-zoomies/)

[新猫出爪实录](./演示/午夜猫车-猫猫拳.mp4)　·　[四张地图的电影回放](./演示/午夜猫车-四地图实录.mp4)　·　[看汤圆跑完一圈](./演示/午夜猫车-实机演示.mp4)　·　[看年糕完成捣蛋清单](./演示/午夜猫车-自由探索.mp4)

可以单人玩，也可以在同一 Wi-Fi 下和 1 至 3 位朋友开房。六只猫可选，每局四只上场，空位由电脑补齐。手机横竖屏都能玩，不用登录。点首页的地图缩略图即可换场地。

## 试试猫猫拳

选金眼黑猫[**墨宝**](https://paraslee.github.io/midnight-zoomies/?cat=墨宝)，点「自由探索」，先别动。面前的长毛三花[**花卷**](https://paraslee.github.io/midnight-zoomies/?cat=花卷)是个急性子。

- 按 **E** 拍它一下。它可能追过来还一爪，试试在它挥爪前跳开。猫爪要真的够得到才算命中，隔墙拍不到，站在高处也能躲过。
- 按 **F** 叫阵。附近听见的猫会先后转头、拱背、喊「老吴」、哈气、跺爪。等约一秒，看到「伸爪击掌」再按 **E**，就能和它击掌。和朋友面对面站好，同时挥爪也能触发。
- 换花卷出场，观察墨宝吵完架后干了什么。还有会倒着跳的年糕、横着蹦的煤球、爱伸手的汤圆和还爪很快的芝麻。
- 试试在人脚边停下，或等人伸手。轻轻蹭到会眯眼，受惊时会缩头、后跳。主人追赶时，手掌碰到才算抓住。

手机上点右下方的「挥爪」和「喵叫」。想看清动作，先在猫面前站定，镜头会慢慢移到侧面。手动拖动可接管镜头，关闭镜头晃动也会关掉这次自动运镜。

## 好友联机

**电脑开房，手机扫码**　适合多人、混用浏览器或网页直连失败时。只需要一台电脑运行本地服务。

1. 在电脑[下载开房包](https://paraslee.github.io/midnight-zoomies/lan.zip)，完整解压。电脑需安装 [Node.js](https://nodejs.org/zh-cn/download)，推荐 22 或更新版。开房包已包含游戏和服务代码，无需安装项目依赖。
2. 双击 `Start-Mac.command` 或 `Start-Windows.cmd`。也可在解压后的目录执行 `node tools/lan.mjs`。保持终端开启，电脑和手机连到同一可信 Wi-Fi。
3. 在本机打开服务显示的地址，点「好友联机 → 创建房间 → 邀请好友」。朋友用手机相机扫房间二维码。邀请页可切换到轻量版，3D 和俯视版可以混玩。
4. 电脑有多个网络地址时，点「切换网络地址」选 Wi-Fi 对应的地址。扫不到码时，在朋友的设备上打开终端显示的 Wi-Fi 地址，点「好友联机 → 加入房间」，输入六位房间号。房间号仅在这台电脑提供的页面上有效。确认没有连到隔离设备的访客网络。
5. 访客短暂掉线后会尝试重连，服务会保留座位约 30 秒。访客可在原标签页刷新重连。房主刷新将回到大厅，进行中的比赛会结束。结束后按 Ctrl+C 停止服务。

**直接用网页开房**　双方推荐使用 Chrome，无需开房包。同一网络内交换一次邀请和回执。

1. 房主打开[游戏](https://paraslee.github.io/midnight-zoomies/)，点「好友联机 → 创建房间 → 邀请好友」。也可以直接给朋友发轻量版邀请。
2. 朋友打开邀请链接，或在「加入房间」扫码、粘贴邀请，点「生成回执」。
3. 房主扫回执二维码，或粘贴回执后点「连接」。每位新朋友需要一份新邀请。游戏只在主动扫码时请求相机权限，可全程复制文字完成连接。
4. 保持页面开启。网页直连使用 WebRTC 数据通道，不依赖公网中继。部分浏览器或路由器会限制局域网地址发现，连不上时请用上面的电脑开房方式。直连断开后需要重新邀请。

每人选一只不同的猫，由房主切地图、选模式、开局。「一起捣蛋」共享分数和清单。「竞速赛」各自计时和装睡，第一位真人冲线后其余玩家有 32 秒冲线。房主暂停时所有人一起暂停，访客打开菜单时对局继续。

## 四张地图

| 场地 | 一圈 | 经过的地方 | 找人、踩键盘 |
| --- | ---: | --- | --- |
| 上海 · 午夜公寓 | 55 m | 雨夜客厅、长廊，旁边还有琴房和日光房 | 卧室、书房 |
| 京都 · 日式住宅 | 60 m | 榻榻米和室、缘侧、中庭和玄关 | 寝室、书斋 |
| 波特兰 · 美式住宅 | 78 m | 开放厨房、家庭厅、游戏室与观景廊 | 主卧、工作间 |
| 学校 · 放学以后 | 97 m | 放学后的教室、储物柜走廊、体育馆和图书馆 | 医务室、电脑教室 |

![汤圆领跑公寓、年糕跃过和室、芝麻迎着晨光奔跑、煤球在学校追赶同伴](./演示/午夜猫车-四地剪影.jpg)

## 两种玩法

**竞速**　猫会自动沿路线转弯。你负责闪避、起跳、冲刺和抢位。第一次玩建议选午夜公寓，留意金色起跳提示。遇到快递箱也可以从旁边绕。冲刺消耗蓝色体力条，小鱼干能补体力。橙红色噪音条满时，每圈能触发一次短时加速。

冲线后还有一次检查。等装睡提示出现，按住装睡键，看到「装睡成功」再松开。装睡影响分数和星级，冲线名次不变。想拿五星，需要第一名、打翻至少 3 件物品，并成功装睡。首页齿轮里可以选择 1 至 3 圈和三档对手难度。

**自由探索**　可以随意进出房间，捣蛋清单的四个目标没有固定顺序，完成后还能继续玩。

- 打翻 5 件物品。试试挥爪打罐头，引发连环碰撞。其他猫自行撞倒的物品不会记到你头上。
- 在床边喵叫，或跳到床上叫醒主人。在学校，要去医务室找老师。
- 等人走近，按住装睡。主人弯腰伸手时还来得及逃开或喵叫打断。被手掌碰到会减 45 分并短暂减速，稍后能再试。
- 跳上电脑桌，踩到键盘，留意显示器上的变化。

还有些事情不写在清单上。跳上扫地机器人搭一程，在同伴身边喵叫听它回应，或用爪子拍遥控器打开电视。学校里可以打开投影。

## 操作

| 动作 | 键鼠 | 触屏 |
| --- | --- | --- |
| 竞速闪避 | A / D 或左右方向键 | 左下方按住并左右推 |
| 竞速冲刺、减速 | 按住 Shift、W 或 ↑ 冲刺，S 或 ↓ 减速 | 按冲刺，或把摇杆向上、向下推 |
| 自由移动 | WASD 或方向键，Shift 冲刺 | 拇指移动，推过摇杆外圈或按冲刺加速 |
| 自由视角 | 按住鼠标拖动，Q 回正 | 右手滑动，双击空白处回正 |
| 跳跃、挥爪、喵叫 | 空格、E、F | 右侧对应按钮 |
| 装睡 | 按住 C | 按住「装睡」 |
| 暂停和继续 | Esc 或 P | 右上角暂停按钮 |
| 3D 拍照 | G 打开，拖动旋转，滚轮变焦 | 暂停后选「拍照模式」，拖动旋转，双指缩放 |
| 本局回放 | 空格暂停，B 切换电影镜头，V 切换正面，H 净屏，Esc 退出 | 点回放工具条，点空白处隐藏或恢复工具条 |

**单人电影回放与拍照**　结算后可回放刚才的比赛，跳跃时会切入慢镜头。比赛、探索或回放期间都可以进入拍照模式，切换全身、特写、合影，调整焦距和背景虚化。按快门后可保存没有界面的 JPEG。拍照期间比赛计时停止，退出后仍处于暂停状态。回放记录只在这次结算期间保留，刷新或开始新局会清空。

## 流畅度和离线游玩

- 完整版用 WebGL 2。手机默认以均衡画质启动，运行中按设备负载自动调整分辨率和特效。手机发热或画面卡顿时，在齿轮里选择「流畅」。镜头晃动可关闭，房间灯光可切到「明亮」。
- 如果无法创建 WebGL 2，或显卡在首帧无法完成着色和绘制，完整版会尝试进入 Canvas 2D 俯视模式。也可以直接打开[独立轻量版](https://paraslee.github.io/midnight-zoomies/lite.html)，省去完整 3D 素材的下载。轻量版保留四张地图、竞速、探索、碰撞、计分和回放。金色脚圈标记你的猫。回放中 B 切换慢镜，V 切换远近。拍照模式仅在 3D 版提供。
- 声音在首次点击或按键后启用。单人游戏或房主切到后台时暂停。浏览器允许本地存储时，地图、偏好和按地图、难度、圈数区分的最佳时间保存在本机。清理浏览器数据可能清除记录。
- 离线时，将 [index.html](./index.html) 或 [lite.html](./lite.html) 下载到本地并用浏览器打开。GitHub 文件页右上角可下载原始文件。每个文件都能独立运行，游戏中无需请求远程素材。

## 构建和验证

使用 Node.js 22 验证。主要依赖包括 Three.js、cannon-es 和 Web Audio。压缩后的模型、贴图和音频已包含在仓库中。素材来源、许可与处理方式见 [CREDITS.md](./CREDITS.md) 和 [素材处理说明](./tools/assets/README.md)。

```sh
npm ci
npm start
```

打开 [本机开发版](http://127.0.0.1:4173/) 或 [本机轻量版](http://127.0.0.1:4173/lite.html)。开发服务器仅监听本机，改完源码后刷新即可。修改应写在 `src/` 中，根目录下的两个 HTML 由构建生成。

```sh
npm test
npm run build
npm run test:browser
npm run test:lan
npm run pack:lan
```

- `npm test` 检查赛道、探索任务、人物寻路、落脚、猫与物体接触、镜头遮挡、性能调节和回放一致性。
- `npm run test:browser` 重新构建，用本机 Chrome 打开断网的发行文件，检查整局竞速、触控、画质切换、图形设备恢复、照片导出和轻量版。截图保存在 `.shots/`。
- `npm run test:lan` 在本机端口验证四个独立客户端和两个独立 Chrome 的网页直连，包括二维码解码、输入同步、重连、换图和结算。可用 `BROWSER_ENGINE=mixed` 测试 Chrome、WebKit 和 Firefox 同房。另设 `RTC_ENGINE` 可单独试验直连访客的浏览器。
- `npm run pack:lan` 构建页面和 `lan.zip`。源码目录运行 `npm run lan` 可直接提供已构建的两个页面和房间服务，默认端口 4174。
- 还可安装 Playwright 的 WebKit 和 Firefox 运行同一套测试。触控由浏览器模拟，真机的散热和内存上限需要另行实测。

```sh
npx playwright-core install webkit firefox
BROWSER_ENGINE=webkit npm run test:browser
BROWSER_ENGINE=firefox npm run test:browser
BROWSER_ENGINE=mixed npm run test:lan
```

开发服务器运行时，可在另一个终端运行性能测试。默认在每张地图开始竞速后采样 10 秒，输出帧率、第 95 百分位帧耗时、超过 100 毫秒的帧数、画质档位以及 GPU 资源计数。档位从 0 到 2 依次为流畅、均衡、精细。`MAPS` 的编号从 0 开始，按上表排列。`CPU` 用 Chrome 的调试协议限制 CPU 速度，无法模拟手机的显卡、内存、散热或弱网。

```sh
npm run benchmark
TOUCH=1 CPU=4 MAPS=0,3 npm run benchmark
TOUCH=1 CYCLES=3 DURATION=6 BROWSER_ENGINE=webkit npm run benchmark
LITE=1 TOUCH=1 npm run benchmark
```

演示通过游戏正常输入和游戏内回放逐帧录制，声音来自同一套 Web Audio 混音。视频的 60 fps 是导出帧率。重新录制时保持开发服务器运行，准备好 Chrome 和支持 H.264、AAC 的 FFmpeg，在另一终端依次执行。可用环境变量 `FFMPEG` 指定可执行文件路径。

```sh
npm run record -- "演示/午夜猫车-实机演示.mp4"
MODE=free npm run record -- "演示/午夜猫车-自由探索.mp4"
MODE=film WIDTH=1600 npm run record -- "演示/午夜猫车-四地图实录.mp4"
MODE=social WIDTH=1600 npm run record -- "演示/午夜猫车-猫猫拳.mp4"
```

## 源码入口

| 内容 | 文件 |
| --- | --- |
| 平面布局和路线 | [maps](./src/maps/)、[level.js](./src/level.js) |
| 比赛、探索、追逐和碰撞 | [game.js](./src/game.js)、[contacts.js](./src/contacts.js)、[rigid.js](./src/rigid.js)、[curiosity.js](./src/curiosity.js)、[navigation.js](./src/navigation.js) |
| 挥爪、回击、击掌和叫阵 | [social.js](./src/social.js)、[impact.js](./src/impact.js)、[coats.js](./src/coats.js) |
| 联机、计分和开房工具 | [net](./src/net/)、[score.js](./src/score.js)、[lan.mjs](./tools/lan.mjs)、[pack-lan.mjs](./tools/pack-lan.mjs) |
| 动作、接触与表情 | [cat.js](./src/cat.js)、[gait.js](./src/gait.js)、[contactShadows.js](./src/contactShadows.js)、[stance.js](./src/stance.js)、[human.js](./src/human.js)、[expression.js](./src/expression.js) |
| 毛发、光影与场景 | [fur.js](./src/fur.js)、[graphics.js](./src/graphics.js)、[apartment.js](./src/apartment.js)、[interiors.js](./src/interiors.js)、[school.js](./src/school.js) |
| 帧率、视角、回放与照片 | [performance.js](./src/performance.js)、[director.js](./src/director.js)、[film.js](./src/film.js)、[photo.js](./src/photo.js)、[overhead.js](./src/overhead.js) |
| 主循环、操作、声音与界面 | [main.js](./src/main.js)、[input.js](./src/input.js)、[sound.js](./src/sound.js)、[ui.js](./src/ui.js)、[style.css](./src/style.css) |

GitHub Pages 从 `gh-pages` 分支根目录发布。将已验证的代码和资源提交到 `main` 后，把同一次构建的 `index.html`、`lite.html` 和 `lan.zip` 同步到 `gh-pages`，保留 `.nojekyll`。
