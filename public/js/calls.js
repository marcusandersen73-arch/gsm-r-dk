// One-to-one voice calls with WebRTC. Signalling goes through Net (encrypted, via the brokers).
// States: idle -> dialling -> active, or idle -> ringing -> active; back to idle on end.

export const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];
import { Relay } from './relay.js';

const DIRECT_WAIT = 7000; // ms to wait for a direct (WebRTC) connection before using the relay
export const RING_TIMEOUT = 15000; // BR 101 manual p.205: ringing call auto-rejected after 15 s

let micPromise = null;
export function getMic({ testTone = false } = {}) {
  if (testTone) {
    // Test mode without microphone: a quiet 440 Hz tone pulsing once a second.
    const ac = new AudioContext();
    const osc = ac.createOscillator(); const g = ac.createGain(); const dst = ac.createMediaStreamDestination();
    osc.frequency.value = 440; g.gain.value = 0;
    osc.connect(g).connect(dst); osc.start();
    setInterval(() => { g.gain.setValueAtTime(0.2, ac.currentTime); g.gain.setValueAtTime(0, ac.currentTime + 0.3); }, 1000);
    return Promise.resolve(dst.stream);
  }
  micPromise ??= navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  return micPromise;
}

export function iceDone(pc, ms = 2500) {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((res) => {
    const t = setTimeout(res, ms);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } });
  });
}

export class Phone extends EventTarget {
  // net: Net; me(): returns { number, role, name } describing this user for the other side
  constructor(net, me, opts = {}) {
    super();
    this.net = net;
    this.me = me;
    this.opts = opts;
    this.state = 'idle';
    this.call = null;
    this.audio = new Audio();
    this.audio.autoplay = true;
    net.addEventListener('message', (e) => this.onMsg(e.detail));
  }

  set(state, extra = {}) {
    this.state = state;
    this.dispatchEvent(new CustomEvent('state', { detail: { state, call: this.call, ...extra } }));
  }

  newPc() {
    const pc = new RTCPeerConnection({ iceServers: ICE });
    pc.ontrack = (e) => { this.audio.srcObject = e.streams[0]; this.audio.play().catch(() => {}); };
    pc.onconnectionstatechange = () => {
      if (pc !== this.call?.pc) return;
      if (pc.connectionState === 'connected' && !this.opts.forceRelay && !this.call.relay) { this.call.connected = true; this.set(this.state, { connected: true }); }
      if (pc.connectionState === 'failed') { if (this.state === 'active') this.startRelay(true); else this.end('failed', true); }
    };
    return pc;
  }

  // peer: presence info of the callee; dialled: what the user dialled (shown on screen)
  async dial(peer, dialled) {
    if (this.state !== 'idle') return;
    const id = crypto.randomUUID();
    this.call = { id, peer: peer.id, remote: peer, dialled, outgoing: true };
    this.set('dialling');
    try {
      const pc = this.newPc();
      this.call.pc = pc;
      const mic = await getMic(this.opts);
      mic.getTracks().forEach((t) => pc.addTrack(t, mic));
      await pc.setLocalDescription(await pc.createOffer());
      await iceDone(pc);
      if (this.call?.id !== id) return;
      await this.net.send(peer.id, 'ring', { call: id, sdp: pc.localDescription.sdp, caller: this.me() });
      this.call.giveUp = setTimeout(() => this.call?.id === id && this.end('noanswer', true), RING_TIMEOUT + 3000);
    } catch (err) {
      console.error(err);
      this.end('error', false, String(err.message ?? err));
    }
  }

  async accept() {
    if (this.state !== 'ringing') return;
    const c = this.call;
    clearTimeout(c.autoReject);
    this.set('active');
    this.watch();
    try {
      const pc = this.newPc();
      c.pc = pc;
      const mic = await getMic(this.opts);
      mic.getTracks().forEach((t) => pc.addTrack(t, mic));
      await pc.setRemoteDescription({ type: 'offer', sdp: c.sdp });
      await pc.setLocalDescription(await pc.createAnswer());
      await iceDone(pc);
      await this.net.send(c.peer, 'answer', { call: c.id, sdp: pc.localDescription.sdp });
    } catch (err) {
      console.error(err);
      this.end('error', true, String(err.message ?? err));
    }
  }

