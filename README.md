# 午夜猫车 · Midnight Zoomies 4.0

开局离橘猫只有一爪远。按住 **E** 连拍，按住 **F** 喊「老吴」。看见脚下亮起红扇形，按 **C** 闪开，马上再按 **E** 还它三爪。

**[上擂台](https://paraslee.github.io/midnight-zoomies/)**　·　[流畅画质](https://paraslee.github.io/midnight-zoomies/?quality=low)　·　[轻量俯视版](https://paraslee.github.io/midnight-zoomies/lite.html)　·　[局域网开房包](https://paraslee.github.io/midnight-zoomies/lan.zip)

[![汤圆连喊老吴，朝炸毛的年糕挥爪。皮蛋和泡芙正在观战。](./演示/午夜猫车-擂台.jpg)](https://paraslee.github.io/midnight-zoomies/)

[横屏实录 · 40 秒](./演示/午夜猫车-老吴擂台.mp4)　·　[手机竖屏实录 · 21 秒](./演示/午夜猫车-竖屏实录.mp4)

## 先打一架

首页点「猫咪大乱斗」直接开打，或点「单挑」只留一名对手。擂台上只有猫。手机横竖屏都能玩，左手推摇杆，右手按住「挥爪」，点「闪避」躲开攻击。单人随时开局，同一 Wi-Fi 可约 1 到 3 位朋友[联机](#好友联机)。

- **普通对战**每只猫 100 点生命，先击倒 3 次就赢。75 秒内无人达标，优先比较击倒数，再比较伤害和剩余生命。被打趴后约 2.2 秒在场边爬起来，有短暂保护。
- **对掌与反击**要求爪子真的接触。两只爪迎面相撞会弹开。抓住对手落爪前的时机闪避，加 28 怒气，马上挥爪可以使出三连拍。对方仍能躲开或格挡。长按连打会消耗体力。
- **怒气**来自叫阵、命中和挨打。攒到 100 后，下一次普通挥爪命中变成重击，基础伤害 42。叫阵会引来回嘴，也会招来围攻。
- **炸毛**会改变耳朵、拱背、尾巴和毛发。达到 80 点后，下次受击消耗部分炸毛值，减伤 28%。无毛猫靠姿态表达紧张。
- **约战**可以在普通单人对战结算后发起。点「战绩卡」保存带二维码的图片、复制挑战链接，支持系统分享的设备还能点「邀人接招」。好友用相同猫、场地、难度和对手挑战你的击倒数，满 3 次则比用时。链接只记录这局的配置和目标，不含联机邀请码、账号或个人存档。战绩仅供好友挑战，没有服务器排行榜。
- **再战**可以看慢镜回放、换场地，或从乱斗结算直接约排名最高的对手单挑。普通单人对战暂停后也能改选对手。

### 接招

这两张战绩卡由[自动操作脚本](./tools/brawl.mjs)在游戏内打出。点链接或扫图片上的二维码，试试用同一阵容更快拿下 3 次击倒。

| 对局 | 同场挑战 | 扫码图 |
| --- | --- | --- |
| 墨宝对花卷 | [金眼黑猫单挑长毛三花 · 14.08 秒](https://paraslee.github.io/midnight-zoomies/?fight=4.1.0.4.1.0.5.3.1268) | [墨宝的战绩卡](./演示/墨宝对花卷-挑战卡.jpg) |
| 皮蛋对泡芙、墨宝、花卷 | [无毛猫打四猫乱斗 · 16.91 秒](https://paraslee.github.io/midnight-zoomies/?fight=4.0.0.2.1.0.3.3.1522) | [皮蛋的战绩卡](./演示/皮蛋大乱斗-挑战卡.jpg) |

## 四张地图，四种打法

点首页地图缩略图换场地。竞速和探索共用完整房间，擂台选取其中一块空地。

| 场地 | 擂台规则 | 探索清单 | 竞速一圈 |
| --- | --- | --- | ---: |
| 上海 · 午夜公寓 | **霓虹追光**，踩中游走的红点加 38 怒气 | 扑激光笔红点、引来猫咪回嘴、拍遥控器开电视、打翻东西 | 55 m |
| 京都 · 日式住宅 | **花见争席**，把对手挤出花圈，独占时持续回血 | 抢人投出的零食、碰翻茶具、和猫击掌、踩键盘 | 60 m |
| 波特兰 · 美式住宅 | **扫地机暴走**，跳上扫地机蓄满怒气，正面撞上会被弹飞 | 把球拍回去、搭扫地机、拍中同伴、找小鱼干 | 78 m |
| 学校 · 放学以后 | **下课躲避球**，挥爪把球弹向对手，命中算你的 | 听体育老师哨声做动作、打开投影、打翻文具、招呼同学接话 | 97 m |

**猫王巡回赛**从当前地图出发，四站各打一位不同的对手。前三站限时 40 秒，先拿 1 次击倒。决赛限时 60 秒，先拿 2 次。每赢一站从三个绝招里挑一个带到下一站，半决赛和决赛对手也有绝招。每只猫独立保存进度，失利可以重试。绝招只在本轮单人巡回赛生效。

- 想靠喊声赢，首胜就选「大嗓门」。每喊 3 声震开 1.6 米内的对手，再配「千斤坠」落地补一击。
- 想打反手，试试「借力打力」和「猫薄荷」。完美闪避回血并蓄满怒气，重击命中再回血。
- 还可以用「铁头功」正面冲撞，或用「咸鱼翻身」保住最后 32 点生命。

## 选猫和换声音

[汤圆 · 奶牛猫](https://paraslee.github.io/midnight-zoomies/?cat=汤圆)　·　[年糕 · 橘猫](https://paraslee.github.io/midnight-zoomies/?cat=年糕)　·　[皮蛋 · 斯芬克斯无毛猫](https://paraslee.github.io/midnight-zoomies/?cat=皮蛋)　·　[泡芙 · 德文卷毛猫](https://paraslee.github.io/midnight-zoomies/?cat=泡芙)　·　[墨宝 · 金眼黑猫](https://paraslee.github.io/midnight-zoomies/?cat=墨宝)　·　[花卷 · 长毛三花](https://paraslee.github.io/midnight-zoomies/?cat=花卷)

六只猫的体型、毛发、声音和电脑对手的出招习惯各有区别。**每只可选 96 段声音**，包括 42 句中文和共享的 54 段真猫录音。六套中文配音共 252 段，整个音库合计 306 段。中文用离线语音合成和猫声处理，素材与参考见 [CREDITS.md](./CREDITS.md)。

- 短按 **F** 或点「叫阵」按轮换播放。前两次分别喊「老吴」和「内个」，一轮内不会抽到同一段两次。
- 按住 **F** 或「叫阵」，首句后开始连续喊「老吴」。按住 **R** 或「内个」连续喊另一组。猫嘴、声音和气泡共用同一段的时间和文字。
- 按 **V**，或在首页、暂停菜单打开「猫语库」。切到老吴、内个、叫阵、接话、奶声、撒娇、颤音、哈气，点一句试听。点「装备」固定短按时的声音，点「轮换」恢复。

## 探索与竞速

**探索**随意进出各个房间。点清单的一项，按方向和距离提示找目标，再点取消。完成四项后可以继续玩。靠近人叫一声，试试加入当地活动。靠近猫叫阵，等它举爪再挥爪就能击掌。轻轻蹭过人和被脚步吓到时，猫的反应也不一样。

**竞速**自动沿赛道转弯，你负责抢位、闪避、跳跃和冲刺。小鱼干补体力，噪音条满后每圈能加速一次。默认冲线即结算，单圈拿五星需要夺冠、打翻至少 3 件物品，碰撞失误少于 2 次。首页齿轮里可以选择 1 到 3 圈和三档对手难度。

想玩旧版叫醒主人、追逐和装睡，进首页齿轮开启「经典追逐 · 竞速与探索」。默认关闭，擂台和巡回赛始终没有人。

## 好友联机

**电脑开房，手机扫码**　适合多人、混用浏览器或网页直连失败时。只需要一台电脑运行本地服务。

1. 在电脑[下载开房包](https://paraslee.github.io/midnight-zoomies/lan.zip)，完整解压。电脑需安装 [Node.js](https://nodejs.org/zh-cn/download)，推荐 22 或更新版。开房包已包含游戏和服务代码，无需安装项目依赖。
2. 双击 `Start-Mac.command` 或 `Start-Windows.cmd`。也可在解压后的目录执行 `node tools/lan.mjs`。保持终端开启，电脑和手机连到同一可信 Wi-Fi。
3. 在本机打开服务显示的地址，点「联机 → 创建房间 → 邀请好友」。朋友用手机相机扫房间二维码。邀请页可切换到轻量版，3D 和俯视版可以混玩。
4. 电脑有多个网络地址时，点「切换网络地址」选 Wi-Fi 对应的地址。扫不到码时，在朋友的设备上打开终端显示的 Wi-Fi 地址，点「联机 → 加入房间」，输入六位房间号。房间号仅在这台电脑提供的页面上有效。确认没有连到隔离设备的访客网络。
5. 访客短暂掉线后会尝试重连，服务会保留座位约 30 秒。访客可在原标签页刷新重连。房主刷新将回到大厅，进行中的比赛会结束。结束后按 Ctrl+C 停止服务。

**直接用网页开房**　双方推荐使用 Chrome，无需开房包。同一网络内交换一次邀请和回执。

1. 房主打开[游戏](https://paraslee.github.io/midnight-zoomies/)，点「联机 → 创建房间 → 邀请好友」。也可以直接给朋友发轻量版邀请。
2. 朋友打开邀请链接，或在「加入房间」扫码、粘贴邀请，点「生成回执」。
3. 房主扫回执二维码，或粘贴回执后点「连接」。每位新朋友需要一份新邀请。游戏只在主动扫码时请求相机权限，可全程复制文字完成连接。
4. 保持页面开启。网页直连使用 WebRTC 数据通道，不依赖公网中继。部分浏览器或路由器会限制局域网地址发现，连不上时请用上面的电脑开房方式。直连断开后需要重新邀请。

每人选一只不同的猫，由房主切地图、选模式和开局。单挑只容纳两人，加入第三位会切换到乱斗。四猫乱斗空位由电脑补齐。探索共享分数和清单。竞速各自计时，第一位真人冲线后其他玩家还有 32 秒冲线。房主暂停会暂停全局，访客打开菜单时对局继续。各设备请使用同一版本。

## 操作

| 动作 | 键鼠 | 触屏 |
| --- | --- | --- |
| 擂台、探索移动 | WASD 或方向键，Shift 冲刺 | 左手推摇杆，推过外圈或按冲刺加速 |
| 挥爪、跳跃 | E 可长按，空格跳 | 挥爪可长按，点跳跃 |
| 擂台闪避 | C，配方向键选方向 | 点闪避，配合摇杆选方向 |
| 叫阵、内个、换声音 | F、R、V | 叫阵、内个、暂停后选猫语库 |
| 探索视角、趴下 | 鼠标拖动，Q 回正，按住 C 趴下 | 右手滑动，双击空白处回正，按住趴下 |
| 竞速横移 | A / D 或左右方向键 | 左下方按住并左右推 |
| 竞速冲刺、减速 | 按住 Shift、W 或 ↑ 冲刺，S 或 ↓ 减速 | 按冲刺，或把摇杆向上、向下推 |
| 暂停和继续 | Esc 或 P | 右上角暂停按钮 |
| 3D 拍照 | G 打开，拖动旋转，滚轮变焦 | 暂停后选「拍照模式」，拖动旋转，双指缩放 |
| 本局回放 | 空格暂停，B 切换电影镜头，V 切换正面，H 净屏，Esc 退出 | 点回放工具条，点空白处隐藏或恢复工具条 |

**单人回放与拍照**　擂台和竞速结算后可回放刚才的比赛。抓拍时可以切换全身、特写、合影，调整焦距和背景虚化，保存没有界面的 JPEG。拍照期间比赛计时停止。回放只保留到刷新或开始新局。

## 流畅度和离线游玩

- 完整版用 WebGL 2。手机默认以均衡画质启动，运行中按设备负载自动调整分辨率和特效。手机发热或画面卡顿时，在齿轮里选择「流畅」。镜头晃动可关闭，房间灯光可切到「明亮」。
- 如果无法创建 WebGL 2，或显卡在首帧无法完成着色和绘制，完整版会尝试进入 Canvas 2D 俯视模式。也可以直接打开[独立轻量版](https://paraslee.github.io/midnight-zoomies/lite.html)，省去完整 3D 素材的下载。轻量版保留四张地图、乱斗、单挑、巡回赛、竞速、探索、联机、语音和回放。金色脚圈标记你的猫。回放中 B 切换慢镜，V 切换远近。拍照模式仅在 3D 版提供。
- 声音在首次点击或按键后启用。单人游戏或房主切到后台时暂停。浏览器允许本地存储时，地图、偏好、每只猫的战绩、巡回赛进度和按地图、难度、圈数区分的最佳时间保存在本机。清理浏览器数据可能清除记录。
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

- `npm test` 检查攻击距离、反击与防御、擂台机制、巡回赛进度、语音、赛道、探索清单、人物寻路、落脚、猫与物体接触、镜头遮挡和回放一致性。
- `npm run test:browser` 重新构建，用本机 Chrome 打开断网的发行文件，检查擂台结算、回放、战绩卡二维码、语音区域与气泡、巡回赛续关、整局竞速、触控、画质切换、图形设备恢复、照片导出和轻量版。截图保存在 `.shots/`。
- `npm run test:lan` 在本机端口验证四人房间服务、双人和四人网页直连，包括二维码解码、输入同步、重连、换图、战斗结算和再战。可用 `BROWSER_ENGINE=mixed` 测试 Chrome、WebKit 和 Firefox 同房。另设 `RTC_ENGINE` 可单独试验直连访客的浏览器。
- `npm run pack:lan` 构建页面和 `lan.zip`。源码目录运行 `npm run lan` 可直接提供已构建的两个页面和房间服务，默认端口 4174。
- 还可安装 Playwright 的 WebKit 和 Firefox 运行同一套测试。触控由浏览器模拟，真机的散热和内存上限需要另行实测。

```sh
npx playwright-core install webkit firefox
BROWSER_ENGINE=webkit npm run test:browser
BROWSER_ENGINE=firefox npm run test:browser
BROWSER_ENGINE=mixed npm run test:lan
```

开发服务器运行时，可在另一个终端运行性能测试。默认在每张地图开始乱斗后采样 10 秒，设置 `MODE=duel` 或 `MODE=race` 可改为单挑或竞速，输出帧率、第 95 百分位帧耗时、超过 100 毫秒的帧数、画质档位以及 GPU 资源计数。档位从 0 到 2 依次为流畅、均衡、精细。`MAPS` 的编号从 0 开始，按上表排列。`CPU` 用 Chrome 的调试协议限制 CPU 速度，无法模拟手机的显卡、内存、散热或弱网。

```sh
npm run benchmark
TOUCH=1 CPU=4 MAPS=0,3 npm run benchmark
TOUCH=1 CYCLES=3 DURATION=6 BROWSER_ENGINE=webkit npm run benchmark
LITE=1 TOUCH=1 npm run benchmark
```

演示通过游戏正常输入和游戏内回放逐帧录制，声音来自同一套 Web Audio 混音。横屏每秒 60 帧、竖屏每秒 30 帧为导出帧率。重新录制时保持开发服务器运行，准备好 Chrome 和支持 H.264、AAC 的 FFmpeg，在另一终端依次执行。可用环境变量 `FFMPEG` 指定可执行文件路径。

```sh
MODE=arena WIDTH=1600 FPS=60 npm run record -- "演示/午夜猫车-老吴擂台.mp4"
MODE=arena PORTRAIT=1 WIDTH=720 FPS=30 npm run record -- "演示/午夜猫车-竖屏实录.mp4"
```

## 源码入口

| 内容 | 文件 |
| --- | --- |
| 擂台、闪避与回放镜头 | [battle.js](./src/battle.js)、[arena.js](./src/arena.js)、[ringside.js](./src/ringside.js)、[match-ui.js](./src/match-ui.js) |
| 巡回赛、战绩卡与好友挑战 | [tour.js](./src/tour.js)、[tour-ui.js](./src/tour-ui.js)、[challenge.js](./src/challenge.js)、[scorecard.js](./src/scorecard.js) |
| 语音与配乐 | [voices.js](./src/voices.js)、[speech.js](./src/speech.js)、[voice-ui.js](./src/voice-ui.js)、[arena-music.js](./src/arena-music.js) |
| 探索活动和清单指引 | [outing.js](./src/outing.js)、[guide.js](./src/guide.js) |
| 平面布局和路线 | [maps](./src/maps/)、[level.js](./src/level.js) |
| 比赛、探索、追逐和碰撞 | [game.js](./src/game.js)、[contacts.js](./src/contacts.js)、[rigid.js](./src/rigid.js)、[curiosity.js](./src/curiosity.js)、[navigation.js](./src/navigation.js) |
| 挥爪、回击、击掌和叫阵 | [social.js](./src/social.js)、[impact.js](./src/impact.js)、[coats.js](./src/coats.js) |
| 联机、计分和开房工具 | [net](./src/net/)、[score.js](./src/score.js)、[lan.mjs](./tools/lan.mjs)、[pack-lan.mjs](./tools/pack-lan.mjs) |
| 动作、接触与表情 | [cat.js](./src/cat.js)、[gait.js](./src/gait.js)、[contactShadows.js](./src/contactShadows.js)、[stance.js](./src/stance.js)、[human.js](./src/human.js)、[expression.js](./src/expression.js) |
| 毛发、光影与场景 | [breed.js](./src/breed.js)、[fur.js](./src/fur.js)、[graphics.js](./src/graphics.js)、[apartment.js](./src/apartment.js)、[interiors.js](./src/interiors.js)、[school.js](./src/school.js) |
| 帧率、视角、回放与照片 | [performance.js](./src/performance.js)、[director.js](./src/director.js)、[film.js](./src/film.js)、[photo.js](./src/photo.js)、[overhead.js](./src/overhead.js) |
| 主循环、操作、声音与界面 | [main.js](./src/main.js)、[input.js](./src/input.js)、[sound.js](./src/sound.js)、[ui.js](./src/ui.js)、[style.css](./src/style.css) |

GitHub Pages 从 `gh-pages` 分支根目录发布。将已验证的代码和资源提交到 `main` 后，把同一次构建的 `index.html`、`lite.html` 和 `lan.zip` 同步到 `gh-pages`，并将 `演示/午夜猫车-擂台.jpg` 发布为 `arena-v4.jpg` 供链接预览，保留 `.nojekyll`。
