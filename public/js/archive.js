// Værten (den der kom først ind i gruppen; overtages af den næste) vælger en modtager blandt dem der er online.
// Opkaldets deltager sender optagelsen direkte (WebRTC datakanal) til modtageren, som gemmer filen på sin pc.
// Kan modtageren ikke nås, gemmes optagelsen og sendes igen, så længe siden er åben.
import { ICE, iceDone } from './calls.js';
import { DEFAULT_SCRIPT } from './config.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CHUNK = 16384;
const pad = (n) => String(n).padStart(2, '0');

// Optagelsen (webm/m4a) laves om til mp3 (mono, 64 kbit/s) med lamejs, som hentes første gang.
let lamePromise;
const loadLame = () => (window.lamejs ? Promise.resolve() : (lamePromise ??= new Promise((res, rej) => {
  const s = document.createElement('script');
  s.src = new URL('./vendor/lame.min.js', import.meta.url).href; s.onload = res; s.onerror = () => rej(new Error('lame'));
  document.head.appendChild(s);
})));
async function toMp3(blob) {
  await loadLame();
  const ac = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 44100);
  const buf = await ac.decodeAudioData(await blob.arrayBuffer());
  const n = buf.length, ch = buf.numberOfChannels, mono = new Float32Array(n);
  for (let c = 0; c < ch; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) mono[i] += d[i] / ch; }
  const pcm = new Int16Array(n);
  for (let i = 0; i < n; i++) pcm[i] = Math.max(-1, Math.min(1, mono[i])) * 32767;
  const enc = new lamejs.Mp3Encoder(1, buf.sampleRate, 64), out = [];
  for (let i = 0; i < n; i += 1152) { const b = enc.encodeBuffer(pcm.subarray(i, i + 1152)); if (b.length) out.push(b); if (i % (1152 * 400) === 0) await new Promise((r) => setTimeout(r)); }
  const end = enc.flush(); if (end.length) out.push(end);
  return new Blob(out, { type: 'audio/mpeg' });
}

export class Archive extends EventTarget {
  constructor(net, me) {
    super();
    this.net = net; this.me = me;
    this.queue = [];      // optagelser der endnu ikke er hos værten
    this.saved = 0;       // antal filer gemt hos mig (som vært)
    this.dir = null;      // valgt mappe (File System Access)
    this.pending = new Map();
    try { // behold Google-login når siden genindlæses (fx ved opdatering)
      const d = JSON.parse(sessionStorage.getItem('gsmr-drive') ?? 'null');
      if (d && d.exp > Date.now()) { this.drive = { token: d.token, exp: d.exp, folderId: d.folderId }; this.clientId = d.clientId; }
    } catch {}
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
  // Modtageren = den værten har valgt (hvis vedkommende er online), ellers værten selv.
  target() {
    const h = this.host();
    return [this.me, ...this.net.list()].find((p) => p.id === h.recipient) ?? h;
  }
  get isTarget() { return this.target().id === this.me.id; }
  setRecipient(id) { this.net.setMe({ recipient: id }); this.changed(); this.flush(); }
  get enabled() { return DEFAULT_SCRIPT ? true : this.host().rec !== false; }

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
    const clean = (s) => String(s ?? '').replace(/[^\p{L}\p{N}_-]+/gu, '').slice(0, 34);
    const sec = Math.round((meta.ended - meta.started) / 1000);
    return `${stamp}_${meta.kind}_${clean(meta.from)}-${clean(meta.to)}_${sec}s.${ext}`;
  }

  // Mapper på Drev: gruppekode / session (da gruppens vært kom ind) / opkald
  clean(s) { return String(s ?? '').replace(/[^\p{L}\p{N} _-]+/gu, '').trim().slice(0, 40) || 'ukendt'; }
  sessionPath() {
    const d = new Date(this.host().joined ?? Date.now());
    return [this.clean(this.net.code), `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}-${pad(d.getMinutes())}`];
  }
  callFolder(meta) {
    const d = new Date(meta.started);
    return `${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())} ${this.clean(meta.kind)} ${this.clean(meta.from)}-${this.clean(meta.to)}`;
  }

  // En tekstfil (opkaldslog, zoneoversigt) lægges i sessionens mappe på Drev; en fil med samme navn erstattes.
  async putText(name, text) {
    if (!DEFAULT_SCRIPT && !this.scriptUrl) return false;
    try { await this.postToDrive(new Blob([text], { type: 'text/plain' }), name, this.sessionPath(), true); this.lastSent = { name, t: Date.now(), ok: true }; return true; }
    catch (err) { this.lastSent = { name, t: Date.now(), ok: false, err: String(err.message ?? err) }; return false; }
  }

  // En færdig optagelse fra mig selv
  async submit(blob, meta, ext) {
    try { blob = await toMp3(blob); ext = 'mp3'; } catch { /* kan ikke laves om: send originalen */ }
    this.queue.push({ blob, name: this.fileName(meta, ext), meta, path: [...this.sessionPath(), this.callFolder(meta)] });
    this.changed();
    this.flush();
  }

