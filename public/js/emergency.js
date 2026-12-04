// Railway emergency call (group 299, EIRENE; BR 101 manual p.207), as the user wants it:
//  - the red emergency key starts a group call to every LKF and DFL in the same zone,
//  - only the one who pressed it and the DFL(s) can talk; everybody else only listens,
//  - running calls in the zone are put on hold and their people are moved into the emergency call,
//  - incoming emergency calls cannot be left; the initiator or a DFL ends it (p.207),
//  - everybody hears the user's sound (sounds/emergency.mp4) when it starts.
//
// Audio: one WebRTC connection per (talker, member) pair, opened by the talker. Talkers send, listeners
// only receive. If a pair cannot connect directly, its audio goes through the meeting places (relay.js).
import { ICE, iceDone, getMic } from './calls.js';
import { CallRecorder, Tap } from './recorder.js';
import { Relay } from './relay.js';
import { padZone, numberOf } from './numbers.js';

export const EMERGENCY_GROUP = '299';
const DIRECT_WAIT = 7000;
const REANNOUNCE = 5000; // talkers repeat the start so newcomers in the zone are pulled in

export class Emergency extends EventTarget {
  constructor(net, phone, me, opts = {}) {
    super();
    this.net = net; this.phone = phone; this.me = me; this.opts = opts;
    this.active = null; // { id, zone, initiator, info, conns: Map }
    this.volume = 1;
    phone.isBusy = () => !!this.active;
    net.addEventListener('message', (e) => this.onMsg(e.detail));
  }

  emit() { this.dispatchEvent(new CustomEvent('state', { detail: this.active })); }

  get talker() { return !!this.active && (this.active.initiator === this.me.id || this.me.role === 'DFL'); }
  get canEnd() { return this.talker; }
  isTalker(peer) { return peer.id === this.active?.initiator || peer.role === 'DFL'; }

  inZone(p) { return (p.role === 'LKF' || p.role === 'DFL') && padZone(p.zone) === padZone(this.active.zone); }

  // Red key pressed
  start() {
    if (this.active || this.me.role === 'SUP') return; // supervisor er ikke i nogen zone
    const info = { name: this.me.name, number: numberOf(this.me), train: this.me.train, role: this.me.role };
    this.join({ id: crypto.randomUUID(), zone: this.me.zone, initiator: this.me.id, info });
  }

  announce() {
    const a = this.active;
    if (a && this.talker) this.net.send(null, 'emg-start', { call: a.id, zone: a.zone, initiator: a.initiator, info: a.info });
  }

  join({ id, zone, initiator, info }) {
    // Running 1:1 call: on hold while the emergency lasts; a call still being set up is dropped.
    if (this.phone.state === 'active') this.phone.hold();
    else if (this.phone.state !== 'idle') this.phone.end('emergency', true);
    this.active = { id, zone, initiator, info, conns: new Map(), started: Date.now() };
    // Kun den der trykkede på den røde knap optager (hører alle der kan tale).
    if (initiator === this.me.id && this.recEnabled?.() && window.MediaRecorder) {
      try {
        const a = this.active;
        a.rec = new CallRecorder();
        a.recMeta = { kind: 'nodopkald', started: Date.now(), from: [numberOf(this.me), this.me.name].filter(Boolean).join('_'), to: 'zone' + padZone(zone) };
        getMic(this.opts).then((mic) => a.rec?.addStream(mic));
      } catch (err) { console.error('optagelse', err); }
    }
    try { this.alarm = new Audio('sounds/emergency.mp4'); this.alarm.volume = this.volume; this.alarm.play().catch(() => {}); } catch {}
    this.emit();
    this.net.send(null, 'emg-join', { call: id });
    this.announce();
    this.timer = setInterval(() => { this.announce(); this.connectAll(); }, REANNOUNCE);
    this.connectAll();
  }

  // Talkers open a connection to every member of the zone (between two talkers: the smaller id).
  connectAll() {
    if (!this.talker) return;
    for (const p of this.net.list()) {
      if (!this.inZone(p) || this.active.conns.has(p.id)) continue;
      if (this.isTalker(p) && p.id < this.me.id) continue; // the other talker opens it
      this.offer(p.id);
    }
  }

