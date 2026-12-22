// Standalone LAN relay. Only serve the release allowlist, never the checkout,
// development server, source assets or the local reference photos and movie.
import { releaseFiles } from './lan-assets.mjs';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { extname } from 'node:path';
import { createServer } from 'node:http';
import { randomBytes, randomInt } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { WebSocketServer, WebSocket } from 'ws';
import { spawn } from 'node:child_process';
import QRCode from 'qrcode/lib/core/qrcode.js';
import terminal from 'qrcode/lib/renderer/terminal/terminal-small.js';

const folder = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const addresses = () =>
  Object.values(networkInterfaces())
    .flat()
    .filter(
      (i) =>
        !i.internal &&
        i.family === 'IPv4' &&
        /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(i.address)
    )
    .map((i) => i.address);
const write = (client, packet) => {
  if (client?.readyState === WebSocket.OPEN && client.bufferedAmount < 256 * 1024)
    client.send(JSON.stringify(packet));
};

export async function createLan({ port = 4174, host = '0.0.0.0', grace = 30000, root = folder } = {}) {
  const pages = new Map();
  const types = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mp3': 'audio/mpeg',
    '.webp': 'image/webp',
    '.png': 'image/png',
    '.txt': 'text/plain; charset=utf-8',
  };
  // Compress once, then share the result between all seats and reloads.
  await Promise.all(
    (await releaseFiles(root)).map(async (name) => {
      const type = types[extname(name)];
      let body = await readFile(resolve(root, name));
      if (name.endsWith('.html')) {
        body = Buffer.from(
          body.toString('utf8').replace('<head>', '<head><meta name="midnight-lan" content="1">')
        );
      }
      const compressed = type.startsWith('text/') ? gzipSync(body, { level: 4 }) : null;
      const etag = 'W/"' + createHash('sha256').update(body).digest('hex').slice(0, 24) + '"';
      const cache =
        name.endsWith('.html') || name === 'icon.png' || name === 'licenses.txt'
          ? 'private, no-cache'
          : 'private, max-age=86400, immutable';
      pages.set('/' + name, { body, type, etag, cache, compressed });
    })
  );
  pages.set('/', pages.get('/index.html'));
  const hosts = new Set(['localhost', '127.0.0.1', ...addresses()]);
  if (host !== '0.0.0.0') hosts.add(host);
  const rooms = new Map();
  const allowed = (req) => hosts.has(req.headers.host?.split(':')[0]);
  const server = createServer((req, res) => {
    const file = pages.get(req.url.split('?')[0]);
    if (!allowed(req) || !file || !['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(404);
      res.end();
      return;
    }
    const { type, etag, cache, compressed } = file;
    const useGzip =
      compressed &&
      /(?:^|,)\s*gzip\s*(?:;q=(?!0(?:\.0*)?\s*(?:,|$))[\d.]+\s*)?(?:,|$)/i.test(
        req.headers['accept-encoding'] || ''
      );
    const body = useGzip ? compressed : file.body;
    const headers = {
      'Content-Type': type,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': cache,
      ETag: etag,
      Vary: 'Accept-Encoding',
      'Referrer-Policy': 'no-referrer',
    };
    if (req.headers['if-none-match'] === etag) return res.writeHead(304, headers).end();
    if (useGzip) headers['Content-Encoding'] = 'gzip';
    res.writeHead(200, { ...headers, 'Content-Length': body.length });
    res.end(req.method === 'HEAD' ? undefined : body);
  });
  const sockets = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: 49152 });
  server.on('upgrade', (req, socket, head) => {
    if (
      !allowed(req) ||
      req.url !== '/play' ||
      req.headers.origin !== 'http://' + req.headers.host ||
      sockets.clients.size >= 80
    ) {
      socket.destroy();
      return;
    }
    sockets.handleUpgrade(req, socket, head, (ws) => sockets.emit('connection', ws, req));
  });
  function dismiss(room, user, reason = 'leave') {
    if (!room || room.members.get(user.id) !== user) return;
    clearTimeout(user.timer);
    room.members.delete(user.id);
    if (!user.id) {
      rooms.delete(room.code);
      for (const peer of room.members.values()) {
        clearTimeout(peer.timer);
        write(peer.socket, { t: 'closed', why: '房主已关闭房间' });
        peer.socket?.close();
      }
      room.members.clear();
    } else write(room.members.get(0)?.socket, { t: 'gone', id: user.id, reason });
    user.socket?.close();
  }
  sockets.on('connection', (ws, req) => {
    ws.alive = true;
    ws.on('pong', () => {
      ws.alive = true;
    });
    ws.on('error', () => ws.terminate());
    let room,
      user,
      window = 0,
      count = 0;
    const timeout = setTimeout(() => {
      if (!user) ws.close();
    }, 7500);
    const fail = (why) => {
      write(ws, { t: 'closed', why });
      ws.close();
    };
    ws.on('message', (data, binary) => {
      if (binary || ws.readyState !== WebSocket.OPEN) return;
      const s = Math.floor(Date.now() / 1000);
      if (s !== window) {
        window = s;
        count = 0;
      }
      if (++count > 180) return fail('输入过于频繁，请重新连接');
      let m;
      try {
        m = JSON.parse(data.toString());
      } catch {
        return fail('消息格式不正确');
      }
      if (!m || typeof m !== 'object') return;
      if (!user) {
        if (m.t !== 'open' || data.length > 350) return fail('无法识别房间请求');
        if (m.create === true) {
          if (rooms.size >= 20) return fail('房间已满，请稍后再试');
          let code;
          do {
            code = String(randomInt(100000, 1000000));
          } while (rooms.has(code));
          room = { code, members: new Map(), locked: false };
          rooms.set(code, room);
        } else {
          room = rooms.get(m.code);
          if (!room) return fail('找不到这个房间，请核对六位房间号');
        }
        let id = 0;
        if (m.token && !m.create) {
          user = [...room.members.values()].find((u) => u.token === m.token && !u.socket);
          if (!user) return fail('座位已过期，请重新加入');
          clearTimeout(user.timer);
          id = user.id;
        } else {
          if (!m.create) {
            if (room.locked) return fail('游戏已开始，等房主回到大厅再加入');
            id = [1, 2, 3].find((i) => !room.members.has(i));
            if (!id) return fail('四个座位已满');
          }
          user = { id, token: randomBytes(18).toString('base64url') };
          room.members.set(id, user);
        }
        clearTimeout(timeout);
        user.socket = ws;
        const local = ['localhost', '127.0.0.1'].includes(req.headers.host.split(':')[0]);
        // Only a browser on the serving computer gets a list of network
        // interfaces. Devices arriving over Wi-Fi already know a working URL.
        const bases =
          local && host === '0.0.0.0'
            ? addresses().map((ip) => 'http://' + ip + ':' + server.address().port + '/')
            : ['http://' + req.headers.host + '/'];
        const base = bases[0] || 'http://' + req.headers.host + '/';
        write(ws, {
          t: 'welcome',
          id,
          code: room.code,
          token: user.token,
          base,
          bases,
          reserved: [...room.members.keys()],
          peers: [...room.members.values()].filter((u) => u.socket).map((u) => u.id),
        });
        if (id) write(room.members.get(0)?.socket, { t: 'joined', id });
        else
          for (const peer of room.members.values()) if (peer.id) write(peer.socket, { t: 'joined', id: 0 });
        return;
      }
      if (m.t === 'bye') return dismiss(room, user);
      if (m.t === 'lock' && !user.id) room.locked = !!m.locked;
      if (m.t !== 'msg' || !m.data || typeof m.data !== 'object') return;
      // Guests have exactly one route, to the host. Source IDs cannot
      // be forged and guest packets contain input, never world snapshots.
      if (user.id && data.length > 768) return;
      const packet = { t: 'msg', from: user.id, data: m.data };
      if (user.id) write(room.members.get(0)?.socket, packet);
      else
        for (const other of room.members.values())
          if (other.id && (m.to === -1 || m.to === other.id)) write(other.socket, packet);
    });
    ws.on('close', () => {
      clearTimeout(timeout);
      if (user && room?.members.get(user.id) === user && user.socket === ws) {
        user.socket = null;
        for (const peer of room.members.values())
          if (!user.id || !peer.id) write(peer.socket, { t: 'away', id: user.id });
        user.timer = setTimeout(() => dismiss(room, user, 'timeout'), grace);
      }
    });
  });
  const ping = setInterval(() => {
    for (const client of sockets.clients) {
      if (!client.alive) client.terminate();
      else {
        client.alive = false;
        client.ping();
      }
    }
  }, 9000);
  ping.unref();
  const stop = async () => {
    clearInterval(ping);
    for (const r of rooms.values()) {
      for (const u of r.members.values()) clearTimeout(u.timer);
      r.members.clear();
    }
    rooms.clear();
    for (const s of sockets.clients) s.terminate();
    sockets.close();
    await new Promise((done) => server.close(done));
  };
  await new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(port, host, ok);
  });
  return { server, rooms, stop, port: server.address().port };
}

