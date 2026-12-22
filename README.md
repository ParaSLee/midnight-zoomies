# 午夜猫车 · Midnight Zoomies 5.0

选一只猫，点 **单挑** 试试猫猫拳。近身按住 **E** 会站起来左右连拍，朝对手推方向再按住 **E**，就有机会抱住它，翻身用后腿连蹬。

**[上擂台](https://paraslee.github.io/midnight-zoomies/)**　·　[流畅画质](https://paraslee.github.io/midnight-zoomies/?quality=low)　·　[轻量俯视版](https://paraslee.github.io/midnight-zoomies/lite.html)　·　[局域网开房包](https://paraslee.github.io/midnight-zoomies/lan.zip)

[![汤圆站起连拍，年糕炸毛防御。](./演示/午夜猫车-擂台.jpg)](https://paraslee.github.io/midnight-zoomies/)

[横屏实录](./演示/午夜猫车-飞扑连蹬.mp4)　·　[手机竖屏实录](./演示/午夜猫车-竖屏实录.mp4)　·　[听猫叫、长嚎和哈气](./演示/猫声试听.mp3)

## 先打一架

首页点「猫咪大乱斗」打四猫混战，或者点「单挑」只留一名对手。擂台上只有猫。手机横竖屏都能玩，左手推摇杆，右手用「攻击」「闪避」「猫叫」。同一 Wi-Fi 可约 1 到 3 位朋友[联机](#好友联机)。

| 想做的动作 | 攻击键用 E 或手机上的「攻击」 |
| --- | --- |
| 挥爪 | 贴身点一下 |
| 站立连拍 | 靠近后松开方向，按住攻击。第一爪后起身，左右爪分别判定。持续长按会交替尝试站拍与抱蹬 |
| 抱住连蹬 | 贴身朝对手推方向并按住攻击。抓住后翻身连蹬三次，对方可用闪避挣脱，旁边的猫也能打断 |
| 飞扑 | 稍稍拉开距离，面朝对手点攻击。起跳后方向固定，可以侧闪躲开 |
| 闪避反击 | 红扇形出现时，在攻击落下前按 C 或「闪避」，再立刻攻击 |

- **普通对战**每只猫 100 点生命，先击倒 3 次就赢。75 秒内无人达标，优先比较击倒数，再比较伤害和剩余生命。被打趴后约 2.2 秒在场边爬起来，有短暂保护。
- **对掌与反击**要求爪子真的接触。两只爪迎面相撞会弹开。抓住对手落爪前的时机闪避，加 28 怒气，马上挥爪可以使出三连拍。对方仍能躲开或格挡。长按连打会消耗体力。
- **怒气**来自对峙时发声、命中和挨打。攒到 100 后，下一次普通挥爪命中变成重击，基础伤害 42。
- **炸毛**会改变耳朵、拱背、尾巴和毛发。达到 80 点后，下次受击消耗部分炸毛值，减伤 28%。无毛猫靠姿态表达紧张。
- **约战**可以在普通单人对战结算后发起。点「战绩卡」保存带二维码的图片、复制挑战链接，支持系统分享的设备还能点「邀人接招」。好友用相同猫、场地、难度和对手挑战你的击倒数，满 3 次则比用时。链接只记录这局的配置和目标，不含联机邀请码、账号或个人存档。战绩仅供好友挑战，没有服务器排行榜。
- **再战**可以看慢镜回放、换场地，或从乱斗结算直接约排名最高的对手单挑。普通单人对战暂停后也能改选对手。

### 接招

这两张战绩卡由[自动操作脚本](./tools/brawl.mjs)在游戏内打出。点链接或扫图片上的二维码，试试用同一阵容更快拿下 3 次击倒。

| 对局 | 同场挑战 | 扫码图 |
| --- | --- | --- |
| 墨宝对花卷 | [金眼黑猫单挑长毛三花 · 17.11 秒](https://paraslee.github.io/midnight-zoomies/?fight=4.1.0.4.1.0.5.3.1540) | [墨宝的战绩卡](./演示/墨宝对花卷-挑战卡.jpg) |
| 皮蛋对泡芙、墨宝、花卷 | [无毛猫打四猫乱斗 · 7.97 秒](https://paraslee.github.io/midnight-zoomies/?fight=4.0.0.2.1.0.3.3.718) | [皮蛋的战绩卡](./演示/皮蛋大乱斗-挑战卡.jpg) |

## 四张地图，四种打法

点首页地图缩略图换场地。竞速和探索共用完整房间，擂台选取其中一块空地。

| 场地 | 擂台规则 | 探索清单 | 竞速一圈 |
| --- | --- | --- | ---: |
| 上海 · 午夜公寓 | **霓虹追光**，踩中游走的红点加 38 怒气 | 扑激光笔红点、吸引猫咪转头、拍遥控器开电视、打翻东西 | 55 m |
| 京都 · 日式住宅 | **花见争席**，把对手挤出花圈，独占时持续回血 | 抢人投出的零食、碰翻茶具、和猫击掌、踩键盘 | 60 m |
| 波特兰 · 美式住宅 | **扫地机暴走**，跳上扫地机蓄满怒气，正面撞上会被弹飞 | 把球拍回去、搭扫地机、拍中同伴、找小鱼干 | 78 m |
| 学校 · 放学以后 | **下课躲避球**，挥爪把球弹向对手，命中算你的 | 听体育老师哨声做动作、打开投影、打翻文具、吸引同伴集合 | 97 m |

**猫王巡回赛**从当前地图出发，四站各打一位不同的对手。前三站限时 40 秒，先拿 1 次击倒。决赛限时 60 秒，先拿 2 次。每赢一站从三个绝招里挑一个带到下一站，半决赛和决赛对手也有绝招。每只猫独立保存进度，失利可以重试。绝招只在本轮单人巡回赛生效。

- 想靠猫叫赢，首胜就选「大嗓门」。每叫 3 声震开 1.6 米内的对手，再配「千斤坠」落地补一击。
- 想打反手，试试「借力打力」和「猫薄荷」。完美闪避回血并蓄满怒气，重击命中再回血。
- 还可以用「铁头功」正面冲撞，或用「咸鱼翻身」保住最后 32 点生命。

## 选猫与发声

[汤圆 · 奶牛猫](https://paraslee.github.io/midnight-zoomies/?cat=汤圆)　·　[年糕 · 橘猫](https://paraslee.github.io/midnight-zoomies/?cat=年糕)　·　[皮蛋 · 斯芬克斯无毛猫](https://paraslee.github.io/midnight-zoomies/?cat=皮蛋)　·　[泡芙 · 德文卷毛猫](https://paraslee.github.io/midnight-zoomies/?cat=泡芙)　·　[墨宝 · 金眼黑猫](https://paraslee.github.io/midnight-zoomies/?cat=墨宝)　·　[花卷 · 长毛三花](https://paraslee.github.io/midnight-zoomies/?cat=花卷)

六只猫的体型、毛发、声音和出招习惯各有区别。猫声库收录 **96 段真猫声音**，包括 84 段录音切片和 12 段利用真猫长嚎、鼻音重剪的对峙声。[查看录音来源和制作方法](./CREDITS.md#猫声录音)。

- **只用 F 或「猫叫」**。轻点叫一声，按住自动续叫。每声会完整播完，换气后才接受下一次，连点不会打断或排队。
- **平时**会轻叫、颤鸣，趴着或被抚摸时会呼噜。路过其他猫时不会自动切到战斗音。
- **打架或持续面对面对峙**会切换到长嚎、急促鼻音、哈气和低吼，受伤和炸毛也会影响选择。猫嘴跟着录音张合，没有人声对白、文字气泡或轮流接话。

## 探索与竞速

**探索**随意进出各个房间。点清单的一项，按方向和距离提示找目标，再点取消。完成四项后可以继续玩。靠近人叫一声，试试加入当地活动。在猫身边叫一声，等它举爪再挥爪就能击掌。轻轻蹭过人和被脚步吓到时，猫的反应也不一样。

**竞速**自动沿赛道转弯，你负责抢位、闪避、跳跃和冲刺。小鱼干补体力，噪音条满后每圈能加速一次。默认冲线即结算，单圈拿五星需要夺冠、打翻至少 3 件物品，碰撞失误少于 2 次。首页齿轮里可以选择 1 到 3 圈和三档对手难度。

想玩旧版叫醒主人、追逐和装睡，进首页齿轮开启「经典追逐 · 竞速与探索」。默认关闭，擂台和巡回赛始终没有人。

## 好友联机

**直接用网页开房**

1. 房主打开[游戏](https://paraslee.github.io/midnight-zoomies/)，点「联机 → 创建房间」。大厅立刻显示一个二维码和六位房间号。
2. 好友扫同一张码、打开邀请链接，或者在「加入房间」输入六位数字。入座后各选一只猫，房主点「开始游戏」。不需要回传二维码或手动确认。
3. 手机可以用系统相机扫码。用「邀请好友」可放大二维码、复制链接或换成轻量版邀请。仅主动使用内置扫码时需要相机权限。

网页房间建立时需要联网。[PeerJS](https://peerjs.com/server/cloud) 交换连接信息，[Cloudflare STUN](https://developers.cloudflare.com/realtime/turn/) 协助发现网络地址。游戏数据走设备间 WebRTC，无 TURN 中继。建立连接时，信令、地址发现服务及对手可能获得网络地址。只把房间号发给认识的人。已入座的好友在信令临时中断时可以继续对战。直连断开后需重新加入。

**电脑开房，手机扫码**　适合没有外网、浏览器限制直连或网页开房失败时。只需要一台电脑运行本地服务。

1. 在电脑[下载开房包](https://paraslee.github.io/midnight-zoomies/lan.zip)，完整解压。电脑需安装 [Node.js](https://nodejs.org/zh-cn/download)，推荐 22 或更新版。开房包已包含游戏和服务代码，无需安装项目依赖。
2. 双击 `Start-Mac.command` 或 `Start-Windows.cmd`。也可在解压后的目录执行 `node tools/lan.mjs`。保持终端开启，电脑和手机连到同一可信 Wi-Fi。
3. 在本机打开服务显示的地址，点「联机 → 创建房间」。朋友用手机相机扫房间二维码。邀请页可切换到轻量版，3D 和俯视版可以混玩。
4. 电脑有多个网络地址时，点「切换网络地址」选 Wi-Fi 对应的地址。扫不到码时，在朋友的设备上打开终端显示的 Wi-Fi 地址，点「联机 → 加入房间」，输入六位房间号。房间号仅在这台电脑提供的页面上有效。确认没有连到隔离设备的访客网络。
5. 访客短暂掉线后会尝试重连，服务会保留座位约 30 秒。访客可在原标签页刷新重连。房主刷新将回到大厅，进行中的比赛会结束。结束后按 Ctrl+C 停止服务。

每人选一只不同的猫，由房主切地图、选模式和开局。单挑只容纳两人，加入第三位会切换到乱斗。四猫乱斗空位由电脑补齐。探索共享分数和清单。竞速各自计时，第一位真人冲线后其他玩家还有 32 秒冲线。房主暂停会暂停全局，访客打开菜单时对局继续。各设备请使用同一版本。

## 操作

| 动作 | 键鼠 | 触屏 |
| --- | --- | --- |
| 擂台、探索移动 | WASD 或方向键，Shift 冲刺 | 左手推摇杆，推到外圈冲刺 |
| 攻击、跳跃 | E 攻击，空格跳 | 擂台按攻击，在右侧空白处向上划跳跃。探索和竞速按挥爪或跳跃 |
| 擂台闪避、挣脱 | C，配方向键选方向 | 点闪避，配摇杆选方向。被抱住时按钮变成「挣脱」 |
| 猫叫 | F，可按住 | 点按或按住猫叫 |
| 探索视角、趴下 | 鼠标拖动，Q 回正，按住 C 趴下 | 右手滑动，双击空白处回正，按住趴下 |
| 竞速横移 | A / D 或左右方向键 | 左下方按住并左右推 |
| 竞速冲刺、减速 | 按住 Shift、W 或 ↑ 冲刺，S 或 ↓ 减速 | 按冲刺，或把摇杆向上、向下推 |
| 暂停和继续 | Esc 或 P | 右上角暂停按钮 |
| 3D 拍照 | G 打开，拖动旋转，滚轮变焦 | 暂停后选「拍照模式」，拖动旋转，双指缩放 |
| 本局回放 | 空格暂停，B 切换电影镜头，V 切换正面，H 净屏，Esc 退出 | 点回放工具条，点空白处隐藏或恢复工具条 |

**单人回放与拍照**　擂台和竞速结算后可回放刚才的比赛。抓拍时可以切换全身、特写、合影，调整焦距和背景虚化，保存没有界面的 JPEG。拍照期间比赛计时停止。回放只保留到刷新或开始新局。

## 流畅度和离线游玩

- 网页先显示可操作的选猫、选地图和模式菜单。对战按需加载模型，纹理逐步升级。探索和竞速再载入近景摆件。开房、扫码和猫声各自按需加载。局域网包也使用同一套资源和缓存策略。
- 完整版用 WebGL 2。手机默认以均衡画质启动，运行中按设备负载自动调整分辨率和特效。手机发热或画面卡顿时，在齿轮里选择「流畅」。镜头晃动可关闭，房间灯光可切到「明亮」。
- 如果无法创建 WebGL 2，或显卡在首帧无法完成着色和绘制，完整版会尝试进入 Canvas 2D 俯视模式。也可以直接打开[独立轻量版](https://paraslee.github.io/midnight-zoomies/lite.html)，省去完整 3D 素材的下载。轻量版保留四张地图、乱斗、单挑、巡回赛、竞速、探索、联机、语音和回放。金色脚圈标记你的猫。回放中 B 切换慢镜，V 切换远近。拍照模式仅在 3D 版提供。
- 声音在首次点击或按键后启用。单人游戏或房主切到后台时暂停。浏览器允许本地存储时，地图、偏好、每只猫的战绩、巡回赛进度和按地图、难度、圈数区分的最佳时间保存在本机。清理浏览器数据可能清除记录。
- 离线时，将 [index.html](./index.html) 或 [lite.html](./lite.html) 下载到本地并用浏览器打开。GitHub 文件页右上角可下载原始文件。每个文件都能独立运行，单人游戏无需请求远程素材。

### 网页首次加载实测

同一台 Mac 上的 Chrome 159，网络限速为 4 Mbps，延迟 60 毫秒。本地静态服务器对文本启用 gzip。每个版本独立新建五个浏览器上下文，取中位数。第一个计时从打开网址到可以点选菜单，第二个从打开网址到点「猫咪大乱斗」并绘制首场战斗。传输量截至战斗首帧，后续高清材质和其他模式按需下载。

| 版本 | 菜单可操作 | 首场对战 | 进入对战时累计传输量 |
| --- | ---: | ---: | ---: |
| 4.0 完整版 | 18.584 秒 | 18.704 秒 | 8,916 KB |
| 5.0 完整版 | 0.138 秒 | 2.639 秒 | 984 KB |
| 5.0 轻量版 | 0.141 秒 | 1.877 秒 | 783 KB |

同一环境下，5.0 完整版复访进入战斗的中位数为 0.672 秒。公网连接、设备算力和缓存状态都会影响实际用时。测试脚本见 [load-test.mjs](./tools/load-test.mjs)。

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
npm run test:site
npm run release
```

- `npm test` 检查攻击距离、反击与防御、擂台机制、巡回赛进度、语音、赛道、探索清单、人物寻路、落脚、猫与物体接触、镜头遮挡和回放一致性。
- `npm run test:browser` 重新构建，用本机 Chrome 打开断网的发行文件，检查擂台结算、回放、战绩卡二维码、猫声播放时序与打断保护、巡回赛续关、整局竞速、触控、画质切换、图形设备恢复、照片导出和轻量版。截图保存在 `.shots/`。
- `npm run test:lan` 验证局域网服务和双人、四人网页直连。网页直连用例会连接公网信令服务。可用 `BROWSER_ENGINE=mixed` 混测局域网，用 `RTC_ENGINE=webkit` 或 `RTC_ENGINE=firefox` 切换网页房间的第二端。设置 `ROOM_SITE=https://paraslee.github.io/midnight-zoomies/` 可以让双人直连用例在正式站点运行。
- `npm run test:site` 验证 Pages 构建、首屏操作、移动端、延迟加载和 96 段录音的解码结果。`RUNS=5 WARM=1 node tools/load-test.mjs .shots/site` 以 Chrome 模拟 4 Mbps、60 毫秒延迟，记录菜单可操作和首局绘制时间。加 `LITE=1` 测俯视版。
- `npm run lan` 生成分包游戏并开启局域网服务，默认端口 4174。`npm run pack:lan` 只生成网页资源与 `lan.zip`。`npm run release` 另生成离线版和 Pages 发布目录。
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

演示通过游戏正常输入和游戏内回放逐帧录制，声音来自同一套 Web Audio 混音。横屏与竖屏每秒 60 帧为导出帧率。重新录制时保持开发服务器运行，准备好 Chrome 和支持 H.264、AAC 的 FFmpeg，在另一终端依次执行。可用环境变量 `FFMPEG` 指定可执行文件路径。

```sh
MODE=arena WIDTH=1600 FPS=60 npm run record -- "演示/午夜猫车-飞扑连蹬.mp4"
MODE=arena PORTRAIT=1 WIDTH=900 FPS=60 npm run record -- "演示/午夜猫车-竖屏实录.mp4"
```

## 源码入口

| 内容 | 文件 |
| --- | --- |
| 擂台、闪避与回放镜头 | [moves.js](./src/moves.js)、[battle.js](./src/battle.js)、[arena.js](./src/arena.js)、[ringside.js](./src/ringside.js)、[match-ui.js](./src/match-ui.js) |
| 巡回赛、战绩卡与好友挑战 | [tour.js](./src/tour.js)、[tour-ui.js](./src/tour-ui.js)、[challenge.js](./src/challenge.js)、[scorecard.js](./src/scorecard.js) |
| 猫声与配乐 | [voices.js](./src/voices.js)、[speech.js](./src/speech.js)、[arena-music.js](./src/arena-music.js) |
| 探索活动和清单指引 | [outing.js](./src/outing.js)、[guide.js](./src/guide.js) |
| 平面布局和路线 | [maps](./src/maps/)、[level.js](./src/level.js) |
| 比赛、探索、追逐和碰撞 | [game.js](./src/game.js)、[contacts.js](./src/contacts.js)、[rigid.js](./src/rigid.js)、[curiosity.js](./src/curiosity.js)、[navigation.js](./src/navigation.js) |
| 挥爪、回击、击掌与反应 | [social.js](./src/social.js)、[impact.js](./src/impact.js)、[coats.js](./src/coats.js) |
| 联机、计分和开房工具 | [net](./src/net/)、[score.js](./src/score.js)、[lan.mjs](./tools/lan.mjs)、[pack-lan.mjs](./tools/pack-lan.mjs) |
| 动作、接触与表情 | [cat.js](./src/cat.js)、[gait.js](./src/gait.js)、[contactShadows.js](./src/contactShadows.js)、[stance.js](./src/stance.js)、[human.js](./src/human.js)、[expression.js](./src/expression.js) |
| 毛发、光影与场景 | [breed.js](./src/breed.js)、[fur.js](./src/fur.js)、[graphics.js](./src/graphics.js)、[apartment.js](./src/apartment.js)、[interiors.js](./src/interiors.js)、[school.js](./src/school.js) |
| 帧率、视角、回放与照片 | [performance.js](./src/performance.js)、[director.js](./src/director.js)、[film.js](./src/film.js)、[photo.js](./src/photo.js)、[overhead.js](./src/overhead.js) |
| 主循环、操作、声音与界面 | [main.js](./src/main.js)、[input.js](./src/input.js)、[sound.js](./src/sound.js)、[ui.js](./src/ui.js)、[style.css](./src/style.css) |

GitHub Pages 从 `gh-pages` 分支根目录发布。将已验证的代码、资源和离线文件提交到 `main`，执行 `npm run release`，再将 `.shots/site/` 的完整内容（含 `assets/`、哈希脚本、`licenses.txt`、`arena-v5.jpg`、`cat-calls.mp3`、`lan.zip` 和 `.nojekyll`）同步到 `gh-pages`。