  newConn(peerId) {
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const conn = { pc, peer: peerId, audio: new Audio(), connected: false };
    conn.audio.autoplay = true;
    conn.audio.volume = this.volume;
    pc.ontrack = (e) => { conn.audio.srcObject = e.streams[0] ?? new MediaStream([e.track]); conn.audio.play().catch(() => {}); this.active?.rec?.addStream(conn.audio.srcObject); this.active?.tap?.add(conn.audio.srcObject); };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected' && !conn.relay && !this.opts.forceRelay) conn.connected = true;
      if (pc.connectionState === 'failed') this.useRelay(conn);
    };
    conn.watchdog = setTimeout(() => { if (!conn.connected) this.useRelay(conn); }, this.opts.forceRelay ? 1500 : DIRECT_WAIT);
    this.active.conns.set(peerId, conn);
    return conn;
  }

  async offer(peerId) {
    const a = this.active;
    const conn = this.newConn(peerId);
    const mic = await getMic(this.opts);
    mic.getTracks().forEach((t) => conn.pc.addTrack(t, mic)); // offerer is always a talker
    await conn.pc.setLocalDescription(await conn.pc.createOffer());
    await iceDone(conn.pc);
    if (this.active !== a) return;
    this.net.send(peerId, 'g-offer', { call: a.id, sdp: conn.pc.localDescription.sdp });
  }

  async answer(m) {
    const a = this.active;
    this.active.conns.get(m.from)?.pc.close();
    const conn = this.newConn(m.from);
    await conn.pc.setRemoteDescription({ type: 'offer', sdp: m.sdp });
    if (this.talker) { const mic = await getMic(this.opts); mic.getTracks().forEach((t) => conn.pc.addTrack(t, mic)); }
    else conn.pc.getTransceivers().forEach((t) => { t.direction = 'recvonly'; }); // listeners never send
    await conn.pc.setLocalDescription(await conn.pc.createAnswer());
    await iceDone(conn.pc);
    if (this.active !== a) return;
    this.net.send(m.from, 'g-answer', { call: a.id, sdp: conn.pc.localDescription.sdp });
  }

  // No direct connection: talkers send their voice through the meeting places, listeners just play it.
  async useRelay(conn) {
    if (conn.relay || !this.active) return;
    const mic = this.talker ? await getMic(this.opts) : null;
    if (!this.active) return;
    try { conn.pc.close(); } catch {}
    conn.relay = new Relay(this.net, conn.peer, this.active.id, mic, this.volume, { send: this.talker });
    this.active.rec?.addStream(conn.relay.recStream);
    this.active.tap?.add(conn.relay.recStream);
    conn.connected = true;
    this.emit();
  }

  // Lyt med (kun den der trykkede på den røde knap): mikrofon + alle talere i zonen.
  async tapStream() {
    const a = this.active;
    if (!a || a.initiator !== this.me.id) return null;
    if (!a.tap) {
      a.tap = new Tap();
      a.tap.add(await getMic(this.opts));
      for (const c of a.conns.values()) { a.tap.add(c.audio.srcObject); a.tap.add(c.relay?.recStream); }
    }
    return a.tap.stream;
  }

  setVolume(v) {
    this.volume = v;
    for (const c of this.active?.conns.values() ?? []) { c.audio.volume = v; c.relay?.setVolume(v); }
  }

  end() { if (this.active && this.canEnd) this.leave(true); }

  leave(notify) {
    const a = this.active;
    if (!a) return;
    if (notify) this.net.send(null, 'emg-end', { call: a.id });
    clearInterval(this.timer);
    a.tap?.close();
    if (a.rec) a.rec.finish().then((blob) => blob && this.onRecording?.(blob, { ...a.recMeta, ended: Date.now() }, a.rec.ext));
    for (const c of a.conns.values()) {
      clearTimeout(c.watchdog);
      c.relay?.stop();
      try { c.pc.close(); } catch {}
      c.audio.srcObject = null;
    }
    try { this.alarm?.pause(); } catch {}
    this.active = null;
    this.phone.resume(); // back to the call that was put on hold
    this.emit();
  }

  async onMsg(m) {
    const a = this.active;
    if (m.type === 'emg-start') {
      if (a || !(this.me.role === 'LKF' || this.me.role === 'DFL')) return;
      if (padZone(m.zone) !== padZone(this.me.zone)) return;
      this.join({ id: m.call, zone: m.zone, initiator: m.initiator, info: m.info });
      return;
    }
    if (!a || m.call !== a.id) return;
    if (m.type === 'emg-join') {
      if (this.talker && !a.conns.has(m.from)) {
        const p = this.net.peers.get(m.from);
        if (!(p && this.isTalker(p) && p.id < this.me.id)) this.offer(m.from);
      }
    } else if (m.type === 'g-offer') {
      this.answer(m);
    } else if (m.type === 'g-answer') {
      await a.conns.get(m.from)?.pc.setRemoteDescription({ type: 'answer', sdp: m.sdp }).catch(() => {});
    } else if (m.type === 'au') {
      const conn = a.conns.get(m.from) ?? this.newConn(m.from);
      if (!conn.relay) await this.useRelay(conn);
      conn.relay?.play(m);
    } else if (m.type === 'emg-end') {
      this.leave(false);
    }
  }
}
