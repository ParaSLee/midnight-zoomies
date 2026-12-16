import { icon, logo, face, photo } from './art.js';
import { coats } from './coats.js';
import { taskList, difficulty, resident } from './game.js';
import { clamp, mod, timeText, dist, PI } from './math.js';
import {
  rooms,
  walls,
  track,
  trackLength,
  bed,
  desk,
  maps,
  bounds,
  mapId,
  recordKey,
  room,
  course,
} from './level.js';

const $ = (q) => document.getElementById(q);
const key = (k, lab) => '<span class="key"><kbd>' + k + '</kbd>' + lab + '</span>';
const action = (cmd, ic, label, gold = false, tail = true) =>
  `<button type="button" class="action ${gold ? 'gold' : ''}" data-cmd="${cmd}"><span>${icon(ic)}<strong>${label}</strong>${tail ? icon(gold ? 'fast' : 'next') : ''}</span></button>`;
const tool = (cmd, ic, name, cl = '') =>
  `<button type="button" aria-label="${name}" title="${name}" class="tool ${cl}" data-cmd="${cmd}">${icon(ic)}</button>`;
const radio = (name, items, current) =>
  `<div class="switches">${items.map(([value, label]) => `<button type="button" class="switch" data-cmd="${name}-${value}" aria-pressed="${value === current}">${label}</button>`).join('')}</div>`;
const binding = (k, label) =>
  `<div class="binding"><span>${label}</span><b>${k
    .split('/')
    .map((n) => '<kbd>' + n + '</kbd>')
    .join('')}</b></div>`;

