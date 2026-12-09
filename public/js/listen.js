// Lyt med: den der ringer op (eller trykker nødopkald) melder sit opkald ud ("live"), og en supervisor kan bede om at
// høre med. Lyden (begge sider blandet) sendes i én retning til supervisoren – supervisoren sender selv aldrig lyd.
import { ICE, iceDone, getMic } from './calls.js';
import { numberOf } from './numbers.js';
import { checkSupCode } from './sup.js';

const BEAT = 4000, EXPIRE = 12000;
export const labelOf = (p) => !p ? '?' : p.role === 'LKF' ? (p.registered && p.train ? `Tog ${p.train}` : (p.num ?? '')) : p.role;

export class Listen extends EventTarget {
  constructor(net, me, phone, emergency) {
    super();
    this.net = net; this.me = me; this.phone = phone; this.emergency = emergency;
    this.calls = new Map(); // supervisor: igangværende opkald i alle zoner
    this.taps = new Map();  // opkaldets side: sid -> { pc, call }
    this.cur = null;        // supervisor: det jeg lytter til nu
    this.queue = [];        // supervisor: nye opkald der venter på at blive taget (som indgående opkald)
    this.liveId = null;
    try { this.log = JSON.parse(sessionStorage.getItem('gsmr-calllog') ?? '[]'); } catch { this.log = []; } // supervisor: log over opkald (også afsluttede)
    try { this.autoNod = localStorage.getItem('gsmr-autonod') !== '0'; } catch { this.autoNod = true; } // supervisor tager nødopkald automatisk
    net.addEventListener('message', (e) => this.onMsg(e.detail));
    phone.addEventListener('state', () => this.tick());
    emergency?.addEventListener('state', () => this.tick());
    setInterval(() => { this.tick(true); this.prune(); }, BEAT);
  }

  // Supervisor-rollen kan vælges frit, men lyt med er først slået til når koden er skrevet (i radioen eller telefonen).
  get isSup() { return this.me.role === 'SUP' && !!this.me.sup; }
  async unlock(code) {
    if (this.me.role !== 'SUP' || !(await checkSupCode(code))) return false;
    try { sessionStorage.setItem('gsmr-sup-ok', '1'); } catch {}
    this.net.setMe({ sup: true });
    this.changed();
    return true;
  }
  changed() { this.dispatchEvent(new Event('change')); }
  get listening() { return this.cur; }
  pending() { this.queue = this.queue.filter((id) => this.calls.has(id)); return this.queue.length ? { ...this.calls.get(this.queue[0]), more: this.queue.length - 1 } : null; }
  accept() { // tag næste opkald i køen; det der blev afbrudt (hvis det stadig kører) kommer bagerst i køen
    const id = this.queue.shift(), prev = this.cur?.id;
    if (id) { this.listen(id); if (prev && prev !== id && this.calls.has(prev)) this.queue.push(prev); }
    this.changed();
  }
  setAutoNod(on) { this.autoNod = on; try { localStorage.setItem('gsmr-autonod', on ? '1' : '0'); } catch {} this.changed(); }
  // ---- opkaldslog ----
  logStart(c) { if (this.log.some((x) => x.id === c.id)) return; this.log.push({ id: c.id, kind: c.kind, zone: c.zone, a: c.a, b: c.b, t0: c.t0, t1: null }); if (this.log.length > 300) this.log.shift(); this.saveLog(); }
  logEnd(id) { const e = this.log.find((x) => x.id === id); if (e && !e.t1) { e.t1 = Date.now(); this.saveLog(); this.dispatchEvent(new Event('logchange')); } }
  saveLog() { try { sessionStorage.setItem('gsmr-calllog', JSON.stringify(this.log)); } catch {} }
  skip() { this.queue.shift(); this.changed(); }
  callList() { return [...this.calls.values()].sort((a, b) => String(a.zone).localeCompare(String(b.zone)) || a.t0 - b.t0); }

