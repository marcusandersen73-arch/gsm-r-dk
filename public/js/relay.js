// Fallback voice path when WebRTC cannot connect directly (strict NAT, mobile broadband...):
// 8 kHz G.711 mu-law audio sent through the meeting places (encrypted like all other messages).
// Telephone quality (64 kbit/s), roughly what GSM-R sounds like anyway.

const RATE = 8000;
const CHUNK = 800; // 100 ms per message

function muEncode(x) {
  let s = Math.max(-1, Math.min(1, x)) * 32635;
  const sign = s < 0 ? 0x80 : 0;
  if (sign) s = -s;
  s += 132;
  let exp = 7;
  for (let m = 0x4000; (s & m) === 0 && exp > 0; m >>= 1) exp--;
  const man = (s >> (exp + 3)) & 0x0f;
  return ~(sign | (exp << 4) | man) & 0xff;
}

function muDecode(u) {
  u = ~u & 0xff;
  const sign = u & 0x80, exp = (u >> 4) & 7, man = u & 0x0f;
  const s = (((man << 3) + 132) << exp) - 132;
  return (sign ? -s : s) / 32768;
}

const b64 = (bytes) => btoa(String.fromCharCode(...bytes));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export class Relay {
  // send = false: only play what arrives (listeners in an emergency group call)
  constructor(net, peer, callId, mic, volume, { send = true } = {}) {
    this.net = net; this.peer = peer; this.callId = callId;
    this.paused = false; // call on hold: neither send nor play
    this.ac = new AudioContext();
    this.out = this.ac.createGain();
    this.out.gain.value = volume;
    this.out.connect(this.ac.destination);
    this.recDst = this.ac.createMediaStreamDestination(); // aftapning til optagelse (kun den andens stemme)
    this.recStream = this.recDst.stream;
    this.out.connect(this.recDst);
    this.next = 0;
    this.seq = 0;
    this.buf = [];
    if (!send || !mic) return;
    const src = this.ac.createMediaStreamSource(mic);
    this.proc = this.ac.createScriptProcessor(2048, 1, 1);
    const step = this.ac.sampleRate / RATE;
    let pos = 0;
    this.proc.onaudioprocess = (e) => {
      e.outputBuffer.getChannelData(0).fill(0);
      if (this.paused || this.muted) return;
      const inp = e.inputBuffer.getChannelData(0);
      // simple decimation with averaging
      for (; pos < inp.length; pos += step) {
        const i = Math.floor(pos), j = Math.min(inp.length, Math.floor(pos + step));
        let sum = 0; for (let k = i; k < j; k++) sum += inp[k];
        this.buf.push(muEncode(sum / Math.max(1, j - i)));
        if (this.buf.length >= CHUNK) this.flush();
      }
      pos -= inp.length;
      e.outputBuffer.getChannelData(0).fill(0);
    };
    src.connect(this.proc);
    this.proc.connect(this.ac.destination); // needed for onaudioprocess to run; outputs silence
  }

  flush() {
    const data = this.buf.splice(0, CHUNK);
    this.net.send(this.peer, 'au', { call: this.callId, seq: this.seq++, d: b64(data) });
  }

  play(msg) {
    if (this.paused) return;
    const bytes = unb64(msg.d);
    const ab = this.ac.createBuffer(1, bytes.length, RATE);
    const ch = ab.getChannelData(0);
    for (let i = 0; i < bytes.length; i++) ch[i] = muDecode(bytes[i]);
    const s = this.ac.createBufferSource();
    s.buffer = ab;
    s.connect(this.out);
    const now = this.ac.currentTime;
    if (this.next < now + 0.05 || this.next > now + 1.5) this.next = now + 0.25; // (re)build jitter buffer
    s.start(this.next);
    this.next += ab.duration;
  }

  setVolume(v) { this.out.gain.value = v; }

  stop() {
    try { this.proc?.disconnect(); } catch {}
    this.ac.close().catch(() => {});
  }
}