export class UI {
  constructor(callback, settings, touch, lite = false) {
    this.lite = lite;
    this.root = $('overlay');
    this.callback = callback;
    this.settings = settings;
    this.touch = touch;
    this.modal = '';
    this.particles = [];
    this.toasts = [];
    this.hintKey = '';
    this.root.innerHTML = `
      <div id="menu" class="menu">
        <div class="shade"></div>
        <div class="menuTools">${tool('volume', 'vol', '声音开关')}${tool('help', 'help', '玩法说明')}${tool('settings', 'gear', '游戏设置')}${document.documentElement.requestFullscreen ? tool('full', 'full', '全屏') : ''}</div>
        <div class="menuBody">
          <h1>${logo()}</h1>
          <div class="modes">
            <button type="button" class="mapSelect" data-cmd="maps" id="selectMap" aria-label="选择地图"></button>
            ${action('race', 'flag', '开始竞速', true)}
            ${action('free', 'compass', '自由探索')}
          </div>
        </div>
        <div class="skinStrip" role="group" aria-label="选择猫咪">
          <div class="picks">${coats.map((c, i) => `<button type="button" data-cmd="skin-${i}" class="pick" aria-label="选择${c.breed}${c.name}" title="${c.name} · ${c.breed}">${face(i)}<i>${icon('check')}</i></button>`).join('')}</div>
          <div class="skinName"><b id="currentCat"></b><span id="breed"></span></div>
        </div>
        <div id="record"></div>
      </div>
      <div id="hud" hidden></div>
      <div id="modal" hidden></div>
      <div id="flash"></div>
    `;
    this.root.addEventListener('click', (e) => {
      const button = e.target.closest('button[data-cmd]');
      if (button && !button.disabled) {
        this.callback(button.dataset.cmd);
        if (e.detail) button.blur();
      }
    });
    this.skin(settings.skin);
    this.sound();
  }
  skin(id) {
    this.settings.skin = id;
    this.root
      .querySelectorAll('.pick')
      .forEach((b, i) => b.setAttribute('aria-pressed', i === id ? 'true' : 'false'));
    $('currentCat').textContent = coats[id].name;
    $('breed').textContent = coats[id].breed;
  }
  sound() {
    let b = this.root.querySelector('[data-cmd="volume"]');
    const on = !this.settings.muted && (this.settings.sound || this.settings.music);
    b.innerHTML = icon(on ? 'vol' : 'mute');
    b.setAttribute('aria-label', on ? '关闭声音' : '打开声音');
  }
  mapsPanel() {
    const s = this.settings;
    const choices = maps.map((m, i) => {
      const best = s.records[recordKey({ ...s, map: i })];
      return `<button type="button" class="location" data-cmd="map-${i}" aria-pressed="${s.map === i}">${photo(i)}
      <span class="timeOfDay">${m.time}</span>
      <span class="sceneName"><b>${m.name}</b><span>${m.location} · ${m.label} · ${m.metres} m</span></span>
      ${best ? '<small>' + icon('cup') + timeText(best) + '</small>' : ''}
      ${s.map === i ? '<i>' + icon('check') + '</i>' : ''}</button>`;
    });
    this.panel('maps', '<div class="locations">' + choices.join('') + '</div>', '选择地图', 'LOCATIONS');
  }
  label() {
    const m = maps[this.settings.map];
    $('selectMap').innerHTML =
      photo(this.settings.map) +
      `<span class="currentPlace"><b>${m.name}</b><span>${m.location} · ${m.metres} m</span></span><span class="change">切换地图</span>` +
      icon('next');
    $('selectMap').setAttribute('aria-label', '切换地图，当前为' + m.name);
    const best = this.settings.records[recordKey(this.settings)];
    $('record').innerHTML = best ? `${icon('cup')}<span>最佳成绩</span><b>${timeText(best)}</b>` : '';
  }
  fullscreen() {
    const btn = this.root.querySelector('[data-cmd="full"]');
    if (btn) btn.innerHTML = icon(document.fullscreenElement ? 'exitfull' : 'full');
  }
  menu() {
    this.close();
    $('menu').hidden = false;
    $('hud').hidden = true;
    this.label();
  }
  close() {
    this.modal = '';
    $('modal').hidden = true;
    $('modal').replaceChildren();
    $('menu').inert = false;
    $('hud').inert = false;
  }
  panel(mode, body, title = '', sub = '', back = 'close') {
    this.modal = mode;
    const modal = $('modal');
    modal.hidden = false;
    $('menu').inert = true;
    $('hud').inert = true;
    modal.scrollTop = 0;
    modal.innerHTML = `<section role="dialog" aria-modal="true" aria-label="${title || '结算'}" class="sheet sheet-${mode}">
        ${back ? tool(back, 'x', '关闭', 'close') : ''}
        ${sub ? '<p class="eyebrow">' + sub + '</p>' : ''}
        ${title ? '<h2>' + title + '</h2>' : ''}
        ${body}</section>`;
  }
  help(back = 'close') {
    const intro = this.touch
      ? '竞速时猫咪会自动跑。左下方按住任意空白处都能控制方向。自由探索时，右手滑动转视角，双击空白处回正。'
      : '竞速时会自动沿赛道奔跑。自由探索时按住鼠标拖动视角，按 Q 回到猫咪身后。';
    const bindings = this.touch
      ? [
          ['左右推', '闪避'],
          ['向下推', '减速'],
          ['按住', '冲刺'],
          ['轻点', '跳跃'],
          ['轻点', '挥爪'],
          ['轻点', '喵叫'],
          ['按住', '装睡'],
          ['右上角', '暂停'],
        ]
      : [
          ['A/D', '竞速闪避'],
          ['W/A/S/D', '自由移动'],
          ['Shift', '按住冲刺'],
          ['空格', '跳跃'],
          ['E', '挥爪'],
          ['F', '喵叫'],
          ['C', '按住装睡'],
          ['Esc', '暂停'],
        ];
    this.panel(
      'help',
      `
      <p class="lead">${this.lite ? '俯视模式下，金色脚圈标记你的猫。' : ''}${intro}</p>
      <div class="bindings">
        ${bindings.map((pair) => binding(...pair)).join('')}
      </div>
      <div class="tips">
        <div>${icon('fish')}<span>小鱼干补充体力。${this.touch ? '竞速时向上推摇杆也能冲刺，自由探索时把摇杆推过外圈即可加速。' : '竞速时按住 W 也可冲刺，按 S 减速。'}</span></div>
        <div>${icon('claw')}<span>挥爪能拍落小物件，也能向其他猫抢位。</span></div>
        <div>${icon('sleep')}<span>在${room(bed.x, bed.z)}跳上床，或在床边喵叫来吵醒${resident()}。冲线后按住装睡。</span></div>
      </div>
      <button class="solid primary" data-cmd="${back}">知道了</button>`,
      '怎么玩',
      'HOW TO PLAY',
      back
    );
  }
  settingsPanel(inGame = false) {
    const s = this.settings;
    const line = (name, choices) => '<div class="row"><span>' + name + '</span>' + choices + '</div>';
    const toggle = (name, val) =>
      radio(
        name,
        [
          [1, '开'],
          [0, '关'],
        ],
        Number(val)
      );
    this.panel(
      'settings',
      `<div class="optionlist">
      ${
        !inGame
          ? line(
              '竞速圈数',
              radio(
                'laps',
                [
                  [1, '1 圈'],
                  [2, '2 圈'],
                  [3, '3 圈'],
                ],
                s.laps
              )
            ) +
            line(
              '对手难度',
              radio(
                'level',
                difficulty.map((k, i) => [i, k.title]),
                s.level
              )
            )
          : ''
      }
      ${line('游戏音效', toggle('sound', s.sound))}
      ${line('背景音乐', toggle('music', s.music))}
      ${line('镜头晃动', toggle('shake', s.shake))}
      ${line(
        '室内灯光',
        radio(
          'night',
          [
            [1, '自然'],
            [0, '明亮'],
          ],
          Number(s.night)
        )
      )}
      ${line(
        '画面质量',
        radio(
          'quality',
          [
            [0, '流畅'],
            [1, '均衡'],
            [2, '精细'],
          ],
          s.quality
        )
      )}
      ${line('操作提示', toggle('tips', s.tips))}
      ${!inGame && (!__LITE__ || location.protocol !== 'file:') ? line('视角模式', '<button class="switch" data-cmd="renderer">' + (this.lite ? '尝试 3D 跟拍' : '切到轻量俯视') + '</button>') : ''}
    </div>
    <button class="solid primary" data-cmd="${inGame ? 'pause' : 'close'}">完成</button>`,
      '游戏设置',
      'SETTINGS',
      inGame ? 'pause' : 'close'
    );
  }
  pause(game) {
    this.panel(
      'pause',
      `
      <div class="pauseMeta">${icon('clock')}${timeText(game.elapsed)}<i></i>${game.mode === 'race' ? game.lap + ' / ' + game.laps + ' 圈 · ' + difficulty[game.level].title : game.room}</div>
      <div class="pauseBtns">
        ${action('resume', 'play', '继续游戏', true, false)}
        ${this.lite ? '' : action('photo', 'camera', '拍照模式', false, false)}
        ${action('restart', 'restart', game.mode === 'race' ? '重新比赛' : '重新探索', false, false)}
        ${action('home', 'home', '返回主页', false, false)}
      </div>
      <div class="otherBtns">
        <button data-cmd="help">${icon('help')}玩法说明</button>
        <button data-cmd="settings">${icon('gear')}游戏设置</button>
        ${document.documentElement.requestFullscreen ? '<button data-cmd="full">' + icon(document.fullscreenElement ? 'exitfull' : 'full') + (document.fullscreenElement ? '退出全屏' : '全屏') + '</button>' : ''}
      </div>`,
      '暂停一下',
      game.mode === 'race' ? 'MIDNIGHT RACE' : 'FREE ROAM',
      'resume'
    );
  }
  results(stats, isBest) {
    const s = stats;
    $('hud').hidden = true;
    const stat = (name, n) => '<div><b>' + n + '</b><span>' + name + '</span></div>';
    const headline = ['', maps[s.map].name + '冠军', '飞毛腿亚军', '闪电季军', '顺利完赛'][s.rank];
    this.panel(
      'result',
      `
      <div class="resultHead"><div class="resultCat">${face(s.skin)}${s.rank === 1 ? icon('crown') : ''}</div>
      <div><p class="eyebrow">${s.laps} 圈 · ${difficulty[s.level].title} · 第 ${s.rank} 名</p><h2>${headline}</h2>
      <div class="stars">${[0, 1, 2, 3, 4].map((i) => '<span class="' + (i < s.stars ? 'lit' : '') + '">' + icon('star') + '</span>').join('')}</div></div></div>
      <div class="finalTime"><b>${timeText(s.time)}</b>${isBest ? '<span>新纪录</span>' : ''}</div>
      <p class="verdict">${icon(s.sleepWin ? 'sleep' : 'eye')}${s.sleepWin ? '装睡成功，' + resident() + '放下了戒心' : '装睡慢了一步，被' + resident() + '抓了个正着'}</p>
      <div class="stats">
        ${stat('捣蛋分', s.score)}${stat('打翻物品', s.broken)}${stat('最高连击', s.maxCombo)}${stat('小鱼干', s.fish)}
      </div>
      <div class="resultButtons"><button class="solid" data-cmd="home">${icon('home')}主页</button><button class="solid" data-cmd="replay">${icon('video')}回放</button><button class="solid primary" data-cmd="restart">${icon('restart')}再来一局</button></div>`,
      '',
      '',
      ''
    );
  }
  begin(game, cinema = false) {
    this.close();
    $('menu').hidden = true;
    $('hud').hidden = false;
    const race = game.mode === 'race';
    this.particles.length = this.toasts.length = 0;
    if (game.replay) {
      $('hud').className = 'cinema';
      $('hud').innerHTML = `<div id="replayBar">
        <div class="replayStatus">${icon('video')} 本局回放 <b id="replayTimer"></b>${this.lite ? '' : tool('photo', 'camera', '拍照模式 (G)', 'snapPhoto')}</div>
        <div class="replayBtns">
          <button data-cmd="toggle" id="replayToggle"></button>
          <button data-cmd="film" id="replayFilm" title="${this.lite ? '跳跃慢镜' : '电影镜头'} (B)">${icon('video')}${this.lite ? '慢镜' : '电影'}</button>
          <button data-cmd="angle" id="replayAngle" title="${this.lite ? '切换远近' : '切换正面和跟拍'} (V)"></button>
          <button data-cmd="hide" title="点画面恢复显示">${icon('eye')}净屏</button>
          <button data-cmd="back">${icon('x')}退出</button>
        </div>
        <div class="seek"><i id="replayFill"></i></div>
      </div><div id="screenTip" hidden>点画面恢复显示</div>`;
      this.replayTools(false, false, cinema);
      return;
    }
    this.hintKey = '';
    this.time = 0;
    this.mapLast = -1;
    this.chips = {};
    this.taskClosed = false;
    this.lastTasks = '';
    this.bannerEnd = 0;
    this.napKey = '';
    $('hud').className = race ? 'race' : 'free';
    $('hud').innerHTML = `
      <div id="player"><div class="playerIcon">${face(game.skin)}</div>
        <div class="bars"><div>${icon('bolt')}<div class="meter"><i id="stamina"></i></div></div>
        <div>${icon('noise')}<div class="meter"><i id="noise"></i></div></div></div>
      </div>
      <div id="counts"><div>${icon('fish')}<b id="nf">0</b></div><div>${icon('paw')}<b id="ns">0</b></div></div>
      <div id="combo" hidden></div>
      <div class="topR">
        ${race ? `<div class="rank">${icon('cup')}<b id="rank">1</b><span>/4</span></div>` : ''}
        ${tool('pause', 'pause', '暂停游戏')}
      </div>
      ${
        race
          ? `<div class="timing"><span id="lap">${icon('flag')} <b id="nlap">1</b>/${game.laps}</span><time id="timer">00:00.00</time></div>
        <div class="route"><i id="progress"></i></div>`
          : `<div id="tasks"></div>`
      }
      <div id="map"><canvas width="340" height="340"></canvas><div id="where"></div></div>
      <div id="hints"></div><div id="challenge" hidden></div>
      <div id="caption" hidden></div>
      <div id="count" hidden></div><div id="alerts"></div>
      <div id="floating"></div><div id="ownerBubble" hidden></div>
      <div id="controls">${this.controls(race)}</div>
    `;
    this.cache = {};
    this.root.querySelectorAll('#hud [id]').forEach((e) => (this.cache[e.id] = e));
    this.map = this.cache.map.querySelector('canvas').getContext('2d');
    this.makeMap(race);
    if (!race) this.tasks(game);
    this.root.classList.toggle('touch', this.touch);
  }
  replayTime(position, total) {
    $('replayTimer').textContent = timeText(position / 90, false) + ' / ' + timeText(total / 90, false);
    $('replayFill').style.transform = 'scaleX(' + position / total + ')';
  }
  replayToggle() {
    const bar = $('replayBar');
    bar.hidden = !bar.hidden;
    $('screenTip').hidden = !bar.hidden;
  }
  replayTools(paused, front, cinema) {
    $('replayFilm').setAttribute('aria-pressed', String(!!cinema));
    $('replayBar').hidden = false;
    $('screenTip').hidden = true;
    $('replayToggle').innerHTML = icon(paused ? 'play' : 'pause') + (paused ? '继续' : '暂停');
    $('replayAngle').innerHTML =
      icon('camera') + (this.lite ? (front ? '近景' : '远景') : front ? '跟拍' : '正面');
  }
  controls(race) {
    if (this.touch) {
      const pad = (action, ic, label) =>
        `<button class="pad pad-${action}" data-press="${action}" aria-label="${label}">${icon(ic)}<span>${label}</span></button>`;
      return `<div class="stick" id="stick" data-press="stick" aria-label="移动摇杆"><div></div><span></span></div>
        ${pad('boost', 'bolt', '冲刺')}${pad('jump', 'jump', '跳跃')}${pad('paw', 'claw', '挥爪')}${pad('meow', 'chat', '喵叫')}${!race ? pad('nap', 'sleep', '装睡') : ''}`;
    }
    return `<div class="guide">${race ? key('A D', '闪避') : key('WASD', '移动') + key('拖动', '视角')}${key('Shift', '冲刺')}${key('空格', '跳跃')}${key('E', '挥爪')}${key('F', '喵叫')}${race ? '' : key('C', '装睡')}</div>`;
  }
  tasks(game, force = false) {
    const jobs = taskList.map((t) => ({ ...t, n: game.tasks[t.key] }));
    const n = jobs.filter((j) => j.n >= j.total).length;
    const k = n + '-' + game.tasks.smash + '-' + this.taskClosed;
    if (this.lastTasks === k && !force) return;
    this.lastTasks = k;
    this.cache.tasks.innerHTML =
      `<button data-cmd="tasks" aria-expanded="${!this.taskClosed}">${icon('list')}捣蛋清单 <b>${n}/4</b>${icon(this.taskClosed ? 'next' : 'prev')}</button>` +
      (this.taskClosed
        ? ''
        : `<div>${jobs.map((j) => `<p class="${j.n >= j.total ? 'done' : ''}" title="${j.tip}"><i>${j.n >= j.total ? icon('check') : ''}</i>${j.title}${j.total > 1 ? '<span>' + j.n + '/' + j.total + '</span>' : ''}</p>`).join('')}</div>`);
  }
  makeMap(race) {
    const el = (this.baseMap = document.createElement('canvas'));
    el.width = el.height = 340;
    const c = el.getContext('2d');
    c.fillStyle = 'rgba(16,19,36,.86)';
    c.fillRect(0, 0, 340, 340);
    c.translate(170, 170);
    const { xmin, xmax, zmin, zmax } = bounds;
    const scale = 303 / Math.max(xmax - xmin, zmax - zmin);
    c.scale(scale, scale);
    c.translate(-(xmin + xmax) * 0.5, -(zmin + zmax) * 0.5);
    const colors = ['#484557', '#514450', '#474357', '#374857', '#524752', '#3c475a'];
    rooms.forEach(([a, b, z, d], i) => {
      c.fillStyle = colors[i % colors.length];
      c.fillRect(a, z, b - a, d - z);
    });
    c.fillStyle = '#9c8e8a';
    for (let b of walls)
      if (!b.base) c.fillRect(b.x - b.w / 2 - 0.04, b.z - b.d / 2 - 0.04, b.w + 0.08, b.d + 0.08);
    if (race) {
      c.beginPath();
      for (let j = 0; j <= 240; j++) {
        const p = track((j / 240) * trackLength);
        c.lineTo(p.x, p.z);
      }
      c.closePath();
      c.lineJoin = 'round';
      c.strokeStyle = '#242433';
      c.lineWidth = 1.54;
      c.stroke();
      c.strokeStyle = '#aba7b1';
      c.lineWidth = 1.05;
      c.stroke();
      c.fillStyle = '#ffbc30';
      c.fillRect(-1.36, 4.51, 2.72, 0.63);
    } else {
      c.fillStyle = '#1e2737';
      c.fillRect(bed.x - bed.w / 2, bed.z - bed.d / 2, bed.w, bed.d);
      c.fillStyle = '#879bc2';
      c.fillRect(desk.x - desk.w / 2, desk.z - desk.d / 2, desk.w, desk.d);
      c.font = 'bold ' + 15.7 / scale + 'px sans-serif';
      c.fillStyle = '#fff9e0ce';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      for (const [a, b, z, d, name] of rooms) {
        if ((b - a) * scale < name.length * 15.5 - 6 || (d - z) * scale < 28) continue;
        c.fillText(name, (a + b) * 0.5, (z + d) * 0.5);
      }
    }
  }
  minimap(game) {
    const c = this.map;
    c.drawImage(this.baseMap, 0, 0);
    c.save();
    c.translate(170, 170);
    const { xmin, xmax, zmin, zmax } = bounds;
    const scale = 303 / Math.max(xmax - xmin, zmax - zmin);
    c.scale(scale, scale);
    c.translate(-(xmin + xmax) * 0.5, -(zmin + zmax) * 0.5);
    function dot(p, col, r) {
      c.fillStyle = col;
      c.strokeStyle = '#151524';
      c.lineWidth = 0.155;
      c.beginPath();
      c.arc(p.x, p.z, (r * 13.7) / scale, 0, 2 * PI);
      c.fill();
      c.stroke();
    }
    if (game.mode === 'free') {
      for (let f of game.fish) if (!f.taken) dot(f, '#ffce5d', 0.252);
      dot(game.owner, game.owner.mode === 'asleep' ? '#f3a697' : '#ff604e', 0.79);
    } else {
      c.beginPath();
      for (let i = 0; i <= mod(game.player.s, trackLength); i += 0.11) {
        const p = track(i);
        c.lineTo(p.x, p.z);
      }
      c.strokeStyle = '#ffc53a';
      c.lineWidth = 0.61;
      c.lineCap = 'round';
      c.stroke();
    }
    for (let q of game.cats.slice(1)) dot(q, coats[q.id].ink, 0.584);
    const p = game.player;
    c.translate(p.x, p.z);
    c.rotate(-p.angle);
    c.scale(13.7 / scale, 13.7 / scale);
    c.fillStyle = '#fff';
    c.strokeStyle = '#161725';
    c.lineWidth = 0.25;
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(0, -1.48);
    c.lineTo(1.101, 0.945);
    c.lineTo(0, 0.51);
    c.lineTo(-1.101, 0.945);
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
    this.cache.where.textContent = game.room;
  }
  toast(text, ic = 'paw', flavor = '', life = 1.55) {
    const q = document.createElement('div');
    q.className = 'toast ' + flavor;
    q.innerHTML = icon(ic) + '<span>' + text + '</span>';
    this.cache.alerts.append(q);
    this.toasts.push({ q, lifetime: life });
    if (this.toasts.length > 3) this.toasts.shift().q.remove();
  }
  banner(text, life = 1.5, kind = '') {
    const el = this.cache.caption;
    el.innerHTML = text;
    el.hidden = false;
    el.className = kind;
    this.bannerEnd = this.time + life;
  }
  float(e) {
    const el = document.createElement('div');
    el.className = 'floatnum';
    el.innerHTML = (e.what ? '<span>' + e.what + '</span>' : '') + '+' + e.points;
    this.cache.floating.append(el);
    // Keep the three latest rewards readable, including simultaneous jumps and pickups.
    this.particles.push({ el, left: 0.85, p: e.p, offset: 0 });
    if (this.particles.length > 3) this.particles.shift().el.remove();
  }
  event(e, game) {
    const c = this.cache;
    if (!c || game.mode === 'menu' || game.replay) return;
    switch (e.type) {
      case 'count': {
        c.count.hidden = false;
        c.count.innerHTML =
          '<b>' +
          (e.digit || '出发！') +
          '</b>' +
          (e.digit ? '<small>' + maps[game.map].name + ' · ' + game.laps + ' 圈</small>' : '');
        c.count.className = e.digit ? (e.digit === 3 && this.settings.shake ? 'closeUp' : '') : 'go';
        break;
      }
      case 'lap':
        this.banner('第 ' + e.lap + ' 圈');
        break;
      case 'wake':
        this.toast(resident() + '醒了！', 'noise', 'danger', 2.12);
        break;
      case 'pass':
        this.toast('升至第 ' + e.rank + ' 名', 'fast', 'golden', 1.04);
        break;
      case 'chain':
        this.toast('连环撞倒！', 'bolt', 'golden', 1.31);
        break;
      case 'frenzy':
        this.toast('噪音拉满 · 加速！', 'fast', 'golden', 1.82);
        break;
      case 'tv':
        this.toast(
          e.on ? (mapId === 3 ? '投影亮了' : '电视打开了') : mapId === 3 ? '投影已关闭' : '电视已关闭',
          'vol',
          'golden',
          1.31
        );
        break;
      case 'award':
        this.float(e);
        break;
      case 'hit':
        this.toast('撞上' + e.ob.name, 'bolt', 'danger', 1.21);
        break;
      case 'task':
        this.toast(e.task.title, 'check', 'golden', 2.12);
        break;
      case 'all':
        this.banner('捣蛋清单全部完成！', 3.3);
        break;
      case 'trick':
        if (game.mode === 'free') this.toast('装睡成功！', 'sleep', 'golden', 2);
        break;
      case 'caught':
        if (game.mode === 'free') this.toast('被抓住了  −45', 'eye', 'danger', 1.9);
        break;
      case 'finish':
        c.controls.hidden = true;
        break;
    }
  }
  prompt(game) {
    const c = this.cache,
      p = game.player;
    const race = game.mode === 'race',
      owner = game.owner;
    const nap = game.staged;
    const playing = game.phase === 'playing';
    let text = '';
    const tb = this.touch;
    if (playing && this.settings.tips && game.hint) {
      const h = game.hint,
        ob = h.ob;
      const name =
        ob.key === 'bed'
          ? '跳上床'
          : ob.name.includes('窗台') || ob.key === 'desk'
            ? '跃上窗台'
            : '跳过' + ob.name;
      text = `<div class="callout ${h.near < 0.51 ? 'now' : ''}">${tb ? icon('jump') : '<kbd>空格</kbd>'}${name}</div>`;
    }
    if (!race && playing) {
      const danger = owner.mode === 'chase' && dist(owner, p) < 4;
      c.hints.classList.toggle('lookUp', danger && !tb);
      if (danger)
        text = '<div class="callout warning">' + (tb ? '按住装睡' : '按住 <kbd>C</kbd> 装睡') + '</div>';
      else if (this.settings.tips && owner.mode === 'asleep' && dist(owner, p) < 2.37)
        text =
          '<div class="callout">' +
          (tb ? icon('chat') : '<kbd>F</kbd>') +
          ' 喵叫，吵醒' +
          resident() +
          '</div>';
      else if (this.settings.tips && dist(p, course.remote) < 0.714 && p.y > 0.19)
        text =
          '<div class="callout">' +
          (tb ? icon('claw') : '<kbd>E</kbd>') +
          (game.tv ? (mapId === 3 ? ' 关投影' : ' 关电视') : ' 拍遥控器') +
          '</div>';
      else if (this.settings.tips && !text && game.elapsed < 4.1)
        text =
          '<div class="callout">' + (tb ? '左手移动 · 右手转视角' : '按住鼠标拖动视角 · Q 回正') + '</div>';
    }
    if (text !== this.hintKey) {
      c.hints.innerHTML = text;
      this.hintKey = text;
    }
    if (nap && !game.slept) {
      if (this.napKey !== 'hold') {
        this.napKey = 'hold';
        c.challenge.hidden = false;
        c.challenge.innerHTML = `<div>${resident()}来检查了！<b id="secs"></b></div>
          <button data-press="nap" class="hold">${icon('sleep')}<span>按住 ${tb ? '' : '<kbd>C</kbd>'} 装睡</span><i id="holdFill"></i></button>`;
      }
      $('secs').textContent = Math.ceil(Math.max(0, game.inspectLimit - game.inspectTime)) + 's';
      $('holdFill').style.width = clamp(p.napTime / 1.14) * 100 + '%';
    } else if (nap && game.slept && this.napKey !== 'done') {
      this.napKey = 'done';
      c.challenge.hidden = false;
      c.challenge.innerHTML =
        '<div class="judged">' +
        (game.sleepWin ? icon('check') + '装睡成功' : icon('eye') + '被抓现行') +
        '</div>';
    }
  }
  update(game, view, dt) {
    if (game.paused || game.mode === 'menu' || game.phase === 'result' || !this.cache) return;
    this.time += dt;
    const c = this.cache,
      p = game.player;
    const race = game.mode === 'race',
      inspecting = ['inspect', 'result'].includes(game.phase);
    const set = (id, value) => {
      if (this.chips[id] === value) return;
      c[id].textContent = value;
      this.chips[id] = value;
    };
    c.stamina.style.transform = 'scaleX(' + p.stamina * 0.01 + ')';
    c.noise.style.transform = 'scaleX(' + game.noise * 0.01 + ')';
    c.noise.parentElement.classList.toggle('hot', game.noise > 80);
    c.noise.parentElement.classList.toggle('frenzy', game.frenzy > 0);
    c.stamina.parentElement.classList.toggle('tired', !!p.boostLock);
    set('nf', game.fishCount);
    set('ns', game.score);
    c.combo.hidden = game.combo < 2 || inspecting;
    if (game.combo > 1) {
      set('combo', game.combo + ' × 连击');
      c.combo.style.transform = 'skew(-9deg) scale(' + (1 + game.comboFlash * 0.41) + ')';
    }
    if (race) {
      set('timer', timeText(game.elapsed));
      set('nlap', game.lap);
      set('rank', game.rank);
      c.progress.style.width = clamp((p.s / (game.laps * trackLength)) * 100, 0, 100) + '%';
      if (game.elapsed > 0.76) c.count.hidden = true;
    } else this.tasks(game);
    c.map.hidden = inspecting;
    if (!inspecting && this.time - this.mapLast > 0.043) {
      this.minimap(game);
      this.mapLast = this.time;
    }
    if (this.time > this.bannerEnd) c.caption.hidden = true;
    if (!this.touch) c.controls.hidden = inspecting || !this.settings.tips;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const a = this.particles[i];
      a.left -= dt;
      if (a.left <= 0 || inspecting) {
        a.el.remove();
        this.particles.splice(i, 1);
        continue;
      }
      const tt = 0.85 - a.left;
      const row = this.particles.length - 1 - i;
      a.offset += (row - a.offset) * (1 - Math.exp(-26 * dt));
      const x = Math.min(innerWidth * 0.58 + tt * innerHeight * 0.032, innerWidth - 110);
      const y = innerHeight * (0.458 - tt * 0.074);
      a.el.style.transform =
        'translate3d(' +
        x +
        'px,calc(' +
        y +
        'px - ' +
        a.offset * 1.39 +
        'em),0) scale(' +
        Math.min(1, 0.51 + tt * 4.6) +
        ')';
      a.el.style.opacity = clamp(a.left * 3.57);
    }
    for (let i = this.toasts.length - 1; i >= 0; i--) {
      const a = this.toasts[i];
      a.lifetime -= dt;
      if (a.lifetime <= 0 || inspecting) {
        a.q.remove();
        this.toasts.splice(i, 1);
      } else a.q.style.opacity = clamp(a.lifetime * 4.33);
    }
    const o = game.owner,
      visible = (!race || game.room === room(bed.x, bed.z) || inspecting) && dist(o, p) < 6.1;
    const pt = race
      ? view.project(
          o.x + (1 - o.stand) * (1 - o.sit) * 0.78,
          o.mode === 'asleep' ? 1.18 : 1.84 + 0.204 * o.stand,
          o.z
        )
      : view.ownerHead();
    c.ownerBubble.hidden = ((!pt.visible || !visible) && !game.staged) || (inspecting && !game.staged);
    if (inspecting && game.slept && (view.reaction || game.verdictTime > 1.26)) c.ownerBubble.hidden = true;
    if (!c.ownerBubble.hidden) {
      const zzz = o.mode === 'asleep' || (o.mode === 'rest' && o.sit < 0.29);
      const mark = zzz
        ? 'Z z z'
        : o.mode === 'home'
          ? o.fooled
            ? '睡着了？'
            : '抓到了！'
          : o.mode === 'return' || o.mode === 'rest'
            ? '睡觉去…'
            : inspecting
              ? game.slept
                ? game.sleepWin
                  ? '咦？都睡了？'
                  : '抓到你啦！'
                : '谁在跑？'
              : o.mode === 'chase'
                ? '别跑！'
                : o.time < 1.6
                  ? '几点了？'
                  : '又是你！';
      set('ownerBubble', mark);
      c.ownerBubble.className = zzz ? '' : 'speaking';
      const side = inspecting
        ? -Math.min(innerWidth * 0.29, innerHeight * 0.207)
        : !race && !zzz
          ? (pt.x < innerWidth * 0.71 ? 1 : -1) * Math.min(innerWidth * 0.175, innerHeight * 0.188)
          : 0;
      const x = clamp(pt.x + side, innerWidth * 0.115, innerWidth * 0.88);
      c.ownerBubble.style.transform =
        'translate(' +
        x +
        'px,' +
        Math.max(innerHeight * (race ? 0.216 : 0.159), pt.y) +
        'px) translate(-50%,-100%)';
    }
    this.prompt(game);
  }
}