  async flush() {
    if (!this.queue.length || this.sending) return;
    if (this.mode === 'script' && this.scriptUrl) { // direkte til Drev, modtager er ikke nødvendig
      this.sending = true;
      try { while (this.queue.length) { const it = this.queue[0]; await this.postToDrive(it.blob, it.name, it.path); this.queue.shift(); this.saved++; this.driveError = null; } }
      catch (err) { this.driveError = String(err.message ?? err); }
      this.sending = false;
      return this.changed();
    }
    if (this.isTarget) {
      while (this.queue.length) { const it = this.queue.shift(); await this.save(it.blob, it.name); }
      return this.changed();
    }
    this.sending = true;
    try { await this.sendTo(this.target(), this.queue[0]); this.queue.shift(); } catch {}
    this.sending = false;
    this.changed();
  }

  // ---- Google Drev (direkte upload; kun filer som denne side selv opretter, scope drive.file) ----
  loadGsi() {
    return window.google?.accounts?.oauth2 ? Promise.resolve() : new Promise((res, rej) => {
      const sc = document.createElement('script');
      sc.src = 'https://accounts.google.com/gsi/client'; sc.onload = res; sc.onerror = () => rej(new Error('Kunne ikke hente Google-login'));
      document.head.appendChild(sc);
    });
  }

  // Skal kaldes fra et klik (browseren blokerer ellers loginvinduet).
  async connectDrive(clientId, { silent = false } = {}) {
    await this.loadGsi();
    this.clientId = clientId;
    const token = await new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error('timeout')), silent ? 10000 : 120000);
      this.gtc = google.accounts.oauth2.initTokenClient({
        client_id: clientId, scope: 'https://www.googleapis.com/auth/drive.file',
        callback: (r) => { clearTimeout(t); r.error ? rej(new Error(r.error)) : res(r); },
        error_callback: (e) => { clearTimeout(t); rej(new Error(e.type ?? 'afbrudt')); },
      });
      this.gtc.requestAccessToken({ prompt: silent ? '' : 'consent' });
    });
    this.drive = { token: token.access_token, exp: Date.now() + (token.expires_in - 60) * 1000, folderId: this.drive?.folderId };
    this.drive.folderId ??= await this.driveFolder();
    try { sessionStorage.setItem('gsmr-drive', JSON.stringify({ ...this.drive, clientId })); } catch {}
    this.changed();
  }

  // Skal Google Drev forbindes (eller forbindes igen) før optagelser kan gemmes der?
  get needsDrive() { return this.mode === 'drive' && this.isTarget && (!this.drive || Date.now() > this.drive.exp); }

  get driveOn() { return !!this.drive && Date.now() <= this.drive.exp; }

  async driveApi(url, opts = {}) {
    const r = await fetch(url, { ...opts, headers: { authorization: `Bearer ${this.drive.token}`, ...opts.headers } });
    if (!r.ok) throw new Error('Drive ' + r.status);
    return r.json();
  }

  async driveFolder() {
    const NAME = 'GSM-R optagelser';
    const q = encodeURIComponent(`name='${NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
    const found = await this.driveApi(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)`);
    if (found.files?.[0]) return found.files[0].id;
    const made = await this.driveApi('https://www.googleapis.com/drive/v3/files?fields=id', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: NAME, mimeType: 'application/vnd.google-apps.folder' }),
    });
    return made.id;
  }

  async driveUpload(blob, name) {
    if (Date.now() > this.drive.exp) await this.connectDrive(this.clientId, { silent: true });
    const meta = new Blob([JSON.stringify({ name, parents: [this.drive.folderId] })], { type: 'application/json' });
    const form = new FormData();
    form.append('metadata', meta); form.append('file', blob);
    await this.driveApi('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', body: form });
  }

  // ---- Google Drev via et lille Apps Script i ejerens eget Drev (ingen Google Cloud, ingen login på siden) ----
  // Den første i gruppen indsætter scriptets web-adresse; hver optagelse sendes direkte fra den der optog til scriptet.
  get scriptUrl() { return DEFAULT_SCRIPT || this.target().gscript || ''; }

  async postToDrive(blob, name, path = [], replace = false) {
    const url = this.scriptUrl;
    const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });
    // no-cors: Apps Script svarer ikke med CORS-headere; kun netværksfejl kan ses herfra.
    await fetch(url, { method: 'POST', mode: 'no-cors', headers: { 'content-type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ name, type: blob.type || 'audio/webm', data, path, replace }) });
  }

  // Hvor filerne gemmes hos modtageren: 'download' (almindelig download), 'folder' (mappe på pc) eller 'drive' (Google Drev)
  // Lagringsstedet vælges af modtageren selv (værten vælger kun hvem der er modtager).
  get mode() { return DEFAULT_SCRIPT ? 'script' : (this.target().store ?? 'download'); }
  setMode(m) { try { localStorage.setItem('gsmr-store', m); } catch {} this.net.setMe({ store: m }); this.changed(); }

  async save(blob, name) {
    if (this.mode === 'drive' && this.drive) {
      try { await this.driveUpload(blob, name); this.saved++; this.driveError = null; return this.changed(); }
      catch (err) { this.driveError = String(err.message ?? err); } // falder tilbage til download nedenfor
    }
    if (this.mode === 'folder' && this.dir) {
      try {
        const fh = await this.dir.getFileHandle(name, { create: true });
        const w = await fh.createWritable();
        await w.write(blob); await w.close();
        this.saved++; return this.changed();
      } catch { this.dir = null; } // mappen utilgængelig: almindelig download
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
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
    } else if (m.type === 'rec-offer' && this.isTarget) {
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
