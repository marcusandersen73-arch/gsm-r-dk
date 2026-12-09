// One-to-one voice calls with WebRTC. Signalling goes through Net (encrypted, via the brokers).
// States: idle -> dialling -> active, or idle -> ringing -> active; back to idle on end.

export const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];
import { micConstraints } from './audio-settings.js';
import { Relay } from './relay.js';
import { CallRecorder, Tap } from './recorder.js';

const DIRECT_WAIT = 7000; // ms to wait for a direct (WebRTC) connection before using the relay
export const RING_TIMEOUT = 30000; // ringer ud i 30 s (dobbelt så længe som manualens 15 s), derefter afvist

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
  micPromise ??= navigator.mediaDevices.getUserMedia(micConstraints()).catch(() => navigator.mediaDevices.getUserMedia({ audio: true })); // valgt mikrofon findes ikke mere -> standard
  return micPromise;
}

export const resetMic = () => { micPromise = null; };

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
    const call = this.call;
    // Remember the stream per call, so a call on hold gets its sound back when resumed.
    pc.ontrack = (e) => {
      call.stream = e.streams[0];
      call.rec?.addStream(call.stream);
      call.tap?.add(call.stream);
      if (this.call === call && !call.held) { this.audio.srcObject = call.stream; this.audio.play().catch(() => {}); }
    };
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
    c.rec?.addStream(c.relay.recStream);
    c.tap?.add(c.relay.recStream);
    c.connected = true;
    c.relay.paused = !!c.held;
    if (notify) this.net.send(c.peer, 'relay', { call: c.id });
    this.set(this.state, { connected: true, relay: true });
  }

  // Hold (emergency call, or a DFL call taking priority): no sound either way; the other side is told.
  hold(c = this.call, quiet = false) {
    if (!c || c.held) return;
    c.held = true;
    c.heldTracks = (c.pc?.getSenders() ?? []).map((s) => [s, s.track]);
    c.heldTracks.forEach(([s]) => s.replaceTrack(null).catch(() => {}));
    if (this.audio.srcObject === c.stream) this.audio.srcObject = null;
    if (c.relay) c.relay.paused = true;
    this.net.send(c.peer, 'hold', { call: c.id, on: true });
    if (!quiet) this.set(this.state, { held: true });
  }

  resume() {
    const c = this.call;
    if (!c?.held) return;
    c.held = false;
    (c.heldTracks ?? []).forEach(([s, t]) => s.replaceTrack(c.muted ? null : t).catch(() => {}));
    if (c.stream) { this.audio.srcObject = c.stream; this.audio.play().catch(() => {}); }
    if (c.relay) c.relay.paused = false;
    this.net.send(c.peer, 'hold', { call: c.id, on: false });
    this.set(this.state, { held: false });
  }

  // DFL has priority (railway operation, EIRENE eMLPP): the running LKF call is put on hold and
  // the DFL call comes through instead of "busy". It is resumed when the DFL call ends.
  preemptFor(ring) {
    const c = this.call;
    if (this.state === 'active') { this.hold(c, true); this.heldCall = c; }
    else if (this.state === 'dialling') this.end('preempted', true);
    else if (this.state === 'ringing') this.end('rejected-by-me', true);
    this.call = null; this.state = 'idle';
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
    this.finishRec(c);
    c.tap?.close();
    c.relay?.stop();
    try { c.pc?.close(); } catch {}
    this.audio.srcObject = null;
    this.call = null;
    // A call that was put on hold for this one comes back.
    if (this.heldCall) {
      this.call = this.heldCall; this.heldCall = null;
      this.state = 'active';
      this.resume();
      this.set('active', { ended: c, reason, detail, resumed: true });
      return;
    }
    this.set('idle', { ended: c, reason, detail });
  }

  // Lyt med: en blanding af begge sider af det igangværende opkald (se listen.js).
  async tapStream() {
    const c = this.call;
    if (!c) return null;
    if (!c.tap) {
      c.tap = new Tap();
      c.tap.add(c.stream); c.tap.add(c.relay?.recStream);
      c.tap.add(await getMic(this.opts));
    }
    return c.tap.stream;
  }

  // Supervisor bryder ind: bland supervisorens stemme ind i min udgående lyd, så den anden part også hører ham (kun direkte opkald).
  async inject(stream) {
    const c = this.call;
    if (!c?.pc || c.relay) return false;
    if (!c.mix) {
      const ac = new AudioContext(); ac.resume().catch(() => {});
      const dst = ac.createMediaStreamDestination();
      ac.createMediaStreamSource(await getMic(this.opts)).connect(dst);
      c.mix = { ac, dst, ids: new Set() };
      if (!c.muted && !c.held) c.pc.getSenders().forEach((s) => s.track && s.replaceTrack(dst.stream.getAudioTracks()[0]).catch(() => {}));
    }
    if (!c.mix.ids.has(stream.id)) { c.mix.ids.add(stream.id); c.mix.ac.createMediaStreamSource(stream).connect(c.mix.dst); }
    return true;
  }

  async uninject() {
    const c = this.call;
    if (!c?.mix) return;
    const m = c.mix; c.mix = null;
    try {
      const t = (await getMic(this.opts)).getAudioTracks()[0];
      if (!c.muted && !c.held) c.pc?.getSenders().forEach((s) => s.track && s.replaceTrack(t).catch(() => {}));
    } catch {}
    m.ac.close().catch(() => {});
  }

  // Optagelse: kun den der ringede op optager (så der kun kommer én fil pr. opkald).
  async startRec() {
    const c = this.call;
    if (!c || !this.recEnabled?.() || !window.MediaRecorder) return;
    try {
      c.rec = new CallRecorder();
      c.recMeta = { kind: 'opkald', started: Date.now(), from: [this.me().number, this.me().name].filter(Boolean).join('_'), to: [c.remote?.number, c.remote?.name].filter(Boolean).join('_') };
      c.rec.addStream(c.stream);
      c.rec.addStream(c.relay?.recStream);
      c.rec.addStream(await getMic(this.opts));
    } catch (err) { console.error('optagelse', err); }
  }

  finishRec(c) {
    const rec = c?.rec;
    if (!rec) return;
    c.rec = null;
    rec.finish().then((blob) => blob && this.onRecording?.(blob, { ...c.recMeta, ended: Date.now() }, rec.ext));
  }

  // The other side of a call on hold hung up.
  dropHeld(reason) {
    const h = this.heldCall;
    if (!h) return;
    clearTimeout(h.watchdog); this.finishRec(h); h.tap?.close(); h.relay?.stop();
    try { h.pc?.close(); } catch {}
    this.heldCall = null;
    this.set(this.state, { heldEnded: h, reason });
  }

  async onMsg(m) {
    if (m.type === 'ring') {
      const fromDfl = m.caller?.role === 'DFL';
      const preempt = fromDfl && !this.isBusy?.() && !this.heldCall && this.state !== 'idle' && this.call?.remote?.role !== 'DFL';
      if (preempt) this.preemptFor(m);
      else if (this.state !== 'idle' || this.isBusy?.()) return this.net.send(m.from, 'end', { call: m.call, reason: 'busy' });
      this.call = { id: m.call, peer: m.from, remote: m.caller, sdp: m.sdp, outgoing: false };
      this.call.autoReject = setTimeout(() => this.call?.id === m.call && this.end('noanswer', true), RING_TIMEOUT);
      this.set('ringing');
      return;
    }
    if (this.heldCall && m.call === this.heldCall.id) {
      if (m.type === 'end') this.dropHeld(m.reason === 'hangup-by-me' ? 'hangup' : m.reason);
      if (m.type === 'hold') this.heldCall.remoteHeld = m.on;
      return;
    }
    if (!this.call || m.call !== this.call.id) return;
    if (m.type === 'hold') {
      this.call.remoteHeld = m.on;
      this.set(this.state, { remoteHeld: m.on });
    } else if (m.type === 'answer' && this.state === 'dialling') {
      clearTimeout(this.call.giveUp);
      this.set('active');
      this.startRec();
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
