import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { DirectLink } from '../src/net/peer.js';

const loc = new URL('https://example.invalid/play/index.html?quality=low');
class Channel extends EventEmitter {
  constructor(peer, { label, serialization }) {
    super();
    Object.assign(this, { peer, label, serialization, log: [] });
  }
  connected() {
    this.open = true;
    this.emit('open');
  }
  send(value) {
    this.log.push(JSON.parse(value));
  }
  close() {
    if (this.closed) return;
    this.closed = true;
    this.open = false;
    this.emit('close');
  }
}
class Peer extends EventEmitter {
  constructor(id) {
    super();
    this.id = id;
    this.offers = [];
  }
  connect(to, opts) {
    const c = new Channel(to, opts);
    this.offers.push(c);
    return c;
  }
  destroy() {
    this.destroyed = true;
  }
}
const receive = (peer, offer, other) => {
  const channel = new Channel(other.id, offer);
  peer.emit('connection', channel);
  return channel;
};
function pair(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const create = (host) => {
    const messages = [];
    const link = new DirectLink((e) => messages.push(e), loc);
    link.host = host;
    link.code = '238109';
    link.register(Peer);
    link.peer.emit('open');
    t.after(() => link.close());
    return Object.assign(link, { messages });
  };
  return [create(true), create(false)];
}

test('Delayed ICE retries in reverse without needing a second seat or a new code', (t) => {
  const [a, b] = pair(t);
  assert.deepEqual(a.bases, ['https://example.invalid/play/']);
  const p = a.peer,
    q = b.peer;
  const stalled = receive(p, q.offers[0], q);
  assert.equal(a.peers.size, 1);
  assert.equal(a.messages.length, 1);
  t.mock.timers.tick(4400);
  t.mock.timers.tick(300);
  assert.equal(q.offers.length, 2);
  assert.ok(q.offers[0].closed);
  receive(p, q.offers[1], q);
  assert.equal(stalled.closed, true);
  assert.equal(a.peers.size, 1);
  assert.equal(p.offers.length, 1);
  const impostor = receive(q, p.offers[0], { id: 'unrelated' });
  assert.equal(impostor.closed, true);
  assert.equal(b.peers.get(0).channel, q.offers[1]);
  const back = receive(q, p.offers[0], p);
  assert.equal(q.offers[1].closed, true);
  back.connected();
  const host = p.offers[0];
  host.connected();
  back.emit('data', JSON.stringify(host.log[0]));
  assert.equal(b.id, 1);
  b.send({ k: 'hi', v: 5 });
  host.emit('data', JSON.stringify(back.log[0]));
  assert.equal(a.messages.filter((m) => m.t === 'joined').length, 1);
  assert.equal(b.messages.filter((m) => m.t === 'welcome').length, 1);
  assert.ok(receive(p, q.offers[0], q).closed);
  assert.ok(receive(q, p.offers[0], p).closed);
  stalled.emit('error', new Error('stale'));
  t.mock.timers.tick(24000);
  assert.equal(a.peers.size, 1);
  assert.equal(b.peers.size, 1);
  assert.equal(a.peers.get(1).channel, host);
  back.close();
  assert.equal(b.closed, true);
  t.mock.timers.tick(4000);
  assert.equal(q.offers.length, 2);
});

test('Return to menu cancels pending dials and stale offers. An unopened seat cannot slip into a locked match', (t) => {
  const [a, b] = pair(t);
  const channel = receive(a.peer, b.peer.offers[0], b.peer);
  channel.connected();
  a.lock(true);
  channel.emit('data', '{"k":"hi"}');
  assert.deepEqual(channel.log, [{ seat: 1 }, { refuse: 'locked' }]);
  assert.equal(
    a.messages.some((e) => e.t === 'joined'),
    false
  );
  b.peer.offers[0].close();
  b.close();
  t.mock.timers.tick(14000);
  assert.equal(b.peer.offers.length, 1);
  assert.equal(a.peers.size, 0);
  a.close();
  assert.ok(receive(a.peer, b.peer.offers[0], b.peer).closed);
});

test('Admission fails cleanly after a bounded number of attempts. A full room rejects without retry', (t) => {
  const [a, b] = pair(t);
  for (let i = 0; i < 3; i++) {
    b.peer.offers[i].close();
    t.mock.timers.tick(320);
  }
  assert.equal(b.peer.offers.length, 3);
  assert.equal(b.messages.at(-1).t, 'closed');
  for (let i = 0; i < 4; i++) {
    const ch = receive(a.peer, b.peer.offers[0], { id: b.peer.id + i });
    ch.connected();
    if (i === 3) assert.deepEqual(ch.log, [{ refuse: 'full' }]);
    else ch.emit('data', '{"k":"hi"}');
  }
  assert.equal(a.peers.size, 3);
  assert.equal(a.messages.filter((e) => e.t === 'joined').length, 3);
});
