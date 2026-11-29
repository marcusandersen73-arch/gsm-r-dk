// Minimal MQTT 3.1.1 client over WebSocket (QoS 0 only): connect, subscribe, publish, ping.
// Used purely as a "meeting place" so peers can find each other and exchange WebRTC setup.

const enc = new TextEncoder();

function str(s) {
  const b = enc.encode(s);
  return [b.length >> 8, b.length & 255, ...b];
}

function packet(type, body) {
  const len = [];
  let n = body.length;
  do { let d = n % 128; n = Math.floor(n / 128); if (n > 0) d |= 128; len.push(d); } while (n > 0);
  return new Uint8Array([type, ...len, ...body]);
}

export class MqttClient {
  constructor(url, { onMessage, onState }) {
    this.url = url;
    this.onMessage = onMessage;
    this.onState = onState ?? (() => {});
    this.topics = [];
    this.connected = false;
    this.closed = false;
    this.retry = 2000;
    this.open();
  }

  open() {
    if (this.closed) return;
    let ws;
    try { ws = new WebSocket(this.url, 'mqtt'); } catch { return this.later(); }
    ws.binaryType = 'arraybuffer';
    this.ws = ws;
    this.buf = new Uint8Array(0);
    ws.onopen = () => {
      const id = 'gsmr' + Math.random().toString(36).slice(2, 12);
      ws.send(packet(0x10, [...str('MQTT'), 4, 0x02, 0, 60, ...str(id)]));
    };
    ws.onmessage = (e) => this.data(new Uint8Array(e.data));
    ws.onclose = () => {
      clearInterval(this.ping);
      if (this.connected) { this.connected = false; this.onState(false); }
      this.later();
    };
    ws.onerror = () => {};
  }

  later() {
    if (this.closed) return;
    setTimeout(() => this.open(), this.retry);
    this.retry = Math.min(this.retry * 2, 30000);
  }

  data(chunk) {
    const all = new Uint8Array(this.buf.length + chunk.length);
    all.set(this.buf); all.set(chunk, this.buf.length);
    let i = 0;
    while (i < all.length) {
      let mul = 1, len = 0, j = i + 1, d;
      do { if (j >= all.length) { this.buf = all.slice(i); return; } d = all[j++]; len += (d & 127) * mul; mul *= 128; } while (d & 128);
      if (j + len > all.length) { this.buf = all.slice(i); return; }
      this.handle(all[i], all.subarray(j, j + len));
      i = j + len;
    }
    this.buf = new Uint8Array(0);
  }

  handle(h, body) {
    const type = h >> 4;
    if (type === 2) { // CONNACK
      if (body[1] !== 0) return this.ws.close();
      this.connected = true;
      this.retry = 2000;
      this.onState(true);
      for (const t of this.topics) this.sendSub(t);
      this.ping = setInterval(() => this.ws.readyState === 1 && this.ws.send(new Uint8Array([0xc0, 0])), 30000);
    } else if (type === 3) { // PUBLISH (QoS 0)
      const tl = (body[0] << 8) | body[1];
      const topic = new TextDecoder().decode(body.subarray(2, 2 + tl));
      let p = 2 + tl;
      if ((h >> 1) & 3) p += 2; // packet id for QoS>0 (not expected)
      this.onMessage(topic, body.slice(p));
    }
  }

  sendSub(topic) {
    const pid = Math.floor(Math.random() * 65000) + 1;
    this.ws.send(packet(0x82, [pid >> 8, pid & 255, ...str(topic), 0]));
  }

  subscribe(topic) {
    this.topics.push(topic);
    if (this.connected) this.sendSub(topic);
  }

  publish(topic, payload) {
    if (!this.connected || this.ws.readyState !== 1) return false;
    this.ws.send(packet(0x30, [...str(topic), ...payload]));
    return true;
  }

  close() {
    this.closed = true;
    try { this.ws?.close(); } catch {}
  }
}
