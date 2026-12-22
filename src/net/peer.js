// On a static host, the broker exchanges WebRTC descriptions. Only the host
// assigns seats. Game packets travel directly, never via TURN or the broker.
const prefix = 'midnight-zoomies-v5-';
const label = 'mz5',
  reverseRequest = 'mz5-invite',
  reverseLink = 'mz5-host';
const options = (label) => ({ label, reliable: true, serialization: 'raw' });
const timeout = '直连超时，请确认在同一 Wi-Fi，或用电脑开房';
const offline = '连不上房间服务。请检查网络，或在同一 Wi-Fi 下用电脑开房';
const denied = {
  full: '房间已满，最多可同时加入四只猫',
  locked: '这局已开始，请等房主回到大厅',
};
export function roomCode(text) {
  const value = String(text || '').trim();
  if (value.length > 1024) return '';
  if (/^\d{6}$/.test(value)) return value;
  if (!/^(?:https?:\/\/|#room=)/i.test(value)) return '';
  return value.match(/#room=(\d{6})$/)?.[1] || '';
}
function randomDigits() {
  return String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
}
export class DirectLink {
  constructor(receive, page = location) {
    this.receive = receive;
    this.lan = false;
    this.peers = new Map();
    this.choice = 0;
    this.bases = [
      page.protocol === 'file:'
        ? 'https://paraslee.github.io/midnight-zoomies/'
        : new URL('.', page.href).href,
    ];
    this.retries = this.attempts = 0;
  }
  connect(code = '') {
    this.host = !code;
    this.code = code || randomDigits();
    this.timer = setTimeout(() => this.fail(this.open ? timeout : offline), 18000);
    if (!window.RTCPeerConnection) return this.fail('这个浏览器不支持网页直连，请用电脑开房');
    import('peerjs').then(({ Peer }) => this.register(Peer)).catch(() => this.fail(offline));
  }
  register(Peer) {
    if (this.closed) return;
    const hostName = prefix + this.code;
    const id = this.host ? hostName : prefix + 'cat-' + randomDigits() + randomDigits();
    const peer = (this.peer = new Peer(id, {
      secure: true,
      debug: 0,
      // Safari and Firefox may hide local addresses behind mDNS.
      // A STUN candidate gives ICE another path without relaying the match.
      config: { iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }], bundlePolicy: 'max-bundle' },
    }));
    const active = () => !this.closed && this.peer === peer;
    peer.on('open', () => {
      if (!active()) return;
      clearTimeout(this.reconnect);
      if (this.open) {
        if (this.host) this.receive({ t: 'signalling', online: true });
        return;
      }
      this.open = true;
      if (this.host) {
        clearTimeout(this.timer);
        this.id = 0;
        this.receive({ t: 'welcome', id: 0, peers: [0] });
      } else this.dial();
    });
    peer.on('connection', (channel) => {
      if (!active() || channel.serialization !== 'raw') return channel.close();
      if (!this.host) {
        // Only an invited return offer from the selected host may replace
        // a pending request. Never replace a player already in the lobby.
        const pending = this.peers.get(0);
        if (
          channel.peer !== hostName ||
          channel.label !== reverseLink ||
          !pending ||
          pending.joined ||
          pending.channel.label !== reverseRequest
        )
          return channel.close();
        this.drop(0);
        return this.attach(channel, 0);
      }
      if (![label, reverseRequest].includes(channel.label) || !channel.peer.startsWith(prefix + 'cat-'))
        return channel.close();
      // A retry from the same broker-issued ID replaces its unfinished
      // connection. Do not fill multiple seats with a single phone.
      for (const old of this.peers.values()) {
        if (old.channel.peer !== channel.peer) continue;
        if (old.joined) return channel.close();
        this.drop(old.id);
      }
      // In mixed-browser rooms, ICE can sometimes only nominate a path
      // in one direction. The guest can ask us to initiate the next offer.
      if (channel.label === reverseRequest) {
        const request = channel;
        setTimeout(() => request.close(), 3400);
        try {
          channel = peer.connect(request.peer, options(reverseLink));
        } catch {
          return;
        }
        if (!channel) return;
      }
      const slot = [1, 2, 3].find((i) => !this.peers.has(i));
      if (this.locked || !slot) {
        const timer = setTimeout(() => channel.close(), 6000);
        channel.on('open', () => {
          clearTimeout(timer);
          channel.send(JSON.stringify({ refuse: this.locked ? 'locked' : 'full' }));
          setTimeout(() => channel.close(), 800);
        });
        return;
      }
      this.attach(channel, slot);
    });
    peer.on('call', (call) => call.close());
    peer.on('error', (e) => {
      if (!active()) return;
      if (e.type === 'unavailable-id' && !this.open && this.retries++ < 3) {
        this.peer = null;
        peer.destroy();
        if (this.host) this.code = randomDigits();
        this.register(Peer);
        return;
      }
      if (!this.host && e.type === 'peer-unavailable')
        return this.fail('找不到这个房间，请核对房间号或让房主重新开房');
      if (!this.open) this.fail(offline);
    });
    // A signal-server outage should never interrupt an existing match.
    peer.on('disconnected', () => {
      if (!active() || !this.host || !this.open) return;
      this.receive({ t: 'signalling', online: false });
      const retry = () => {
        if (!active() || !peer.disconnected || peer.destroyed) return;
        try {
          peer.reconnect();
        } catch {}
        this.reconnect = setTimeout(retry, 4500);
      };
      clearTimeout(this.reconnect);
      this.reconnect = setTimeout(retry, 1700);
    });
  }
  dial() {
    if (this.closed) return;
    this.attempts++;
    try {
      const channel = this.peer.connect(
        prefix + this.code,
        options(this.attempts === 2 ? reverseRequest : label)
      );
      if (channel) return this.attach(channel, 0);
    } catch {}
    this.fail(timeout);
  }
  attach(channel, id) {
    const link = { channel, id, joined: false };
    this.peers.set(id, link);
    const active = () => !this.closed && this.peers.get(id) === link;
    const lost = () => {
      if (!active()) return;
      this.drop(id);
      // Retry only an unfinished ICE exchange, never an accepted seat.
      if (!this.host && !link.joined && this.attempts < 3 && !this.peer.disconnected) {
        this.retry = setTimeout(() => this.dial(), 210);
        return;
      }
      if (!this.host) this.fail(link.joined ? '已离开房间，房主可能已下线' : timeout);
      else if (link.joined) this.receive({ t: 'gone', id });
    };
    link.timer = setTimeout(lost, this.host ? 8300 : 4320);
    channel.on('open', () => {
      if (!active() || !this.host) return;
      if (this.locked) {
        channel.send(JSON.stringify({ refuse: 'locked' }));
        return;
      }
      channel.send(JSON.stringify({ seat: id }));
    });
    channel.on('data', (raw) => {
      if (!active() || typeof raw !== 'string' || raw.length > (this.host ? 768 : 49152)) return;
      let data;
      try {
        data = JSON.parse(raw);
      } catch {
        return;
      }
      if (!data || typeof data !== 'object' || Array.isArray(data)) return;
      if (!link.joined) {
        if (this.host) {
          if (data.k !== 'hi') return;
          if (this.locked) {
            channel.send(JSON.stringify({ refuse: 'locked' }));
            return;
          }
        } else {
          if (typeof data.refuse === 'string' && Object.prototype.hasOwnProperty.call(denied, data.refuse))
            return this.fail(denied[data.refuse]);
          if (![1, 2, 3].includes(data.seat)) return;
          this.id = data.seat;
        }
        link.joined = true;
        clearTimeout(link.timer);
        if (!this.host) {
          clearTimeout(this.timer);
          return this.receive({ t: 'welcome', id: this.id, peers: [0, this.id] });
        }
        this.receive({ t: 'joined', id });
      }
      this.receive({ t: 'msg', from: id, data });
    });
    channel.on('close', lost);
    channel.on('error', lost);
    channel.on('iceStateChanged', (state) => {
      clearTimeout(link.lost);
      if (state === 'disconnected') link.lost = setTimeout(lost, 9500);
      if (state === 'failed' || state === 'closed') lost();
    });
  }
  lock(locked) {
    this.locked = locked;
  }
  send(data, to = -1) {
    const message = JSON.stringify(data);
    for (const { id, channel, joined } of this.peers.values()) {
      if (
        !joined ||
        (to !== -1 && id !== to) ||
        !channel.open ||
        channel.dataChannel?.bufferedAmount >= 192 * 1024
      )
        continue;
      try {
        channel.send(message);
      } catch {}
    }
  }
  fail(why) {
    if (this.closed) return;
    this.close();
    this.receive({ t: 'closed', why });
  }
  drop(id) {
    const link = this.peers.get(id);
    if (!link) return;
    this.peers.delete(id);
    clearTimeout(link.timer);
    clearTimeout(link.lost);
    link.channel.close();
  }
  close() {
    this.closed = true;
    clearTimeout(this.timer);
    clearTimeout(this.reconnect);
    clearTimeout(this.retry);
    for (const id of this.peers.keys()) this.drop(id);
    this.peer?.destroy();
  }
}
