import { icon, face, photo } from '../art.js';
import { maps } from '../level.js';
import { coats } from '../coats.js';
import { difficulty } from '../game.js';
import { availableModes } from './room.js';
import { inArena, arenaList, goal, roundSeconds } from '../battle.js';
import { activityNames } from '../outing.js';
import { resultBoard } from '../match-ui.js';
import { timeText } from '../math.js';
import { drawQR, copyField, Scanner } from './codes.js';

const $ = (id) => document.getElementById(id);
const btn = (cmd, label, ic = '', primary = false, disabled = false) =>
  `<button class="solid${primary ? ' primary' : ''}" data-cmd="net-${cmd}"${disabled ? ' disabled' : ''}>${ic ? icon(ic) : ''}${label}</button>`;
const link = (cmd, label, ic = '') =>
  `<button class="netLink" data-cmd="net-${cmd}">${ic ? icon(ic) : ''}${label}</button>`;
const switches = (name, items, current) =>
  `<div class="switches">${items
    .map(
      ([k, label]) =>
        `<button class="switch" data-cmd="net-${name}-${k}" aria-pressed="${k === current}">${label}</button>`
    )
    .join('')}</div>`;
const field = (text, short = false) =>
  `<input id="netIn" type="text" placeholder="${text}" aria-label="${text}" maxlength="${short ? 6 : 4496}"${short ? ' inputmode="numeric" pattern="[0-9]{6}"' : ''} autocomplete="off" spellcheck="false" autocapitalize="off">`;
const codeBox = (label, small = false) => `<div class="netCode${small ? ' netShort' : ''}">
  <button data-cmd="net-enlarge" aria-label="放大二维码"><canvas id="netQr"></canvas></button>
  <div><input aria-label="${label}" id="netOut" readonly>${btn('copy', '复制' + label, 'copy')}</div></div>`;
