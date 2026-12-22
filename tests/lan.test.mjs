import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { createLan } from '../tools/lan.mjs';

async function room(t, grace = 2200) {
  const lan = await createLan({ host: '127.0.0.1', port: 0, grace });
  t.after(lan.stop);
  const origin = 'http://127.0.0.1:' + lan.port;
  const url = origin.replace('http:', 'ws:') + '/play';
  const open = async (code = '', token = '') => {
    const ws = new WebSocket(url, { origin });
    const queue = [];
    let signal;
    const post = (data) => ws.send(JSON.stringify(data));
    const next = async (type) => {
      for (;;) {
        const index = queue.findIndex((pkt) => !type || pkt.t === type);
        if (index !== -1) return queue.splice(index, 1)[0];
        await new Promise((ok, fail) => {
          const timer = setTimeout(
            () => fail(new Error('Timeout waiting for ' + (type || 'first message'))),
            3000
          );
          signal = () => {
            clearTimeout(timer);
            ok();
          };
        });
      }
    };
    ws.on('message', (d) => {
      queue.push(JSON.parse(d));
      signal?.();
    });
    ws.on('error', () => {});
    await once(ws, 'open');
    post({ t: 'open', create: !code, code, token });
    const reply = await next();
    return { ...reply, ws, queue, post, next };
  };
  return { lan, origin, url, open };
}
test('LAN service exposes only release files and accepts same-origin sockets', async (t) => {
  const { origin, url } = await room(t);
  for (const path of ['/', '/index.html?quality=low', '/lite.html']) {
    const res = await fetch(origin + path);
    assert.equal(res.status, 200);
    assert.ok(
      (await res.text()).startsWith('<!DOCTYPE html>\n<html lang="zh-CN">\n<head><meta name="midnight-lan"')
    );
  }
  const head = await fetch(origin + '/lite.html', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal((await head.arrayBuffer()).byteLength, 0);
  assert.equal(head.headers.get('content-encoding'), 'gzip');
  const tag = head.headers.get('etag');
  assert.ok(tag);
  const cached = await fetch(origin + '/lite.html', { headers: { 'If-None-Match': tag } });
  assert.equal(cached.status, 304);
  const plain = await fetch(origin + '/lite.html', {
    method: 'HEAD',
    headers: { 'Accept-Encoding': 'gzip;q=0, identity' },
  });
  assert.equal(plain.headers.get('content-encoding'), null);
  assert.ok(Number(plain.headers.get('content-length')) > Number(head.headers.get('content-length')));
  for (const path of [
    '/.git/config',
    '/package.json',
    '/tools/lan.mjs',
    '/README.md',
    '/%2e%2e/somefile',
    '/play',
    '/index.html/extra',
  ])
    assert.equal((await fetch(origin + path)).status, 404);
  assert.equal((await fetch(origin + '/', { method: 'POST' })).status, 404);
  for (const [address, from] of [
    [url, 'http://unrelated.test'],
    [url, ''],
    [url + '/xyz', origin],
  ]) {
    const ws = new WebSocket(address, { origin: from });
    await assert.rejects(once(ws, 'open'));
  }
});
test('Four seats, isolated rooms, host-only routing and lobby lock', async (t) => {
  const { open, lan } = await room(t);
  const a = await open(),
    b = await open();
  assert.equal(a.id, 0);
  assert.match(a.code, /^\d{6}$/);
  assert.notEqual(a.code, b.code);
  assert.equal((await open(a.code, a.token)).t, 'closed');
  assert.equal((await open(a.code, 'bad token')).t, 'closed');
  const players = await Promise.all([open(a.code), open(a.code), open(a.code)]);
  assert.deepEqual(players.map((m) => m.id).sort(), [1, 2, 3]);
  assert.equal(new Set(players.map((m) => m.token)).size, 3);
  assert.match((await open(a.code)).why, /已满/);
  const [x, y, z] = players;
  x.post({ t: 'msg', from: 0, to: y.id, data: { k: 'drive', buttons: [1, 0, 24, 0] } });
  const input = await a.next('msg');
  assert.equal(input.from, x.id);
  assert.equal(input.data.k, 'drive');
  a.post({ t: 'msg', to: z.id, data: { k: 'only' } });
  a.post({ t: 'msg', to: -1, data: { k: 'room' } });
  assert.equal((await z.next('msg')).data.k, 'only');
  for (const p of players) assert.equal((await p.next('msg')).data.k, 'room');
  assert.equal(b.queue.length, 0);
  x.post({ t: 'lock', locked: true });
  x.post({ t: 'msg', data: { k: 'hi' } });
  await a.next('msg');
  assert.equal(lan.rooms.get(a.code).locked, false);
  y.post({ t: 'bye' });
  await a.next('gone');
  a.post({ t: 'lock', locked: true });
  a.post({ t: 'msg', to: z.id, data: { k: 'ack' } });
  await z.next('msg');
  assert.match((await open(a.code)).why, /开始/);
  a.post({ t: 'bye' });
  for (const p of [x, z]) assert.match((await p.next('closed')).why, /房主/);
  assert.equal(lan.rooms.size, 1);
  assert.equal((await open(a.code)).t, 'closed');
});
test('Dropped guests, then a host, can reclaim exactly their seats in a locked round', async (t) => {
  const { open } = await room(t);
  const host = await open();
  const first = await open(host.code);
  assert.equal((await host.next('joined')).id, first.id);
  host.post({ t: 'lock', locked: true });
  first.ws.terminate();
  assert.equal((await host.next('away')).id, first.id);
  const returning = await open(host.code, first.token);
  assert.equal(returning.id, first.id);
  assert.equal(returning.token, first.token);
  assert.equal((await host.next('joined')).id, first.id);
  assert.equal((await open(host.code)).t, 'closed');
  host.ws.terminate();
  assert.equal((await returning.next('away')).id, 0);
  const next = await open(host.code, host.token);
  assert.deepEqual(next.peers, [0, 1]);
  assert.equal((await returning.next('joined')).id, 0);
  returning.post({ t: 'msg', data: { k: 'hi', v: 3 } });
  assert.equal((await next.next('msg')).from, returning.id);
  next.post({ t: 'bye' });
  await returning.next('closed');
});
test('Expired tokens grant no access and a vanished host closes the room', async (t) => {
  const { open, lan } = await room(t, 105);
  const a = await open(),
    x = await open(a.code);
  x.ws.terminate();
  assert.equal((await a.next('gone')).reason, 'timeout');
  assert.equal((await open(a.code, x.token)).t, 'closed');
  const other = await open(a.code);
  assert.equal(other.id, x.id);
  assert.notEqual(other.token, x.token);
  a.ws.terminate();
  assert.equal((await other.next('closed')).t, 'closed');
  assert.equal(lan.rooms.size, 0);
});
