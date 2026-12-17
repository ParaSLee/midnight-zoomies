import { maps } from '../level.js';
import { coats } from '../coats.js';
import { SocketLink } from './socket.js';
import { DirectLink } from './peer.js';
import { RoomPanel } from './panel.js';
import { parseRoom, addMember, changeCat, availableModes } from './room.js';
import { version, snapshot, restore, encodeInput, readInput, encodeEvent, decodeEvent } from './state.js';

const tickRate = 90,
  interval = 4;
const delay = () => performance.now();
const setHash = (hash) => {
  try {
    history.replaceState(null, '', location.pathname + location.search + hash);
  } catch {}
};
const input = () => document.getElementById('netIn')?.value.trim();

// The host owns all physics, AI and the starting clock. Every device
// owns only its orbit camera, controls, sound and rendering preferences.
export class Party {
  constructor(game, settings, ui, controls, hooks) {
    Object.assign(this, { game, settings, ui, controls, hooks });
    this.lan = !!document.querySelector('meta[name=midnight-lan]');
    this.panel = new RoomPanel(this, ui);
    this.stage = 'idle';
    this.round = 0;
    this.generation = 0;
    this.members = [];
    this.id = null;
    this.liteInvite = false;
  }
  get host() {
    return this.id === 0;
  }
  get seat() {
    return this.members.findIndex((m) => m.id === this.id);
  }
  get guest() {
    return this.id > 0;
  }
  get playing() {
    return this.stage === 'match';
  }
  get loading() {
    return this.stage === 'loading';
  }
  get ready() {
    return this.members.length > 1 && this.members.every((m) => m.online) && !this.disconnected;
  }
  get alpha() {
    return ((delay() - this.arrival) * tickRate) / (1000 * interval);
  }
  openInvite() {
    if (!this.lan) {
      if (location.hash.startsWith('#MZ3Q')) {
        const code = location.hash.slice(1);
        setHash('');
        this.panel.join(code);
      }
      return;
    }
    const code = location.hash.match(/^#room=(\d{6})$/)?.[1];
    if (!code) return;
    let token;
    try {
      token = sessionStorage.getItem('mz-seat-' + code);
    } catch {}
    this.connect(code, token);
  }
  makeLink() {
    const Link = this.lan ? SocketLink : DirectLink;
    const link = (this.link = new Link((m) => {
      if (this.link !== link) return;
      try {
        this.receive(m);
      } catch (e) {
        console.warn('Invalid room message', this.stage, m.t, m.data?.k, e.message, e.stack?.slice(0, 410));
        if (!this.host) this.leave('联机数据不一致，请重新加入相同版本的房间');
      }
    }));
    return link;
  }
  connect(code = '', token = '') {
    this.panel.busy('正在连接房间…');
    const link = this.makeLink();
    try {
      link.connect(code, token);
    } catch {
      this.leave('无法连接，请检查电脑上的局域网服务');
    }
  }
  async exchange(kind, fn) {
    const link = this.link;
    const run = ++this.generation;
    const invitation = kind === 'invite';
    this.panel.busy(invitation ? '正在生成邀请…' : kind === 'accept' ? '正在生成回执…' : '正在直连…');
    let timer;
    try {
      const timeout = new Promise((_, bad) => {
        timer = setTimeout(() => bad(new Error('直连超时，请尝试用电脑开房')), 12300);
      });
      const code = await Promise.race([fn(), timeout]);
      if (this.generation !== run || this.link !== link || this.panel.page !== 'busy') return;
      if (code) {
        this.code = code;
        this.panel.direct(!invitation);
      }
    } catch (e) {
      if (this.generation !== run || this.link !== link) return;
      const why = e.name === 'Error' ? e.message : '当前浏览器未能建立直连，请检查联机码或用电脑开房。';
      if (!this.host) {
        this.leave();
        this.panel.join();
      } else if (kind === 'reply' && link.peers.has(this.pending)) this.panel.direct();
      else {
        this.cancelInvite();
        this.panel.room();
      }
      this.panel.directError(why);
    } finally {
      clearTimeout(timer);
    }
  }
  cancelInvite() {
    this.generation++;
    if (this.pending) this.link?.drop(this.pending);
    this.pending = 0;
    this.code = '';
  }
  back() {
    const p = this.panel;
    if (p.page === 'qr') {
      if (p.previous === 'share') p.share();
      else p.direct(p.previous === 'answer');
      if (p.prefill && document.getElementById('netIn')) document.getElementById('netIn').value = p.prefill;
      return;
    }
    if (p.page === 'result') return;
    if (p.page === 'share') {
      p.room();
      return;
    }
    if (this.host && this.stage === 'lobby' && p.page !== 'lobby') {
      this.cancelInvite();
      p.room();
      return;
    }
    if (['join', 'help'].includes(p.page)) {
      p.entry();
      return;
    }
    if (p.page === 'busy' && this.loading && this.host) return this.lobby();
    if (p.page === 'busy' || p.page === 'answer') {
      this.leave();
      p.entry();
      return;
    }
    this.leave();
  }
  command(cmd) {
    const [, action, arg] = cmd.split('-');
    const p = this.panel;
    switch (action) {
      case undefined:
        return p.entry();
      case 'help':
        if (this.pending) this.cancelInvite();
        return p.help();
      case 'back':
        return this.back();
      case 'leave':
        return this.leave();
      case 'create':
        if (this.link) return;
        if (this.lan) return this.connect();
        this.liteInvite = this.ui.lite;
        this.makeLink();
        return this.welcome({ id: 0, peers: [0] });
      case 'join':
        return p.join();
      case 'accept': {
        const text = input();
        if (!text) return p.note(this.lan ? '请输入六位房间号' : '请粘贴邀请链接或扫码');
        if (this.lan) {
          if (!/^\d{6}$/.test(text)) return p.note('房间号是六位数字');
          return this.connect(text);
        }
        const link = this.makeLink();
        return this.exchange('accept', () => link.accept(text));
      }
      case 'copy':
        return p.copy();
      case 'scan':
        return p.scan();
      case 'stop':
        return p.stopScan();
      case 'enlarge':
        return p.enlarge();
      case 'share':
        return p.share();
      case 'address':
        if (!this.lan || this.link?.bases?.length < 2) return;
        this.link.choice = (this.link.choice + 1) % this.link.bases.length;
        return p.share();
      case 'lite':
        this.liteInvite = !this.liteInvite;
        if (this.lan) return p.share();
        return p.direct();
      case 'invite': {
        if (this.lan || !this.host || this.stage !== 'lobby') return;
        this.pending = [1, 2, 3].find((i) => !this.members.some((m) => m.id === i));
        if (!this.pending) return;
        return this.exchange('invite', () => this.link.invite(this.pending));
      }
      case 'reply': {
        const reply = input();
        if (!reply) return p.note('请先粘贴朋友的回执或扫码');
        return this.exchange('reply', () => this.link.reply(reply));
      }
      case 'cat':
        if (this.stage !== 'lobby') return;
        if (this.guest) {
          const skin = Number(arg);
          if (!coats[skin] || this.disconnected || this.hostAway || !p.selecting(skin)) return;
          return this.link.send({ k: 'cat', skin });
        }
        if (changeCat(this.members, this.id, Number(arg))) this.updateRoom();
        return;
      case 'room':
        if (this.host) this.lobby();
        return;
      case 'start':
      case 'again':
        if (this.host && this.ready && ['lobby', 'result'].includes(this.stage)) this.start();
        return;
    }
    if (!this.host || this.stage !== 'lobby') return;
    if (action === 'map') this.config.map = (this.config.map + 1) % maps.length;
    if (action === 'laps' && [1, 2, 3].includes(Number(arg))) this.config.laps = Number(arg);
    if (action === 'mode' && availableModes(this.members.length).some(([key]) => key === arg))
      this.config.mode = arg;
    this.updateRoom();
  }
  leave(reason = '') {
    const inGame = this.game.multiplayer;
    this.generation++;
    clearTimeout(this.loadTimer);
    clearTimeout(this.waitRoom);
    this.link?.close();
    this.link = null;
    this.id = null;
    this.pending = 0;
    this.code = '';
    this.members = [];
    this.disconnected = this.hostAway = false;
    this.stage = 'idle';
    this.controls.clear();
    this.panel.hide();
    if (this.lan && location.hash.startsWith('#room=')) setHash('');
    if (inGame) this.hooks.home();
    if (reason) this.panel.entry(reason);
  }
  descriptor(k) {
    return { k, v: version, members: this.members, config: this.config, r: this.round };
  }
  announceRoom() {
    // Only registered seats may see this roster. Several devices can send
    // their hello messages on adjacent frames, especially on a host reload.
    for (const m of this.members) if (m.id && m.online) this.link.send(this.descriptor('room'), m.id);
  }
  updateRoom() {
    if (this.host) this.announceRoom();
    // Receiving a skin update must not close an invitation being scanned.
    if (['lobby', 'entry'].includes(this.panel.page) || (this.panel.page === 'busy' && !this.pending))
      this.panel.room();
  }
  lobby() {
    this.generation++;
    clearTimeout(this.loadTimer);
    clearTimeout(this.waitRoom);
    if (this.host) {
      this.link.lock?.(false);
      this.members = this.members.filter((m) => !m.left);
    }
    this.stage = 'lobby';
    this.panel.hide();
    if (this.game.multiplayer) this.hooks.home();
    if (this.host) this.announceRoom();
    this.panel.room();
  }
  hello() {
    this.link.send({ k: 'hi', v: version, skin: this.members[this.seat]?.skin ?? this.settings.skin }, 0);
    if (this.stage === 'idle') {
      clearTimeout(this.waitRoom);
      this.waitRoom = setTimeout(() => this.leave('房主没有回应，请稍后重新加入'), 30000);
    }
  }
  welcome(m) {
    this.id = m.id;
    this.disconnected = false;
    if (this.lan) setHash('#room=' + this.link.code);
    if (this.host) {
      if (this.stage === 'idle') {
        const { map, level, laps, skin } = this.settings;
        this.config = { mode: 'battle', map, level, laps };
        addMember(this.members, 0, skin);
        this.lobby();
      } else {
        for (const member of this.members) {
          member.online = m.peers.includes(member.id);
          member.left = !!m.reserved && !m.reserved.includes(member.id);
        }
        if (this.stage === 'lobby') {
          this.members = this.members.filter((m) => !m.left);
          this.updateRoom();
        } else if (this.playing || this.stage === 'result') this.publish();
      }
    } else {
      this.hostAway = !m.peers?.includes(0);
      if (!this.game.multiplayer) this.panel.busy('正在进入房间…');
      this.hello();
    }
  }
  receive(m) {
    switch (m.t) {
      case 'welcome':
        return this.welcome(m);
      case 'closed':
        return this.leave(m.why);
      case 'retry':
        this.disconnected = true;
        this.controls.clear();
        if (this.host && this.playing && !this.game.paused) this.hooks.pause();
        if (this.panel.page === 'lobby') this.panel.room();
        this.status();
        return;
      case 'failed':
        if (this.pending === m.id) {
          this.cancelInvite();
          this.panel.room();
          this.panel.directError('直连失败。请检查双方是否在同一 Wi-Fi，或换用 Chrome。');
        }
        return;
      case 'joined':
        if (this.guest && m.id === 0) {
          this.hostAway = false;
          this.hello();
        }
        return;
      case 'away':
      case 'gone': {
        if (this.guest) {
          if (m.id === 0) {
            this.hostAway = true;
            this.controls.clear();
            this.status();
          }
          return;
        }
        const member = this.members.find((u) => u.id === m.id);
        if (!member) {
          if (m.id === this.pending) this.receive({ t: 'failed', id: m.id });
          return;
        }
        member.online = false;
        member.left = m.t === 'gone';
        if (this.stage === 'lobby') {
          if (member.left) this.members = this.members.filter((u) => u.id !== m.id);
          this.updateRoom();
        } else {
          const seat = this.members.indexOf(member);
          this.remote[seat] = {};
          this.link.send({ k: 'presence', id: m.id, online: false });
          if (this.stage === 'result') this.panel.result(this.game);
          this.status();
        }
        return;
      }
      case 'msg':
        if (!m.data || typeof m.data !== 'object') return;
        if (this.host && m.from > 0) return this.request(m.from, m.data);
        if (this.guest && m.from === 0) return this.read(m.data);
    }
  }
  request(id, data) {
    if (data.k === 'hi') {
      if (data.v !== version) {
        this.link.send({ k: 'version' }, id);
        return;
      }
      if (this.stage === 'lobby') {
        addMember(this.members, id, data.skin);
        if (this.config.mode === 'duel' && this.members.length > 2) this.config.mode = 'battle';
        if (this.pending === id) {
          this.pending = 0;
          this.code = '';
          this.panel.room();
        }
        this.updateRoom();
        return;
      }
      const member = this.members.find((m) => m.id === id);
      if (!member) {
        this.link.send({ k: 'late' }, id);
        return;
      }
      member.online = true;
      member.left = false;
      this.link.send({ k: 'presence', id, online: true });
      this.link.send(this.descriptor('start'), id);
      if (this.stage === 'result') this.panel.result(this.game);
      return;
    }
    const seat = this.members.findIndex((m) => m.id === id && m.online);
    if (seat < 1) return;
    if (this.stage === 'lobby') {
      if (data.k === 'cat') {
        changeCat(this.members, id, data.skin);
        this.updateRoom();
      }
      return;
    }
    if (data.r !== this.round) return;
    if (data.k === 'ready') {
      if (this.loading) {
        this.loaded.add(id);
        this.checkReady();
      } else this.publish(id);
    } else if (data.k === 'drive' && this.playing && !this.game.paused) {
      this.remote[seat] = readInput(data.buttons, this.remote[seat]);
      this.lastSeen[seat] = delay();
    }
  }
  read(data) {
    if (data.k === 'version') return this.leave('游戏版本不同，请双方刷新后再加入');
    if (data.k === 'late') return this.leave('游戏已开始，请等房主回到大厅');
    if (data.k === 'presence') {
      const member = this.members.find((m) => m.id === data.id);
      if (member) member.online = data.online === true;
      return;
    }
    if (data.k === 'start' || data.k === 'room') {
      if (data.v !== version) return this.leave('游戏版本不同，请双方刷新后再加入');
      clearTimeout(this.waitRoom);
      this.hostAway = false;
      Object.assign(this, parseRoom(data, this.id));
      if (data.k === 'room') {
        if (this.stage === 'lobby') this.updateRoom();
        else this.lobby();
        return;
      }
      if (!Number.isSafeInteger(data.r) || data.r < 1 || data.r > 1e8 || this.members.length < 2)
        throw new Error('房间信息无效');
      if (this.game.multiplayer && this.stage !== 'loading' && this.round === data.r) {
        this.link.send({ k: 'ready', r: this.round }, 0);
        return;
      }
      this.round = data.r;
      this.prepare();
      return;
    }
    if (data.k !== 'frame' || data.r !== this.round || !this.prepared || !this.game.multiplayer) return;
    const first = this.loading;
    if (first) {
      clearTimeout(this.loadTimer);
      this.stage = 'match';
      this.controls.clear();
      this.panel.hide();
    }
    const g = this.game;
    this.arrival = delay();
    this.hooks.capture();
    restore(g, data.state);
    if (g.paused !== !!data.paused) {
      this.controls.clear();
      this.sent = '';
      g.paused = !!data.paused;
    }
    this.hooks.received(first);
    if (Array.isArray(data.events))
      for (const evt of data.events.slice(0, 64)) {
        const e = decodeEvent(g, evt);
        if (e) g.onEvent(e);
      }
    this.status();
    if (g.phase === 'result' && this.stage !== 'result') this.complete();
  }
  start() {
    this.link.lock?.(true);
    this.round++;
    this.link.send(this.descriptor('start'));
    this.prepare();
  }
  async prepare() {
    const run = ++this.generation;
    this.stage = 'loading';
    this.events = [];
    this.remote = [];
    this.lastSeen = [];
    this.loaded = new Set();
    this.prepared = false;
    this.sent = '';
    this.lastSend = 0;
    this.arrival = 0;
    this.frame = 0;
    this.lastPhase = '';
    this.panel.hide();
    clearTimeout(this.loadTimer);
    this.loadTimer = setTimeout(
      () => {
        if (run !== this.generation) return;
        if (this.host) {
          this.lobby();
          this.panel.note('有玩家载入超时，请检查连接，或使用轻量版。');
        } else this.leave('房主没有开始游戏，请检查连接');
      },
      this.host ? 20000 : 26000
    );
    try {
      const painting = this.hooks.prepare({
        ...this.config,
        seats: this.members.map((m) => m.skin),
        seat: this.seat,
        r: this.round,
      });
      this.panel.busy('正在进入' + maps[this.config.map].name + '…');
      await painting;
      if (this.generation !== run) return;
      this.prepared = true;
      this.panel.busy(this.host ? '等待朋友载入…' : '等待房主开局…');
      if (this.host) {
        this.loaded.add(0);
        this.checkReady();
      } else this.link.send({ k: 'ready', r: this.round }, 0);
    } catch (e) {
      if (this.generation !== run) return;
      console.warn('Loading room failed', e);
      if (this.host) {
        this.lobby();
        this.panel.note('载入失败，请调低画质或尝试轻量版');
      } else this.leave('无法载入，请切换到轻量版再加入');
    }
  }
  checkReady() {
    if (!this.loading || !this.ready || !this.members.every((m) => this.loaded.has(m.id))) return;
    clearTimeout(this.loadTimer);
    this.stage = 'match';
    this.controls.clear();
    this.panel.hide();
    this.hooks.received(true);
    this.publish();
  }
  complete() {
    this.stage = 'result';
    if (this.game.field) this.hooks.score();
    this.controls.clear();
    this.panel.result(this.game);
  }
  collect(event) {
    if (!this.host || !this.playing || this.events.length >= 64) return;
    const packed = encodeEvent(this.game, event);
    if (packed) this.events.push(packed);
  }
  inputs() {
    const now = delay();
    for (let i = 1; i < this.remote.length; i++) {
      if (this.remote[i] && now - this.lastSeen[i] > 440) this.remote[i] = null;
    }
    return this.remote;
  }
  afterStep() {
    for (const c of this.remote) if (c) c.jump = c.paw = c.meow = c.chatter = c.dodge = false;
    if (++this.frame >= interval || this.game.phase !== this.lastPhase) this.publish();
    if (this.game.phase === 'result') this.complete();
  }
  publish(to = -1) {
    const g = this.game;
    if (!this.host || !(this.playing || this.stage === 'result')) return;
    const events = to < 0 ? this.events : [];
    this.link.send({ k: 'frame', r: this.round, paused: g.paused, state: snapshot(g), events }, to);
    if (to < 0) {
      this.events = [];
      this.frame = 0;
      this.lastPhase = g.phase;
      if (g.paused) this.remote = [];
    }
    this.status();
  }
  sendDrive(neutral = false) {
    if (!this.guest || !this.playing) return;
    const g = this.game;
    const idle = neutral || !!this.ui.modal || document.hidden || this.hostAway || g.paused;
    const values = encodeInput(idle ? {} : this.controls.read(), idle ? {} : g.pressed, g.cameraYaw);
    const signature = values.join(',');
    const now = delay();
    const tap = values[2] & (56 | 64 | 1024);
    if (!tap && !neutral && now - this.lastSend < (signature === this.sent ? 124 : 15)) return;
    this.lastSend = now;
    this.sent = signature;
    this.link.send({ k: 'drive', r: this.round, buttons: values }, 0);
    g.pressed = {};
  }
  status() {
    const node = this.ui.cache?.onlineStatus;
    if (!this.playing || !node) return;
    const g = this.game;
    const asleep = this.guest && this.arrival && delay() - this.arrival > 2600 && !g.paused;
    const away = this.members.find((m) => !m.online);
    const text = this.disconnected
      ? '网络断开，正在重连…'
      : this.hostAway || asleep
        ? '等待房主恢复连接…'
        : this.guest && g.paused
          ? '房主暂停了游戏'
          : g.phase === 'playing' && g.deadline
            ? (g.player.finish ? '已冲线，等待其他猫咪' : '冲线倒计时') +
              ' · ' +
              Math.max(0, Math.ceil(g.deadline - g.elapsed)) +
              ' 秒'
            : away
              ? coats[away.skin].name + ' 已离线'
              : '';
    node.hidden = !text;
    if (text !== node.textContent) node.textContent = text;
  }
}