const footer = '<div id="netError" role="status" hidden></div>';
const pack = 'https://paraslee.github.io/midnight-zoomies/lan.zip';
export class RoomPanel {
  constructor(party, ui) {
    this.party = party;
    this.ui = ui;
    this.scanner = new Scanner();
    this.page = '';
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.stopScan();
    });
  }
  stopScan() {
    this.scanner.close();
    if ($('scanArea')) $('scanArea').hidden = true;
  }
  hide() {
    clearTimeout(this.timeout);
    this.stopScan();
    this.page = '';
    this.ui.close();
  }
  show(page, title, body, subtitle = 'LOCAL MULTIPLAYER', output = '', canClose = true) {
    clearTimeout(this.timeout);
    this.stopScan();
    const redraw = this.page === page,
      y = $('modal').scrollTop;
    this.page = page;
    this.ui.panel(
      page === 'result' ? 'scoreboard' : 'net',
      body + footer,
      title,
      subtitle,
      canClose ? 'net-back' : ''
    );
    const sheet = $('modal').firstElementChild;
    sheet.classList.add('online', 'net-' + page);
    if (redraw) {
      sheet.style.animation = 'none';
      $('modal').scrollTop = y;
    }
    if ($('netOut')) {
      $('netOut').value = output;
      $('netOut').addEventListener('click', (e) => e.target.select());
    }
    if ($('netQr') && output) drawQR($('netQr'), output);
    $('netIn')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        this.party.command(page === 'invite' ? 'net-reply' : 'net-accept');
      }
    });
  }
  note(text = '') {
    const target = $('netError');
    if (!target) return;
    target.hidden = !text;
    target.textContent = text;
    if (text) target.scrollIntoView({ block: 'nearest' });
  }
  directError(text) {
    this.note(text);
    const box = $('netError');
    if (!box || this.party.lan) return;
    box.insertAdjacentHTML('beforeend', link('help', '用电脑开房', 'help'));
    box.scrollIntoView({ block: 'nearest' });
  }
  async copy() {
    const out = $('netOut');
    const ok = await copyField(out);
    if (!out?.isConnected) return;
    const b = out.nextElementSibling;
    if (!ok) return this.note('已选中文本，请长按或按复制快捷键');
    if (!b.dataset.original) b.dataset.original = b.innerHTML;
    b.innerHTML = icon('check') + '已复制';
    setTimeout(() => {
      b.innerHTML = b.dataset.original;
    }, 1630);
  }
  entry(error = '') {
    const lan = this.party.lan;
    this.show(
      'entry',
      '好友联机',
      `
      <p class="netIntro">${icon('wifi')}同一 Wi-Fi · 2–4 人 · 手机和电脑都能玩</p>
      <div class="netWelcome"><div>${face(4)}${face(5)}</div>
        <b>${lan ? '局域网房间' : '网页直连'}</b>
        <p>${lan ? '创建房间后，让朋友扫码或输入六位房间号。' : '建议双方使用 Chrome。每人一份邀请，加入时回传一次回执。'}</p>
      </div>
      <div class="netButtons">${btn('create', '创建房间', 'group', true)}${btn('join', '加入房间', 'next')}</div>
      ${lan ? '' : link('help', '混用浏览器或直连失败？用电脑开房', 'help')}`
    );
    this.note(error);
  }
  help() {
    this.show(
      'help',
      '用电脑开房',
      `
      <p class="netIntro">${icon('wifi')}在同一 Wi-Fi 下，不用回传回执。</p>
      <ol class="netGuide">
        <li>在电脑上<a href="${pack}" download="lan.zip" rel="noopener noreferrer">下载开房包</a>并解压，推荐 <a href="https://nodejs.org/zh-cn/download" target="_blank" rel="noopener noreferrer">Node.js 22</a> 或更新版。</li>
        <li>双击 <code>Start-Mac.command</code> 或 <code>Start-Windows.cmd</code>，保持窗口开启。</li>
        <li>在新打开的本机页面点「联机」创建房间。</li>
        <li>点「邀请好友」让朋友扫码。旧手机可以选轻量版邀请。</li>
      </ol>
      ${btn('back', '返回联机', 'prev', true)}`,
      'LAN SERVER'
    );
  }
  scannerBox() {
    return `<div id="scanArea" hidden><video id="netCamera" playsinline muted></video>
      <p>将对方的二维码放入画面，保持手机稳定。</p>${link('stop', '停止扫码', 'x')}</div>`;
  }
  scan() {
    const area = $('scanArea');
    if (!area) return;
    this.note();
    this.stopScan();
    area.hidden = false;
    area.scrollIntoView({ block: 'center' });
    this.scanner.open(
      $('netCamera'),
      (text) => {
        this.stopScan();
        $('netIn').value = text;
        this.party.command(this.page === 'invite' ? 'net-reply' : 'net-accept');
      },
      (why) => {
        this.stopScan();
        this.note(why);
      }
    );
  }
  join(prefill = '') {
    const lan = this.party.lan;
    this.show(
      'join',
      '加入房间',
      `<p class="netIntro">${lan ? '输入房主屏幕上的六位房间号。' : '只接受你认识的房主发来的邀请。连接后，请把回执发给房主。'}</p>
      ${field(lan ? '输入六位房间号' : '粘贴邀请链接', lan)}
      <div class="netButtons">${lan ? '' : btn('scan', '扫码', 'qr')}${btn('accept', lan ? '加入' : '生成回执', 'next', true)}</div>
      ${lan ? '' : this.scannerBox()}`,
      lan ? 'LOCAL ROOM' : 'DIRECT PLAY'
    );
    $('netIn').value = prefill;
  }
  direct(reply = false) {
    let output = this.party.code;
    const url = !reply && /^https?:/.test(output) ? new URL(output) : null;
    const address = url && /\/(?:index\.html|lite\.html)?$/.test(url.pathname);
    if (address && this.party.liteInvite !== url.pathname.endsWith('/lite.html')) {
      url.pathname = url.pathname.replace(
        /\/(?:index\.html|lite\.html)?$/,
        this.party.liteInvite ? '/lite.html' : '/'
      );
      url.searchParams.delete('lite');
      output = url.href;
    }
    this.show(
      reply ? 'answer' : 'invite',
      reply ? '把回执给房主' : '邀请一位朋友',
      `
      <p class="netIntro">${reply ? '让房主扫这个码，或复制回执发给房主。连接后会自动进入房间。' : '先让朋友扫二维码或打开邀请链接，再收取对方的回执。'}</p>
      ${codeBox(reply ? '回执' : '邀请')}
      ${address ? link('lite', this.party.liteInvite ? '换成 3D 版邀请' : '换成轻量版邀请', 'eye') : ''}
      ${
        reply
          ? '<p class="netWait">等待房主确认，请保持此页面开启…</p>'
          : `<div class="netReply">${field('粘贴朋友的回执码')}${btn('reply', '连接', '', true)}</div>${link('scan', '扫描朋友的回执', 'qr')}${this.scannerBox()}`
      }`,
      reply ? '02   /   REPLY' : '01   /   INVITE',
      output
    );
  }
  enlarge() {
    this.previous = this.page;
    this.prefill = $('netIn')?.value || '';
    this.show(
      'qr',
      '',
      '<button data-cmd="net-back"><canvas id="netQr"></canvas></button>' + link('back', '点二维码返回'),
      '',
      $('netOut').value,
      false
    );
  }
  busy(text) {
    this.show('busy', text, '<div class="netMeter"></div>', 'CONNECTING');
  }
  selecting(id) {
    const box = this.ui.root.querySelector('.netChoose');
    if (!box || box.getAttribute('aria-busy') === 'true') return false;
    box.setAttribute('aria-busy', 'true');
    const target = box.querySelector('[data-cmd="net-cat-' + id + '"]');
    target?.classList.add('joining');
    // Let the host settle a simultaneous pick. Do not mark this skin as
    // owned until it appears on the broadcast roster.
    clearTimeout(this.timeout);
    this.timeout = setTimeout(() => {
      if (!box.isConnected) return;
      target?.classList.remove('joining');
      box.removeAttribute('aria-busy');
      this.note('没有收到确认，请重试');
    }, 2400);
    return true;
  }
  room() {
    const r = this.party,
      { mode, map, laps, level } = r.config;
    const n = r.members.filter((m) => m.online).length;
    const mine = r.members.find((u) => u.id === r.id);
    if (!mine) return;
    const skin = coats[mine.skin];
    const seats = Array.from({ length: 4 }, (_, i) => {
      const m = r.members[i];
      if (!m) return `<div class="netSeat vacant">${icon('paw')}<small>空位</small></div>`;
      const coat = coats[m.skin];
      return `<div class="netSeat${m.online ? '' : ' vacant'}" style="--coat:${coat.ink}">
        ${face(m.skin)}<div><b>${coat.name}</b><small>${m.id === 0 ? '房主' : ''}${m.id === r.id ? (m.id ? '你' : ' · 你') : m.id ? '好友' : ''}${m.online ? '' : ' · 离线'}</small></div></div>`;
    });
    const choose = coats.map((c, i) => {
      const active = mine.skin === i,
        busy = !active && r.members.some((m) => m.skin === i);
      return `<button title="${c.name} · ${c.breed}" aria-label="选择${c.name}" aria-pressed="${active}" data-cmd="net-cat-${i}"${busy ? ' disabled' : ''}>${face(i)}${active ? icon('check') : ''}</button>`;
    });
    const invite = r.lan
      ? `<div class="netRoomID"><div><small>房间号</small><b>${r.link.code}</b></div>
      ${link('share', '邀请好友', 'qr')}</div>`
      : r.host && n < 4
        ? btn('invite', '邀请好友', 'qr')
        : '';
    const venue = maps[map];
    const modes = availableModes(r.members.length);
    const desc = inArena(mode)
      ? arenaList[map].name
      : mode === 'free'
        ? activityNames[map]
        : venue.metres + ' m';
    const rule =
      mode === 'free'
        ? '全队共享捣蛋分和四项任务。'
        : `${roundSeconds} 秒，先击倒 ${goal} 次获胜。${mode === 'duel' ? '只有你和好友。' : n < 4 ? '空位由电脑猫补齐。' : ''}`;
    const course = `<div class="netMap">${photo(map)}<div><b>${venue.name}</b><small>${venue.location} · ${desc}</small></div>
      ${r.host ? '<button data-cmd="net-map" aria-label="切换地图">切换' + icon('next') + '</button>' : ''}</div>`;
    this.show(
      'lobby',
      '联机大厅',
      `
      <div class="netSeats">${seats.join('')}</div>
      <div class="netColumns">
        <div class="netWardrobe">
          <div class="netChoose">${choose.join('')}</div>
          <div class="netBreed"><b>${skin.name}</b> ${skin.breed} · ${skin.trait}</div>
          ${invite}
        </div>
        <div class="netOptions">
          ${r.host ? switches('mode', modes, mode) : '<b>' + modes.find(([key]) => key === mode)[1] + '</b>'}
          ${course}
          ${
            mode === 'race'
              ? r.host
                ? switches(
                    'laps',
                    [
                      [1, '1 圈'],
                      [2, '2 圈'],
                      [3, '3 圈'],
                    ],
                    laps
                  )
                : `<p>${laps} 圈 · ${difficulty[level].title}难度</p>`
              : '<p>' + rule + '</p>'
          }
        </div>
      </div>
      <div class="netBottom">${link('leave', r.host ? '解散房间' : '离开房间', 'x')}
        ${
          r.host
            ? btn(
                'start',
                n < 2 ? '等待好友' : '开始游戏',
                'play',
                true,
                n < 2 || n !== r.members.length || r.disconnected
              )
            : '<span class="netWait">等待房主开局…</span>'
        }</div>`,
      `${r.lan ? 'LAN' : 'DIRECT'}   /   ${n} OF 4`
    );
    if (r.disconnected) this.note('网络断开，正在重连…');
    else if (n < r.members.length) this.note('等待掉线的玩家重新连接…');
  }
  share() {
    const r = this.party;
    const pathname = r.liteInvite ? 'lite.html' : '';
    const { bases, choice } = r.link;
    const switchNetwork =
      bases.length > 1 ? link('address', '切换网络地址 ' + (choice + 1) + ' / ' + bases.length, 'wifi') : '';
    this.show(
      'share',
      '房间 ' + r.link.code,
      `<p class="netIntro">${icon('wifi')}连上同一 Wi-Fi 后，用手机相机扫码。</p>
      ${codeBox('链接', true)}
      ${link('lite', r.liteInvite ? '换成 3D 版邀请' : '换成轻量版邀请', 'eye')}
      ${switchNetwork}
      ${btn('back', '回到大厅', 'prev', true)}`,
      'LAN INVITE',
      (bases[choice] || r.link.base) + pathname + '#room=' + r.link.code
    );
    if (!bases.length) this.note('还没有找到 Wi-Fi 地址，连好网络后请重启开房服务。');
  }
  result(game) {
    const rows = game.runners.map((c) => game.summary(c)).sort((a, b) => a.rank - b.rank);
    const list = rows.map(
      (s) => `<div class="netRank${s.skin === game.skin ? ' mine' : ''}">
      <strong>${s.rank}</strong>${face(s.skin)}
      <b>${coats[s.skin].name}${s.skin === game.skin ? ' · 你' : ''}<small>${s.dnf ? '未完赛' : '已完赛'}</small></b>
      <time>${s.dnf ? '—' : timeText(s.time)}<small>${s.score} 捣蛋分</small></time></div>`
    );
    const h = this.party.host;
    $('hud').hidden = true;
    this.show(
      'result',
      game.field ? '' : '好友竞速榜',
      (game.field
        ? resultBoard(game)
        : `<p class="netIntro">${maps[game.map].name} · ${game.laps} 圈 · ${game.runners.length === 4 ? '四人赛' : '含陪跑猫的总名次'}</p>
      <div class="netRanks">${list.join('')}</div>`) +
        `
      <div class="netButtons">${
        h
          ? btn('room', '回到大厅', 'group') +
            btn(
              'again',
              '再来一局',
              'restart',
              true,
              this.party.members.some((m) => !m.online)
            )
          : btn('leave', '离开房间', 'home')
      }</div>
      ${h ? '' : '<p class="netWait">等待房主开始下一局…</p>'}`,
      game.field ? '' : 'FINISH',
      '',
      ''
    );
  }
}
