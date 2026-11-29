// Network layer: several public MQTT brokers at once (so one going down does not matter),
// end-to-end encrypted with a key derived from the group code, plus presence of other users.
import { MqttClient } from './mqtt.js';

export const BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
];

const PRESENCE_EVERY = 4000;
const PRESENCE_TIMEOUT = 13000;

const te = new TextEncoder();
const td = new TextDecoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

async function deriveKey(code) {
  const base = await crypto.subtle.importKey('raw', te.encode(code), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: te.encode('gsm-r-sim/v1'), iterations: 150000, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export class Net extends EventTarget {
  // me: { id, role: 'LKF'|'DFL', name, zone, ... } – updated with setMe()
  constructor(code, me) {
    super();
    this.code = code.trim();
    this.me = me;
    this.peers = new Map(); // id -> { ...info, seen }
    this.seenMsg = new Map(); // msg id -> time (dedupe across brokers)
    this.brokerUp = new Map();
  }

  async start() {
    this.key = await deriveKey(this.code);
    this.topic = 'gsmr-sim/v1/' + hex(await crypto.subtle.digest('SHA-256', te.encode('topic:' + this.code))).slice(0, 32);
    this.clients = BROKERS.map((url) => new MqttClient(url, {
      onMessage: (_t, payload) => this.receive(payload),
      onState: (up) => { this.brokerUp.set(url, up); this.emit('brokers', this.brokerCount()); if (up) this.announce(); },
    }));
    for (const c of this.clients) c.subscribe(this.topic);
    this.timer = setInterval(() => { this.announce(); this.prune(); }, PRESENCE_EVERY);
  }

  brokerCount() { return { up: [...this.brokerUp.values()].filter(Boolean).length, total: BROKERS.length }; }

  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }

  setMe(patch) { Object.assign(this.me, patch); this.announce(); }

  announce() { this.send(null, 'hello', { info: this.me }); }

  async send(to, type, data = {}) {
    const msg = { id: crypto.randomUUID(), from: this.me.id, to, type, t: Date.now(), ...data };
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.key, te.encode(JSON.stringify(msg))));
    const payload = new Uint8Array(12 + ct.length);
    payload.set(iv); payload.set(ct, 12);
    let ok = false;
    for (const c of this.clients ?? []) ok = c.publish(this.topic, payload) || ok;
    return ok;
  }

  async receive(payload) {
    let msg;
    try {
      const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: payload.subarray(0, 12) }, this.key, payload.subarray(12));
      msg = JSON.parse(td.decode(pt));
    } catch { return; } // other group code or garbage
    if (this.seenMsg.has(msg.id) || msg.from === this.me.id) return;
    if (Math.abs(Date.now() - msg.t) > 120000) return; // stale / replayed
    this.seenMsg.set(msg.id, Date.now());
    if (msg.to && msg.to !== this.me.id) return;
    if (msg.type === 'hello' || msg.type === 'bye') {
      const known = this.peers.has(msg.from);
      if (msg.type === 'bye') { this.peers.delete(msg.from); this.emit('peers', this.list()); return; }
      this.peers.set(msg.from, { ...msg.info, id: msg.from, seen: Date.now() });
      if (!known) this.announce(); // let newcomers see us quickly
      this.emit('peers', this.list());
      return;
    }
    this.emit('message', msg);
  }

  prune() {
    const now = Date.now();
    let changed = false;
    for (const [id, p] of this.peers) if (now - p.seen > PRESENCE_TIMEOUT) { this.peers.delete(id); changed = true; }
    for (const [id, t] of this.seenMsg) if (now - t > 180000) this.seenMsg.delete(id);
    if (changed) this.emit('peers', this.list());
  }

  list() { return [...this.peers.values()]; }

  stop() {
    this.send(null, 'bye');
    clearInterval(this.timer);
    setTimeout(() => this.clients?.forEach((c) => c.close()), 300);
  }
}