  // ---- Opkaldets side: er mit opkald noget man kan lytte til? ----
  source() {
    const c = this.phone.call;
    if (c?.outgoing && this.phone.state === 'active') {
      const r = c.remote ?? {};
      return { id: c.id, kind: 'opkald', zone: this.me.role === 'LKF' ? this.me.zone : r.zone ?? this.me.zone, a: labelOf(this.me), b: labelOf(r), t0: c.t0 ?? (c.t0 = Date.now()), tap: () => this.phone.tapStream(), inject: (st) => this.phone.inject(st), uninject: () => this.phone.uninject() };
    }
    const e = this.emergency?.active;
    if (e && e.initiator === this.me.id) return { id: e.id, kind: 'nød', zone: e.zone, a: labelOf(this.me), b: 'Nødopkald', t0: e.started, tap: () => this.emergency.tapStream() };
    return null;
  }

  tick(beat = false) {
    const s = this.source();
    if (s) {
      if (beat || s.id !== this.liveId) this.net.send(null, 'live', { call: s.id, kind: s.kind, zone: s.zone, a: s.a, b: s.b, t0: s.t0 });
      this.liveId = s.id;
    } else if (this.liveId) {
      this.net.send(null, 'live-end', { call: this.liveId });
      this.closeTaps(this.liveId);
      this.liveId = null;
    }
  }

  closeTaps(callId) {
    for (const [sid, t] of this.taps) if (t.call === callId) this.dropTap(sid);
  }

  dropTap(sid) {
    const t = this.taps.get(sid);
    if (!t) return;
    try { t.pc.close(); } catch {}
    if (t.audio) t.audio.srcObject = null;
    this.taps.delete(sid);
    if (t.talking) { t.talking = false; this.phone.uninject?.(); this.dispatchEvent(new CustomEvent('barge', { detail: false })); }
  }

  // ---- Supervisorens side ----
  prune() {
    let ch = false;
    for (const [id, c] of this.calls) if (Date.now() - c.seen > EXPIRE) { this.calls.delete(id); this.logEnd(id); ch = true; if (this.cur?.id === id) this.stop(false); }
    if (ch) this.changed();
  }

  async listen(id) {
    const c = this.calls.get(id);
    if (!c || !this.isSup) return;
    this.queue = this.queue.filter((q) => q !== id);
    this.stop();
    const sid = crypto.randomUUID();
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const audio = new Audio(); audio.autoplay = true; audio.volume = this.vol ?? 1;
    const cur = { id, sid, pc, audio, info: c, state: 'connecting' };
    this.cur = cur;
    pc.ontrack = (e) => { audio.srcObject = e.streams[0] ?? new MediaStream([e.track]); audio.play().catch(() => {}); cur.state = 'listening'; this.changed(); };
    pc.onconnectionstatechange = () => { if (this.cur === cur && ['failed', 'disconnected'].includes(pc.connectionState)) { cur.state = 'failed'; this.changed(); } };
    // Supervisoren kan bryde ind: mikrofonen er slukket, til man trykker "tal" (talk()).
    try {
      const mic = (await getMic()).getAudioTracks()[0].clone(); mic.enabled = false;
      pc.addTransceiver(mic, { direction: 'sendrecv' });
      cur.mic = mic;
    } catch { pc.addTransceiver('audio', { direction: 'recvonly' }); }
    this.changed();
    await pc.setLocalDescription(await pc.createOffer());
    await iceDone(pc);
    if (this.cur !== cur) return;
    await this.net.send(c.src, 'listen-offer', { call: id, sid, sdp: pc.localDescription.sdp });
    cur.timeout = setTimeout(() => { if (this.cur === cur && cur.state === 'connecting') { cur.state = 'failed'; this.changed(); } }, 12000);
  }

  get talking() { return !!this.cur?.talking; }
  talk(on = !this.talking) {
    const c = this.cur;
    if (!c?.mic || c.state !== 'listening') return false;
    c.mic.enabled = on; c.talking = on;
    this.net.send(c.info.src, 'barge', { sid: c.sid, on });
    this.changed();
    return on;
  }

  stop(notify = true) {
    const c = this.cur;
    if (!c) return;
    c.mic?.stop();
    clearTimeout(c.timeout);
    if (notify) this.net.send(c.info.src, 'listen-stop', { sid: c.sid });
    try { c.pc.close(); } catch {}
    c.audio.srcObject = null;
    this.cur = null;
    this.changed();
  }

