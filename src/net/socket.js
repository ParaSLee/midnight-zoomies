// The LAN companion serves the game on the same origin as this websocket.
// The token stays in the current tab. Invitations include the room number
// only and never grant another browser the guest's seat or host privileges.
export class SocketLink {
  constructor(receive) {
    this.receive = receive;
    this.lan = true;
    this.id = null;
    this.code = '';
    this.token = '';
  }
  connect(code = '', token = '') {
    this.code = code;
    this.token = token;
    this.open();
  }
  open() {
    if (this.closed) return;
    const ws = (this.socket = new WebSocket('ws://' + location.host + '/play'));
    const registered = !!this.token;
    const timeout = setTimeout(() => {
      if (ws.readyState !== 1) ws.close();
    }, 5300);
    ws.onopen = () => {
      clearTimeout(timeout);
      ws.send(JSON.stringify({ t: 'open', create: !this.code, code: this.code, token: this.token }));
    };
    ws.onmessage = (e) => {
      if (this.closed || this.socket !== ws) return;
      let m;
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      if (m.t === 'welcome') {
        this.id = m.id;
        this.token = m.token;
        this.code = m.code;
        this.base = m.base;
        this.bases = m.bases || [m.base];
        this.choice = 0;
        this.until = 0;
        this.attempts = 0;
        m.resumed = registered;
        try {
          sessionStorage.setItem('mz-seat-' + this.code, this.token);
        } catch {}
      }
      if (m.t === 'closed') {
        this.closed = true;
        this.forget();
      }
      this.receive(m);
    };
    ws.onerror = () => ws.close();
    ws.onclose = () => {
      clearTimeout(timeout);
      if (this.closed || this.socket !== ws) return;
      if (this.token) {
        const now = performance.now();
        this.until ||= now + 26000;
        if (now < this.until) {
          this.receive({ t: 'retry' });
          this.timer = setTimeout(() => this.open(), Math.min(2500, 375 * (1 + this.attempts++)));
          return;
        }
      }
      this.closed = true;
      this.receive({
        t: 'closed',
        why: this.token ? '连接超时，请重新加入房间' : '无法连接，请检查电脑上的局域网服务',
      });
    };
  }
  lock(locked) {
    this.post({ t: 'lock', locked });
  }
  post(msg) {
    const ws = this.socket;
    if (!this.closed && ws?.readyState === 1 && ws.bufferedAmount < 192 * 1024) ws.send(JSON.stringify(msg));
  }
  send(data, to = -1) {
    this.post({ t: 'msg', to, data });
  }
  forget() {
    try {
      sessionStorage.removeItem('mz-seat-' + this.code);
    } catch {}
  }
  close() {
    this.post({ t: 'bye' });
    this.closed = true;
    this.forget();
    clearTimeout(this.timer);
    this.socket?.close();
  }
}
