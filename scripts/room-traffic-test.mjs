import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setMaxListeners } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { createTopicStrategy } from '@trystero-p2p/core';
import { PeerConnection } from 'node-datachannel';
import { RTCPeerConnection } from 'node-datachannel/polyfill';
import { CompanyWorld } from '../src/company-world.ts';
import { OPENING_STOCK } from '../src/company-market.ts';

const count = Number(process.argv[2] ?? 201);
const concurrency = Number(process.argv[3] ?? Math.min(count, 12));
assert(Number.isInteger(count) && count >= 2 && count <= 10000, 'Expected 2–10000 writers');
assert(Number.isInteger(concurrency) && concurrency >= 2 && concurrency <= Math.min(count, 32),
  'Expected 2–32 concurrent tabs (each joins both directory and office full meshes)');
const company = randomUUID();
const topics = new Map();
const active = new Set();
globalThis.window = new EventTarget();
setMaxListeners(0, window);

class MemoryStorage {
  getItem(key) { return Object.hasOwn(this, key) ? this[key] : null; }
  setItem(key, value) { this[key] = String(value); }
}

class RoomConnection extends RTCPeerConnection {
  constructor(config) {
    const native = new PeerConnection('company-traffic', { iceServers: [], disableAutoNegotiation: true });
    super({ ...config, peerConnection: native });
    this.native = native;
  }
  get localDescription() {
    const description = super.localDescription;
    return description.type ? description : null;
  }
  async setLocalDescription(description) {
    if (description) return super.setLocalDescription(description);
    const answering = this.signalingState === 'have-remote-offer';
    this.native.setLocalDescription(answering ? 'answer' : 'offer');
    await (answering ? this.createAnswer() : this.createOffer());
  }
}

// Only discovery is in-process. The game itself installs its market handlers,
// persists rows, broadcasts changes and sends its known rows to joining peers.
function join(storage = new MemoryStorage()) {
  const localJoin = createTopicStrategy({
    init: () => ({}), steadyAnnounceIntervalMs: 1500,
    subscribeTopic: (_, topic, receive) => {
      const listeners = topics.get(topic) ?? new Set();
      listeners.add(receive);
      topics.set(topic, listeners);
      return () => { listeners.delete(receive); if (!listeners.size) topics.delete(topic); };
    },
    publishTopic: (_, topic, message) => Promise.all([...topics.get(topic) ?? []].map(receive => receive(topic, message))).then(() => {}),
  });
  const rooms = new Map();
  const connect = (cfg, name) => {
    const room = localJoin({ ...cfg, identity: 'none', rtcPolyfill: RoomConnection, rtcConfig: { iceServers: [] } }, name);
    rooms.set(name, room);
    return room;
  };
  const noop = () => {};
  const world = new CompanyWorld({ enter: noop, quote: noop, changed: noop, peer: noop, position: () => null,
    notice: text => { throw new Error(text); } }, connect, () => storage);
  world.enter(company);
  const room = rooms.get(`office-${company}`);
  const member = { world, room, storage, marketAction: room.makeAction('market') };
  active.add(member);
  return member;
}

function leave(member) { member.world.stop(); active.delete(member); }

async function until(label, predicate) {
  const deadline = performance.now() + 60000;
  while (!predicate()) {
    if (performance.now() >= deadline) throw new Error(`Timeout: ${label}`);
    await delay(25);
  }
}

// Test oracle only: never sent to a peer or used to write a replica's price.
const expected = new Map();
function agrees(member) {
  const market = member.world.market;
  if (market.price !== (14280 + expected.size * 560) / 100 || market.rows.size !== expected.size) return false;
  for (const writer of expected.keys()) {
    const row = market.rows.get(writer);
    if (row?.gains !== 1060 || row.losses !== 500) return false;
  }
  return true;
}

try {
  assert.equal(OPENING_STOCK, 142.8);
  let finished = 0;
  while (finished < count) {
    const arrivals = Array.from({ length: Math.min(count - finished, concurrency - active.size) }, () => join());
    await until('all office peers directly connected', () => [...active].every(m => Object.keys(m.room.getPeers()).length === active.size - 1));
    await until('joining tabs caught up from ordinary peers', () => [...active].every(agrees));
    const started = performance.now();
    // No delivery barrier between writers. The real game emits cumulative
    // rows on each move; delayed/duplicate messages below use the same wire format.
    for (const m of arrivals) {
      m.world.moveStock(1.20);
      const stale = [...m.world.market.rows.values()].find(row => !expected.has(row.writer));
      assert(stale && stale.gains === 120 && stale.losses === 0);
      expected.set(stale.writer, stale);
      m.stale = stale;
      m.world.moveStock(-5);
      m.world.moveStock(9.40);
    }
    await until('replicas agree on every row and the closing quote', () => [...active].every(agrees));
    // Observe actual arrival of both replays before checking the unchanged price.
    const sender = arrivals[0], senderId = (await sender.room.getSelf()).peerId;
    const observers = [...active].filter(m => m !== sender);
    const seen = observers.map(() => []);
    const unsubscribe = observers.map((m, i) => m.marketAction.onMessage((row, { peerId }) => {
      if (peerId === senderId && row.writer === sender.stale.writer) seen[i].push([row.gains, row.losses]);
    }));
    await sender.marketAction.send(sender.stale);
    await sender.marketAction.send(sender.world.market.rows.get(sender.stale.writer));
    await until('all peers received stale and duplicate rows', () => seen.every(rows => rows.length >= 2));
    seen.forEach(rows => assert.deepEqual(rows, [[120, 0], [1060, 500]]));
    unsubscribe.forEach(off => off());
    assert([...active].every(agrees));
    finished += arrivals.length;
    console.log(`${finished}/${count} writers; ${active.size} simultaneous tabs; $${sender.world.market.price.toFixed(2)}; moves, convergence and replays ${Math.round(performance.now() - started)} ms`);
    // Rotate the remaining tab. No tab is a permanent hub or special authority.
    const survivor = arrivals.at(-1);
    for (const m of [...active]) if (m !== survivor) leave(m);
    await until('departures visible', () => !Object.keys(survivor.room.getPeers()).length);
  }
  const [last] = active;
  leave(last);
  const restored = join(last.storage);
  assert(agrees(restored), 'tab restores full market from its own storage with no other peers');
  console.log(`PASS: ${expected.size} unique writers; stock $${OPENING_STOCK.toFixed(2)} → $${restored.world.market.price.toFixed(2)}; no coordinator`);
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  for (const m of active) leave(m);
  await delay(200);
  process.exit(process.exitCode ?? 0);
}