  // Supervisor afbryder et opkald (også nødopkald): beskeden går til den der startede opkaldet, som lægger på.
  endCall(id) {
    const c = this.calls.get(id);
    if (!c || !this.isSup) return false;
    if (this.cur?.id === id) this.stop();
    this.net.send(c.src, 'sup-end', { call: id });
    return true;
  }

  setVolume(v) { this.vol = v; if (this.cur) this.cur.audio.volume = v; }

  async onMsg(m) {
    if (m.type === 'live') {
      if (!this.isSup) return;
      const isNew = !this.calls.has(m.call);
      this.calls.set(m.call, { id: m.call, src: m.from, kind: m.kind, zone: m.zone, a: m.a, b: m.b, t0: m.t0, seen: Date.now() });
      this.changed();
      if (isNew) {
        this.logStart(this.calls.get(m.call));
        // nødopkald tages automatisk: et almindeligt opkald vi lytter til lægges tilbage i køen
        if (m.kind === 'nød' && this.autoNod && this.cur?.info.kind !== 'nød') {
          const prev = this.cur?.id;
          this.listen(m.call);
          if (prev && this.calls.has(prev)) this.queue.unshift(prev);
        } else this.queue.push(m.call);
        this.dispatchEvent(new CustomEvent('newcall', { detail: this.calls.get(m.call) }));
      }
    } else if (m.type === 'live-end') {
      if (this.calls.delete(m.call)) { this.logEnd(m.call); if (this.cur?.id === m.call) this.stop(false); this.changed(); }
    } else if (m.type === 'listen-answer') {
      if (this.cur?.sid === m.sid) await this.cur.pc.setRemoteDescription({ type: 'answer', sdp: m.sdp }).catch(() => {});
    } else if (m.type === 'listen-stop') {
      this.dropTap(m.sid);
    } else if (m.type === 'barge') {
      const t = this.taps.get(m.sid);
      if (!t || this.net.peers.get(m.from)?.sup !== true) return;
      t.talking = !!m.on;
      if (m.on) { if (t.remote) { if (t.src?.inject) t.src.inject(t.remote); } } else { t.src?.uninject?.(); }
      this.dispatchEvent(new CustomEvent('barge', { detail: !!m.on }));
    } else if (m.type === 'sup-end') {
      const req = this.net.peers.get(m.from);
      if (req?.role !== 'SUP' || !req.sup) return; // kun en oplåst supervisor må afbryde
      const s = this.source();
      if (!s || s.id !== m.call) return;
      if (s.kind === 'nød') this.emergency.leave(true); else this.phone.hangup();
      this.dispatchEvent(new CustomEvent('supend', { detail: s }));
    } else if (m.type === 'listen-offer') {
      const req = this.net.peers.get(m.from);
      if (req?.role !== 'SUP' || !req.sup) return; // kun supervisorer må lytte med
      const s = this.source();
      if (!s || s.id !== m.call) return;
      const stream = await s.tap();
      if (!stream) return;
      const pc = new RTCPeerConnection({ iceServers: ICE });
      const entry = { pc, call: m.call, src: s, audio: new Audio(), remote: null };
      entry.audio.volume = this.vol ?? 1;
      entry.audio.autoplay = true;
      pc.ontrack = (ev) => { entry.remote = ev.streams[0] ?? new MediaStream([ev.track]); entry.audio.srcObject = entry.remote; entry.audio.play().catch(() => {}); if (entry.talking && s.inject) s.inject(entry.remote); };
      this.taps.set(m.sid, entry);
      await pc.setRemoteDescription({ type: 'offer', sdp: m.sdp });
      const tr = pc.getTransceivers()[0];
      tr.direction = 'sendrecv'; // ud: opkaldet. Ind: supervisorens stemme, hvis han bryder ind
      await tr.sender.replaceTrack(stream.getAudioTracks()[0]);
      await pc.setLocalDescription(await pc.createAnswer());
      await iceDone(pc);
      this.net.send(m.from, 'listen-answer', { sid: m.sid, sdp: pc.localDescription.sdp });
    }
  }
}