export async function main(root = folder) {
  const port = Number(process.env.PORT || 4174);
  let lan;
  try {
    lan = await createLan({ port, root });
  } catch (e) {
    if (e.code === 'EADDRINUSE') lan = await createLan({ port: 0, root });
    else throw e;
  }
  console.log('\n午夜猫车 · 局域网联机\n本机打开  http://127.0.0.1:' + lan.port + '/\n');
  const list = addresses();
  for (const a of list) console.log('同一 Wi-Fi  http://' + a + ':' + lan.port + '/');
  if (list.length) console.log(terminal.render(QRCode.create('http://' + list[0] + ':' + lan.port + '/')));
  else console.log('还没有找到局域网地址。请让电脑和手机连接同一 Wi-Fi。');
  console.log('选择「联机」创建房间，再让朋友扫房间里的二维码。关闭此窗口或按 Ctrl+C 结束服务。');
  if (process.argv.includes('--open')) {
    const url = 'http://127.0.0.1:' + lan.port + '/';
    const [cmd, ...args] =
      process.platform === 'darwin'
        ? ['open', url]
        : process.platform === 'win32'
          ? ['rundll32.exe', 'url.dll,FileProtocolHandler', url]
          : ['xdg-open', url];
    const child = spawn(cmd, args, { stdio: 'ignore' });
    child.on('error', () => console.log('请在浏览器打开 ' + url));
    child.unref();
  }
  process.once('SIGINT', () => lan.stop());
  process.once('SIGTERM', () => lan.stop());
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main(process.argv.includes('--site') ? resolve(folder, '.shots/site') : folder).catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