  // If no direct connection comes up, switch both sides to the relay.
  watch() {
    const c = this.call;
    c.watchdog = setTimeout(() => { if (this.call === c && !c.connected) this.startRelay(true); }, this.opts.forceRelay ? 1500 : DIRECT_WAIT);
  }

  async startRelay(notify) {
    const c = this.call;
    if (!c || c.relay || c.relayStarting) return;
    c.relayStarting = true;
    const mic = await getMic(this.opts);
    if (this.call !== c) return;
    try { c.pc?.close(); } catch {}
    c.relay = new Relay(this.net, c.peer, c.id, mic, this.audio.volume);
    c.connected = true;
    c.relay.paused = !!c.held;
    if (notify) this.net.send(c.peer, 'relay', { call: c.id });
    this.set(this.state, { connected: true, relay: true });
  }

  // Emergency group call: the running call is put on hold (no sound either way) and resumed after.
  hold() {
    const c = this.call;
    if (!c || c.held) return;
    c.held = true;
    c.heldTracks = (c.pc?.getSenders() ?? []).map((s) => [s, s.track]);
    c.heldTracks.forEach(([s]) => s.replaceTrack(null).catch(() => {}));
    this.audio.muted = true;
    if (c.relay) c.relay.paused = true;
    this.set(this.state, { held: true });
  }

  resume() {
    const c = this.call;
    if (!c?.held) return;
    c.held = false;
    (c.heldTracks ?? []).forEach(([s, t]) => s.replaceTrack(c.muted ? null : t).catch(() => {}));
    this.audio.muted = false;
    if (c.relay) c.relay.paused = false;
    this.set(this.state, { held: false });
  }

  // Mute my microphone in the running call (the other side still hears nothing from me).
  setMuted(on) {
    const c = this.call;
    if (!c) return;
    c.muted = on;
    c.micTracks ??= (c.pc?.getSenders() ?? []).map((s) => [s, s.track]);
    if (!c.held) c.micTracks.forEach(([s, t]) => s.replaceTrack(on ? null : t).catch(() => {}));
    if (c.relay) c.relay.muted = on;
    this.set(this.state, { muted: on });
  }

  reject() { if (this.state === 'ringing') this.end('rejected-by-me', true); }

  hangup() { if (this.state !== 'idle') this.end('hangup-by-me', true); }

  end(reason, notify, detail) {
    const c = this.call;
    if (!c) return;
    if (notify) this.net.send(c.peer, 'end', { call: c.id, reason });
    clearTimeout(c.autoReject); clearTimeout(c.giveUp); clearTimeout(c.watchdog);
    c.relay?.stop();
    try { c.pc?.close(); } catch {}
    this.audio.srcObject = null;
    this.call = null;
    this.set('idle', { ended: c, reason, detail });
  }

  async onMsg(m) {
    if (m.type === 'ring') {
      if (this.state !== 'idle' || this.isBusy?.()) return this.net.send(m.from, 'end', { call: m.call, reason: 'busy' });
      this.call = { id: m.call, peer: m.from, remote: m.caller, sdp: m.sdp, outgoing: false };
      this.call.autoReject = setTimeout(() => this.call?.id === m.call && this.end('noanswer', true), RING_TIMEOUT);
      this.set('ringing');
      return;
    }
    if (!this.call || m.call !== this.call.id) return;
    if (m.type === 'answer' && this.state === 'dialling') {
      clearTimeout(this.call.giveUp);
      this.set('active');
      this.watch();
      await this.call.pc.setRemoteDescription({ type: 'answer', sdp: m.sdp });
    } else if (m.type === 'relay') {
      this.startRelay(false);
    } else if (m.type === 'au') {
      if (!this.call.relay) await this.startRelay(false);
      this.call?.relay?.play(m);
    } else if (m.type === 'end') {
      this.end(m.reason === 'rejected-by-me' ? 'rejected' : m.reason === 'hangup-by-me' ? 'hangup' : m.reason, false);
    }
  }
}
