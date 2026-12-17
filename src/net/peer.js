import { deflateSync, inflateSync, strToU8, strFromU8 } from 'three/examples/jsm/libs/fflate.module.js';

// A static Pages site has no signalling server. Exchange a short-lived
// invitation and reply, both containing only a WebRTC data-channel SDP.
// Only local candidates are gathered. No media track, public relay or STUN.
const codePattern = /(?:^|#)(MZ3[QA][1-3]\.[a-zA-Z0-9_-]{40,3584})$/;
export function readCode(text, kind = 'Q') {
  const v = String(text || '').trim();
  if (v.length > 4496) throw new Error('联机码太长，请重新复制');
  const code = codePattern.exec(v)?.[1];
  if (!code || code[3] !== kind)
    throw new Error(kind === 'Q' ? '请粘贴房主发来的邀请链接' : '请粘贴朋友生成的回执码');
  const id = Number(code[4]);
  let sdp;
  try {
    const binary = atob(code.slice(6).replaceAll('-', '+').replaceAll('_', '/'));
    const data = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    sdp = strFromU8(inflateSync(data, { out: new Uint8Array(16384) }));
  } catch {}
  if (
    !sdp ||
    sdp.length >= 16384 ||
    !sdp.startsWith('v=0') ||
    !sdp.includes('webrtc-datachannel') ||
    !sdp.includes('a=fingerprint:') ||
    /(?:^|\n)m=(?!application)/i.test(sdp)
  )
    throw new Error('联机码已损坏，请复制完整内容');
  return { id, description: { type: kind === 'Q' ? 'offer' : 'answer', sdp } };
}
export function writeCode(id, sdp, kind) {
  const raw = String.fromCharCode(...deflateSync(strToU8(sdp), { level: 7 }));
  const b64 = btoa(raw).replaceAll('/', '_').replaceAll('+', '-').replaceAll('=', '');
  if (b64.length > 3584) throw new Error('网络接口过多，请尝试电脑开房');
  return 'MZ3' + kind + id + '.' + b64;
}

async function gather(pc, desc) {
  await pc.setLocalDescription(desc);
  if (pc.iceGatheringState !== 'complete') {
    await new Promise((ok) => {
      const done = () => {
        pc.removeEventListener('icegatheringstatechange', check);
        clearTimeout(timer);
        ok();
      };
      const check = () => {
        if (pc.iceGatheringState === 'complete') done();
      };
      const timer = setTimeout(done, 3100);
      pc.addEventListener('icegatheringstatechange', check);
      check();
    });
  }
  const sdp = pc.localDescription?.sdp;
  if (!sdp?.includes('a=candidate:')) throw new Error('浏览器没有找到局域网地址，请换浏览器或用电脑开房');
  return sdp;
}
export class DirectLink {
  constructor(receive) {
    this.receive = receive;
    this.lan = false;
    this.id = 0;
    this.peers = new Map();
  }
  connection(id) {
    if (!window.RTCPeerConnection) throw new Error('这个浏览器不支持网页直连，请试试电脑开房');
    const pc = new RTCPeerConnection({ iceServers: [], bundlePolicy: 'max-bundle' });
    const link = { pc, id, connected: false };
    this.drop(id);
    this.peers.set(id, link);
    const active = () => this.peers.get(id) === link;
    const failed = () => {
      if (!active()) return;
      this.drop(id);
      if (!this.id) this.receive({ t: link.connected ? 'gone' : 'failed', id });
      else
        this.receive({ t: 'closed', why: '直连已断开，请让房主重新邀请。在同一 Wi-Fi 下也可用电脑开房。' });
    };
    pc.onconnectionstatechange = () => {
      if (!active()) return;
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') failed();
      else if (pc.connectionState === 'disconnected') {
        clearTimeout(link.lost);
        link.lost = setTimeout(() => {
          if (pc.connectionState === 'disconnected') failed();
        }, 10000);
      } else if (pc.connectionState === 'connected') clearTimeout(link.lost);
    };
    const use = (dc) => {
      if (dc.label !== 'zoomies-v3' || link.dc) {
        dc.close();
        return;
      }
      link.dc = dc;
      dc.onopen = () => {
        if (!active()) return;
        link.connected = true;
        clearTimeout(link.timer);
        if (!this.id) this.receive({ t: 'joined', id });
        else this.receive({ t: 'welcome', id: this.id, peers: [0, this.id] });
      };
      dc.onmessage = (e) => {
        if (!active() || typeof e.data !== 'string' || e.data.length > (this.id ? 49152 : 768)) return;
        let data;
        try {
          data = JSON.parse(e.data);
        } catch {
          return;
        }
        this.receive({ t: 'msg', from: id, data });
      };
      dc.onclose = dc.onerror = failed;
    };
    if (this.id) pc.ondatachannel = (e) => use(e.channel);
    else use(pc.createDataChannel('zoomies-v3', { ordered: true }));
    link.timer = setTimeout(failed, 180000);
    return link;
  }
  async invite(id) {
    const { pc } = this.connection(id);
    const offer = await gather(pc, await pc.createOffer());
    const code = writeCode(id, offer, 'Q');
    const url = new URL(location.href);
    url.searchParams.delete('cat');
    url.hash = code;
    return location.protocol === 'file:' ? code : url.href;
  }
  async accept(text) {
    const { id, description } = readCode(text);
    this.id = id;
    const { pc } = this.connection(0);
    await pc.setRemoteDescription(description);
    const sdp = await gather(pc, await pc.createAnswer());
    return writeCode(id, sdp, 'A');
  }
  async reply(text) {
    const { id, description } = readCode(text, 'A');
    const link = this.peers.get(id);
    if (!link || link.connected) throw new Error('回执与这次邀请不匹配，请生成新邀请');
    await link.pc.setRemoteDescription(description);
    clearTimeout(link.timer);
    link.timer = setTimeout(() => {
      if (!link.connected && this.peers.get(id) === link) {
        this.drop(id);
        this.receive({ t: 'failed', id });
      }
    }, 16600);
  }
  send(data, to = -1) {
    const message = JSON.stringify(data);
    for (const { id, dc } of this.peers.values()) {
      if ((to === -1 || id === to) && dc?.readyState === 'open' && dc.bufferedAmount < 192 * 1024) {
        try {
          dc.send(message);
        } catch {}
      }
    }
  }
  drop(id) {
    const link = this.peers.get(id);
    if (!link) return;
    this.peers.delete(id);
    clearTimeout(link.timer);
    clearTimeout(link.lost);
    link.dc?.close();
    link.pc.close();
  }
  close() {
    for (const id of this.peers.keys()) this.drop(id);
  }
}
