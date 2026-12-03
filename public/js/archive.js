// Samler alle optagelser hos "værten": den der kom først ind i gruppen (overtages af den næste, hvis værten går).
// Opkaldets deltager sender optagelsen direkte (WebRTC datakanal) til værten, som gemmer filen på sin pc.
// Kan værten ikke nås, gemmes optagelsen og sendes igen, så længe siden er åben.
import { ICE, iceDone } from './calls.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CHUNK = 16384;
const pad = (n) => String(n).padStart(2, '0');

export class Archive extends EventTarget {
  constructor(net, me) {
    super();
    this.net = net; this.me = me;
    this.queue = [];      // optagelser der endnu ikke er hos værten
    this.saved = 0;       // antal filer gemt hos mig (som vært)
    this.dir = null;      // valgt mappe (File System Access), ellers almindelig download
    this.pending = new Map();
    this.sending = false;
    net.addEventListener('message', (e) => this.onMsg(e.detail));
    net.addEventListener('peers', () => { this.changed(); this.flush(); });
    this.timer = setInterval(() => this.flush(), 5000);
    window.addEventListener('beforeunload', (e) => { if (this.queue.length) { e.preventDefault(); e.returnValue = ''; } });
  }

  changed() { this.dispatchEvent(new Event('change')); }

  // Værten = den med tidligste "joined" (ved lighed mindste id).
  host() {
    const all = [this.me, ...this.net.list()];
    all.sort((a, b) => (a.joined ?? Infinity) - (b.joined ?? Infinity) || String(a.id).localeCompare(String(b.id)));
    return all[0];
  }
  get isHost() { return this.host().id === this.me.id; }
  get enabled() { return this.host().rec !== false; }

  setEnabled(on) { this.net.setMe({ rec: on }); this.changed(); }

  async pickDir() {
    this.dir = await window.showDirectoryPicker({ mode: 'readwrite' });
    this.changed();
    this.flush();
  }
  get canPickDir() { return typeof window.showDirectoryPicker === 'function'; }

  fileName(meta, ext) {
    const d = new Date(meta.started);
    const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`;
    const clean = (s) => String(s ?? '').replace(/[^\p{L}\p{N}]+/gu, '').slice(0, 14);
    const sec = Math.round((meta.ended - meta.started) / 1000);
    return `${stamp}_${meta.kind}_${clean(meta.from)}-${clean(meta.to)}_${sec}s.${ext}`;
  }

  // En færdig optagelse fra mig selv
  submit(blob, meta, ext) {
    this.queue.push({ blob, name: this.fileName(meta, ext), meta });
    this.changed();
    this.flush();
  }

  async flush() {
    if (!this.queue.length || this.sending) return;
    if (this.isHost) {
      while (this.queue.length) { const it = this.queue.shift(); await this.save(it.blob, it.name); }
      return this.changed();
    }
    this.sending = true;
    try { await this.sendTo(this.host(), this.queue[0]); this.queue.shift(); } catch {}
    this.sending = false;
    this.changed();
  }

  async save(blob, name) {
    try {
      if (this.dir) {
        const fh = await this.dir.getFileHandle(name, { create: true });
        const w = await fh.createWritable();
        await w.write(blob); await w.close();
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      }
    } catch { this.dir = null; return this.save(blob, name); } // mappen utilgængelig: almindelig download
    this.saved++;
    this.changed();
  }

  async sendTo(host, item) {
    const rid = crypto.randomUUID();
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const dc = pc.createDataChannel('rec');
    this.pending.set(rid, pc);
    const result = new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error('timeout')), 120000);
      dc.onmessage = (e) => { if (e.data === 'ok') { clearTimeout(t); res(); } };
      dc.onclose = () => rej(new Error('closed'));
      dc.onopen = async () => {
        try {
          dc.send(JSON.stringify({ name: item.name, size: item.blob.size }));
          const buf = new Uint8Array(await item.blob.arrayBuffer());
          for (let i = 0; i < buf.length; i += CHUNK) {
            while (dc.bufferedAmount > 1 << 20) await sleep(40);
            dc.send(buf.subarray(i, i + CHUNK));
          }
          dc.send('end');
        } catch (err) { rej(err); }
      };
    });
    result.catch(() => {});
    try {
      await pc.setLocalDescription(await pc.createOffer());
      await iceDone(pc);
      await this.net.send(host.id, 'rec-offer', { rid, sdp: pc.localDescription.sdp });
      await result;
    } finally { this.pending.delete(rid); try { pc.close(); } catch {} }
  }

  async onMsg(m) {
    if (m.type === 'rec-answer') {
      const pc = this.pending.get(m.rid);
      if (pc && !pc.currentRemoteDescription) pc.setRemoteDescription({ type: 'answer', sdp: m.sdp }).catch(() => {});
    } else if (m.type === 'rec-offer' && this.isHost) {
      const pc = new RTCPeerConnection({ iceServers: ICE });
      setTimeout(() => { try { pc.close(); } catch {} }, 180000);
      pc.ondatachannel = (e) => {
        const dc = e.channel; dc.binaryType = 'arraybuffer';
        let head = null; const parts = [];
        dc.onmessage = async (ev) => {
          if (typeof ev.data === 'string') {
            if (ev.data === 'end') {
              const blob = new Blob(parts);
              if (head && blob.size === head.size) { await this.save(blob, head.name); dc.send('ok'); }
            } else head = JSON.parse(ev.data);
          } else parts.push(ev.data);
        };
      };
      await pc.setRemoteDescription({ type: 'offer', sdp: m.sdp });
      await pc.setLocalDescription(await pc.createAnswer());
      await iceDone(pc);
      this.net.send(m.from, 'rec-answer', { rid: m.rid, sdp: pc.localDescription.sdp });
    }
  }
}
