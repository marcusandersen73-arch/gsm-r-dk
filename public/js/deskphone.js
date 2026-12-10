// DFL telephone: an ordinary desk phone (not a smartphone): handset with coiled cord, small LCD, keypad.
// Generic look, no brand. Same interface as the old DflPhone: new DeskPhone(root, {net, phone, me, emergency, sup}), toast().
//   Handset = off-hook: click to answer / hang up / dial. LCD shows time, dialled number, contacts, recent calls.
import { ringing, ringback, beep, keyClick, setMasterVolume } from './tones.js';
const VOLS = [0.12, 0.3, 0.6, 1.05, 1.5]; // 1,5× op; stemmer kan højst være 1
import { resolve, numberOf, dflNumber, padZone } from './numbers.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const LETTERS = { 2: 'ABC', 3: 'DEF', 4: 'GHI', 5: 'JKL', 6: 'MNO', 7: 'PQRS', 8: 'TUV', 9: 'WXYZ' };
const RECENTS_KEY = 'gsmr-recents';
const SPK = (c = '#f4f4f4') => `<svg viewBox="0 0 24 24" width="14" height="14"><path fill="${c}" d="M3 9v6h4l5 4V5L7 9z"/><path fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12"/></svg>`;
const TEL = '<svg viewBox="0 0 24 24" width="13" height="13"><path fill="#f4f4f4" d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z"/></svg>';
const REDIAL = '<svg viewBox="0 0 24 24" width="14" height="14"><path fill="none" stroke="#f4f4f4" stroke-width="2.2" stroke-linecap="round" d="M5 12a7 7 0 1 0 2.2-5.1M4.5 4v4.5H9"/><path stroke="#f4f4f4" stroke-width="2" stroke-linecap="round" d="M12 8.5V12l2.5 1.5"/></svg>';
const W = 720, H = 780;
// Handset: hvilestilling (i kroppen) og løftet (ved siden af til højre)
const HS_REST = { x: 368, y: 528 }; // rørets nederste midte, hvor den tynde ledning udgår
const HS_C = { x: 366.5, y: 275.5 }; // rørets midte (drejepunkt)
const HS_UP = { dx: -295, dy: 40, rot: -4 }; // løftet: ligger i venstre side
// Spiralledning (fast): ind i telefonens venstre side, ned langs venstre kant, sløjfe i bunden og op til en lille løkke.
const COIL_LIFT = [[290, 352], [270, 372], [268, 470], [266, 560], [250, 630], [205, 665], [150, 665], [110, 645], [85, 615], [80, 596]];
const COIL_PTS = [[290, 352], [258, 356], [238, 402], [235, 520], [240, 640], [268, 718], [340, 748], [416, 722], [452, 664], [442, 618]];
// Rørets nederste midte når røret er løftet t (0 = i hvile, 1 = helt løftet)
function hsBottom(t) {
  const th = (HS_UP.rot * t * Math.PI) / 180, rx = HS_REST.x - HS_C.x, ry = HS_REST.y - HS_C.y;
  return { x: HS_C.x + rx * Math.cos(th) - ry * Math.sin(th) + HS_UP.dx * t, y: HS_C.y + rx * Math.sin(th) + ry * Math.cos(th) + HS_UP.dy * t };
}
function catmull(P, per = 40) {
  const out = [];
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((j) => 0.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
    }
  }
  out.push(P[P.length - 1]);
  return out;
}
function coilPath(P) {
  const c = catmull(P, 12), L = [0];
  for (let i = 1; i < c.length; i++) L.push(L[i - 1] + Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1]));
  const len = L[L.length - 1], turns = len / 17, n = Math.round(len / 1.1), pts = [];
  for (let k = 0; k <= n; k++) {
    const d = (k / n) * len; let i = 1; while (i < L.length - 1 && L[i] < d) i++;
    const f = (d - L[i - 1]) / ((L[i] - L[i - 1]) || 1);
    const x = c[i - 1][0] + (c[i][0] - c[i - 1][0]) * f, y = c[i - 1][1] + (c[i][1] - c[i - 1][1]) * f;
    let tx = c[i][0] - c[i - 1][0], ty = c[i][1] - c[i - 1][1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const a = (d / len) * turns * Math.PI * 2, nx = -ty, ny = tx;
    pts.push([x + nx * Math.cos(a) * 19 + tx * Math.sin(a) * 16, y + ny * Math.cos(a) * 19 + ty * Math.sin(a) * 16]);
  }
  return 'M' + pts.map((q) => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' L');
}
function wirePath(h, e) { // tynd ledning fra rørets bund til spiralens løkke
  const sag = Math.max(60, Math.min(160, Math.abs(e[0] - h.x) * 0.25 + 50));
  return `M${h.x.toFixed(1)} ${h.y.toFixed(1)} C ${h.x.toFixed(1)} ${(h.y + sag).toFixed(1)}, ${(e[0] + (h.x < e[0] ? -50 : 50)).toFixed(1)} ${e[1] + 45}, ${e[0]} ${e[1]}`;
}
export class DeskPhone {
  constructor(root, { net, phone, me, emergency, sup }) {
    this.root = root; this.sup = sup; this.net = net; this.phone = phone; this.me = me; this.emg = emergency;
    this.applyVol(); this.mode = 'dial'; // dial | contacts | recents | listen
    this.idx = 0; this.dialled = ''; this.code = ''; this.offhook = false; this.emgArmed = false;
    try { this.recents = JSON.parse(localStorage.getItem(RECENTS_KEY)) ?? []; } catch { this.recents = []; }
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
    root.innerHTML = `
      <div class="dp-fit"><div class="dp" style="width:${W}px;height:${H}px">
        <svg class="dp-cord" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><path class="c1" fill="none" stroke="#0d0d0d" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/><path class="c2" fill="none" stroke="#3a3a3a" stroke-opacity=".8" stroke-width="1.8" stroke-linecap="round" transform="translate(-2.5,-3)"/><path class="w" fill="none" stroke="#0b0b0c" stroke-width="3.5" stroke-linecap="round"/></svg>
        <div class="dp-note" hidden></div>
        <div class="dp-body">
          <i class="dp-line" style="top:185px"></i><i class="dp-line" style="top:300px"></i>
          ${sup ? '' : '<button class="dp-emg" data-f="emg"><svg viewBox="0 0 24 24" width="18" height="18"><path fill="#fff" d="M12 2 1 21h22zM11 9h2v6h-2zm0 8h2v2h-2z"/></svg><span><b>NØDOPKALD</b><small>alle tog i zonen</small></span></button>'}
          <div class="dp-lcd"><div class="dp-l1"></div><div class="dp-l2"></div></div>
          <button class="b" style="left:175px;top:205px" data-f="${sup ? 'listen' : 'recents'}" title="${sup ? 'Lyt med' : 'Seneste opkald'}">P</button>
          <button class="b" style="left:324px;top:205px" data-f="vol" title="Lydstyrke ned (▲▼ under opkald)">${SPK()}</button>
          <button class="b" style="left:175px;top:263px" data-f="hold">HOLD</button>
          <button class="b" style="left:324px;top:263px" data-f="contacts" title="Kontakter">Memory</button>
          <div class="dp-nav">
            <button class="u" data-f="up">▲</button><button class="d" data-f="down">▼</button>
            <button class="l" data-f="call" title="Ring / besvar">${TEL}</button><button class="r" data-f="clear" title="Slet">✕</button>
            <button class="s" data-f="set">SET</button>
          </div>
          ${keys.map((k, i) => `<button class="k" style="left:${175 + (i % 3) * 68}px;top:${320 + Math.floor(i / 3) * 38}px" data-k="${k}"><b>${k}</b><small>${LETTERS[k] ?? ''}</small></button>`).join('')}
          <button class="b w58" style="left:175px;top:482px" data-f="hang" title="Læg på / afvis">R</button>
          <button class="b w58" style="left:243px;top:482px" data-f="redial" title="Genkald">${REDIAL}</button>
          <button class="b w58" style="left:311px;top:482px" data-f="${sup ? 'recents' : 'mute'}" title="${sup ? 'Seneste opkald' : 'Lyd fra'}">${SPK('#4cd964')}</button>
        </div>
        <div class="dp-cradle"></div>
        <div class="dp-handset" title="Røret: løft = besvar / ring, læg på = afslut">
          <svg viewBox="0 0 123 503" width="123" height="503">
            <defs><linearGradient id="dpg" x1="0" x2="1"><stop offset="0" stop-color="#1c1c1d"/><stop offset=".5" stop-color="#101010"/><stop offset="1" stop-color="#0b0b0b"/></linearGradient></defs>
            <rect x="1.5" y="1.5" width="120" height="500" rx="24" fill="url(#dpg)" stroke="#1d1d1d" stroke-width="1"/>
            <path d="M12 30 Q12 12 30 12 H93" fill="none" stroke="#ffffff14" stroke-width="3"/>
            <circle cx="62" cy="70" r="16" fill="#cfcfd1"/><circle cx="62" cy="70" r="8" fill="#0b0b0c"/>
          </svg>
        </div>
      </div></div>`;
    this.fitBox = root.querySelector('.dp-fit'); this.dev = root.querySelector('.dp');
    this.$ = (s) => root.querySelector(s);
    const fit = () => {
      const r = this.fitBox.getBoundingClientRect();
      const sc = Math.min((r.width - 8) / 725, (r.height - 8) / 780);
      // Er køreplansmappen åben, flyttes telefonen så den ikke overlapper mappen
      // (telefonen står på sin normale plads og flyttes kun lige så meget til højre, som mappen har brug for)
      const bks = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bks')) || 1;
      const right = document.body.classList.contains('book-open') ? Math.max(0, Math.min((r.width - 725 * sc) / 2 - 6, 16 + 452 * bks + 14 + (document.body.classList.contains('dfp-dock') ? 420 : 0) - (r.width - 725 * sc) / 2)) : 0;
      this.dev.style.transform = `translate(calc(-50% + ${7.5 * sc + right}px), -50%) scale(${sc})`;
    };
    this.fit = fit; new ResizeObserver(fit).observe(this.fitBox); window.addEventListener('resize', fit); fit();

    root.querySelectorAll('[data-k]').forEach((b) => b.onpointerdown = (e) => { e.preventDefault(); this.digit(b.dataset.k); });
    root.querySelectorAll('[data-f]').forEach((b) => b.onclick = () => this.fn(b.dataset.f));
    this.$('.dp-handset').onclick = () => this.handset();
    document.addEventListener('keydown', (e) => {
      if (!this.visible() || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName ?? '')) return;
      if (/^[0-9*#]$/.test(e.key)) this.digit(e.key);
      else if (e.key === 'Backspace') this.fn('clear');
      else if (e.key === 'Enter') this.fn('set');
      else if (e.key === 'ArrowUp') this.fn('up');
      else if (e.key === 'ArrowDown') this.fn('down');
      else if (e.key === 'Escape') this.handset(true);
    });
    net.addEventListener('peers', () => this.draw());
    net.addEventListener('brokers', () => this.draw());
    sup?.addEventListener('change', () => this.draw());
    phone.addEventListener('state', (e) => this.onCall(e.detail));
    emergency?.addEventListener('state', () => { if (!emergency.active) this.offhook = false; this.draw(); });
    setInterval(() => this.draw(), 1000);
    this.draw();
  }

  // Røret og den tynde ledning bevæger sig sammen
  setHs(t) {
    this.hs = t;
    this.$('.dp-handset').style.transform = t ? `translate(${HS_UP.dx * t}px, ${HS_UP.dy * t}px) rotate(${HS_UP.rot * t}deg)` : '';
    const P = COIL_PTS.map((p, i) => [p[0] + (COIL_LIFT[i][0] - p[0]) * t, p[1] + (COIL_LIFT[i][1] - p[1]) * t]);
    const d = coilPath(P); for (const k of ['.c1', '.c2']) this.$(k).setAttribute('d', d);
    this.$('.w').setAttribute('d', wirePath(hsBottom(t), P[P.length - 1]));
  }

  animHs(to) {
    const from = this.hs ?? 0, t0 = performance.now(), D = 330;
    cancelAnimationFrame(this.raf);
    const step = (now) => {
      let k = Math.min(1, (now - t0) / D); k = k < 0.5 ? 2 * k * k : 1 - ((-2 * k + 2) ** 2) / 2;
      this.setHs(from + (to - from) * k);
      if (now - t0 < D) this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }

  // Lille seddel: tog i ens zone
  zoneNote() {
    const n = this.$('.dp-note'); if (!n) return;
    if (this.me.sup || this.me.zone == null) { n.hidden = true; return; }
    const z = padZone(this.me.zone);
    const t = this.net.list().filter((p) => p.role === 'LKF' && padZone(p.zone) === z).map((p) => (p.registered && p.train ? String(p.train).replace(/^0+(?=\d)/, '') : 'uden tognr')).sort((a, b) => a.localeCompare(b, 'da', { numeric: true }));
    const key = z + '|' + t.join(',');
    if (key === this.noteKey) return; this.noteKey = key;
    n.hidden = false;
    n.innerHTML = '<b></b><ul></ul>';
    n.firstChild.textContent = `Tog i zone ${z}`;
    const ul = n.lastChild;
    for (const x of t.slice(0, 6)) { const li = document.createElement('li'); li.textContent = x; ul.append(li); }
    if (t.length > 6) { const li = document.createElement('li'); li.textContent = `+${t.length - 6} flere`; ul.append(li); }
    if (!t.length) { const li = document.createElement('li'); li.textContent = 'Ingen tog'; ul.append(li); }
  }

  applyVol() {
    const l = +(localStorage.dpvol ?? 5), v = VOLS[l - 1];
    const vv = Math.min(1, v);
    setMasterVolume(v); if (this.phone.audio) this.phone.audio.volume = vv;
    this.phone.call?.relay?.setVolume?.(vv); this.emg?.setVolume?.(vv); this.sup?.setVolume?.(vv);
  }

  visible() { return this.root.getClientRects().length > 0; }
  view() { return this.emg?.active ? 'emergency' : this.phone.state !== 'idle' ? 'call' : 'idle'; }

  callTime() {
    const c = this.phone.call;
    if (!c?.t0) return 'Forbinder…';
    const s = Math.floor((Date.now() - c.t0) / 1000);
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  titleOf(who, fallback = '') { return who?.role === 'LKF' ? (who.train ? `Tog ${who.train}` : (who.num ?? who.number ?? '')) : (who?.number ?? fallback); }

  addRecent(call, reason) {
    const who = call.remote ?? {};
    this.recents.unshift({ name: this.titleOf(who), number: call.outgoing ? call.dialled : who.number, dir: call.outgoing ? 'out' : 'in',
      missed: !call.outgoing && !call.t0 && reason !== 'rejected-by-me', t: Date.now() });
    this.recents = this.recents.slice(0, 30);
    try { localStorage.setItem(RECENTS_KEY, JSON.stringify(this.recents)); } catch {}
  }

  onCall({ state, call, ended, reason, detail }) {
    this.stopTone?.(); this.stopTone = null;
    this.applyVol();
    if (state === 'ringing' && this.visible()) this.stopTone = ringing();
    if (state === 'dialling' && this.visible()) this.stopTone = ringback();
    if (state === 'active' && call && call.connected && !call.t0) { call.t0 = Date.now(); beep(1000, 80, 0.1); }
    if (ended) {
      this.addRecent(ended, reason);
      this.dialled = ''; this.mode = 'dial'; this.offhook = false;
      this.toast({ busy: 'Optaget', rejected: 'Afvist', noanswer: 'Intet svar', hangup: 'Afsluttet', failed: 'Afbrudt', error: 'Fejl' }[reason]);
    }
    this.draw();
  }

  toast(text, sub = '') { if (!text) return; this.msg = text; this.msgSub = sub; clearTimeout(this.msgT); this.msgT = setTimeout(() => { this.msg = ''; this.draw(); }, 2500); this.draw(); }

  // Lists shown on the display
  list() {
    if (this.mode === 'contacts') {
      const lkf = this.net.list().filter((p) => p.role === 'LKF');
      const mine = this.me.role === 'SUP' ? [] : lkf.filter((p) => padZone(p.zone) === padZone(this.me.zone));
      return [...mine, ...lkf.filter((p) => !mine.includes(p))].map((p) => ({ text: this.titleOf(p), peer: p, tag: 'Z' + padZone(p.zone) }));
    }
    if (this.mode === 'recents') return this.recents.map((r) => ({ text: r.number ?? '', dial: r.number, tag: r.missed ? '✕' : r.dir === 'out' ? '↗' : '↙' }));
    if (this.mode === 'listen' && this.me.sup) return this.sup.callList().map((c) => ({ text: `${c.a}>${c.b}`, listen: c.id, tag: 'Z' + padZone(c.zone) }));
    return [];
  }

  draw() {
    const v = this.view(), st = this.phone.state, c = this.phone.call ?? {};
    let l1 = '', l2 = '', blink = false;
    const inc = v === 'idle' && this.me.sup && this.sup && !this.sup.listening ? this.sup.pending() : null;
    if (inc && this.visible() && !this.supRing) this.supRing = ringing(); else if ((!inc || !this.visible()) && this.supRing) { this.supRing(); this.supRing = null; }
    const clock = new Date().toTimeString().slice(0, 5);
    if (this.msg) { l1 = this.msg; l2 = this.msgSub ?? ''; }
    else if (v === 'emergency') {
      const e = this.emg.active;
      const n = this.net.list().filter((p) => p.role === 'LKF' && padZone(p.zone) === padZone(e.zone)).length + (this.me.role === 'LKF' ? 1 : 0);
      l1 = 'NØD Z' + padZone(e.zone) + ' · læg på røret'; l2 = n ? `${n} tog` : "Ingen tog"; blink = true;
    } else if (v === 'call') {
      const t = this.titleOf(c.remote, c.dialled ?? '');
      if (st === 'ringing') { l1 = 'Opkald'; l2 = t; blink = true; }
      else if (st === 'dialling') { l1 = 'Ringer…'; l2 = t; }
      else { l1 = this.callTime() + (c.relay ? ' · relæ' : '') + (c.muted ? ' · lyd fra' : '') + (c.held ? ' · hold' : ''); l2 = t; }
    } else if (this.me.sup && this.sup?.listening) {
      const cur = this.sup.listening, lab = (x) => String(x).replace(/^Tog /, '').slice(0, 7);
      l1 = cur.state !== 'listening' ? 'Forbinder…' : cur.talking ? 'TALER · SET stop' : this.sup.pending() ? 'SET = næste · ✕ afbryd' : 'SET tal · ✕ afbryd'; l2 = `${lab(cur.info.a)}>${lab(cur.info.b)}` + (this.sup.pending() ? ` · ${1 + (this.sup.pending().more ?? 0)} venter` : '');
    } else if (inc) {
      const lab = (x) => String(x).replace(/^Tog /, '').slice(0, 6);
      l1 = `Opkald Z${padZone(inc.zone)}${inc.more ? ' +' + inc.more : ''}`; l2 = `${lab(inc.a)}>${lab(inc.b)}`; blink = true;
    } else if (this.mode === 'listen' && !this.me.sup) {
      l1 = 'Lyt med · kode'; l2 = '*'.repeat(this.code.length) || 'Kode?';
    } else if (this.mode !== 'dial') {
      const items = this.list();
      const name = { contacts: 'Kontakter', recents: 'Seneste', listen: 'Lyt med' }[this.mode];
      if (!items.length) { l1 = name; l2 = this.mode === 'listen' ? 'Ingen opkald' : 'Ingen'; }
      else {
        this.idx = Math.min(this.idx, items.length - 1);
        const it = items[this.idx];
        l1 = `${name} ${this.idx + 1}/${items.length}${it.tag ? ' ' + it.tag : ''}`; l2 = it.text;
      }
      const cur = this.sup?.listening;
      if (this.mode === 'listen' && cur) l1 = cur.state !== 'listening' ? 'Forbinder…' : cur.talking ? 'TALER · SET stop' : 'SET tal · ✕ afbryd';
    } else {
      const { up, total } = this.net.brokerCount();
      if (this.emgArmed) { l1 = 'Nød: tag røret'; l2 = 'Zone ' + padZone(this.me.zone); blink = true; }
      else if (this.offhook) { l1 = 'Tast nummer'; l2 = this.dialled; }
      else l1 = `${new Date().toLocaleDateString('da-DK', { month: '2-digit', day: '2-digit' }).replace('/', '-').replace('.', '-')} ${clock} ${'▂▄▆█'.slice(0, up ? Math.max(1, Math.round((up / total) * 4)) : 0).padEnd(4, '·')}`;
      if (!this.offhook && !this.emgArmed) l2 = this.dialled || (this.me.role === 'SUP' ? 'Supervisor' : dflNumber(this.me));
    }
    this.zoneNote();
    this.$('.dp-l1').textContent = l1.slice(0, 22);
    const l2e = this.$('.dp-l2'); l2e.innerHTML = '<span></span>'; l2e.firstChild.textContent = l2.slice(-14); l2e.classList.toggle('blink', blink);
    const off = v === 'call' || v === 'emergency' || this.offhook || !!(this.me.sup && this.sup?.listening);
    const eb = this.$('.dp-emg'); if (eb) { eb.querySelector('small').textContent = v === 'emergency' ? 'tryk på røret for at afslutte' : 'tryk her, så røret'; }
    this.$('.dp').classList.toggle('off', off); this.fit?.();
    if (this.cordOff !== off) {
      const first = this.cordOff === undefined;
      this.cordOff = off;
      if (first) this.setHs(off ? 1 : 0); else this.setHs(off ? 1 : 0);
    }
    this.$('.dp').classList.toggle('ringing', v === 'call' && st === 'ringing' || v === 'emergency');
    this.$('[data-f=mute]')?.classList.toggle('on', !!c.muted);
    this.$('[data-f=hold]')?.classList.toggle('on', !!c.held);
  }

  dialNumber(n) {
    const p = resolve(n, this.me, this.net.list());
    if (!p) { this.offhook = false; return this.toast('Intet svar', n); }
    this.phone.dial(p, n);
  }

  digit(k) {
    keyClick();
    const v = this.view();
    if (v !== 'idle') return; // (tonevalg under opkald bruges ikke i GSM-R)
    if (this.mode === 'listen' && !this.me.sup) { if (this.code.length < 6) this.code += k; return this.draw(); }
    if (this.mode !== 'dial') { this.mode = 'dial'; }
    if (this.dialled.length < 10) this.dialled += k;
    this.draw();
  }

  handset(esc_ = false) {
    const v = this.view(), st = this.phone.state;
    if (v === 'emergency') return this.emg.canEnd ? this.emg.end() : undefined; // læg på = tryk på røret
    if (this.me.sup && this.sup && v === 'idle') {
      if (this.sup.listening) { this.sup.stop(); return this.draw(); }
      if (this.sup.pending()) { esc_ ? this.sup.skip() : this.sup.accept(); return this.draw(); }
    }
    if (v === 'call') return st === 'ringing' ? (esc_ ? this.phone.reject() : this.phone.accept()) : this.phone.hangup();
    // Nød: tryk på NØD og derefter røret → nødopkald til alle i zonen
    if (this.emgArmed && !esc_) { this.emgArmed = false; clearTimeout(this.emgT); this.offhook = true; beep(425, 120, 0.08); return this.emg.start(); }
    if (esc_) { this.offhook = false; this.dialled = ''; this.emgArmed = false; this.mode = 'dial'; return this.draw(); }
    // Ligger røret ude (løftet, intet opkald), lægger et tryk på røret det altid på igen – det ringer aldrig op.
    if (this.offhook) { this.offhook = false; this.dialled = ''; return this.draw(); }
    // Opkald: skriv nummeret og tryk på røret → ringer op
    if (this.dialled) { this.offhook = true; return this.dialNumber(this.dialled); }
    this.offhook = true; this.mode = 'dial'; beep(425, 120, 0.08);
    this.draw();
  }

  async fn(f, fromHandset = false) {
    keyClick();
    const v = this.view(), st = this.phone.state;
    if (f === 'emg') {
      if (this.me.role === 'SUP') return;
      if (this.emg?.active) return;
      this.emgArmed = !this.emgArmed; clearTimeout(this.emgT);
      if (this.emgArmed) this.emgT = setTimeout(() => { this.emgArmed = false; this.draw(); }, 10000);
      return this.draw();
    }
    if (f === 'call') { if (this.view() === 'idle' && this.dialled) { this.offhook = true; return this.dialNumber(this.dialled); } return this.handset(); }
    if (f === 'hang') { if (this.sup?.listening) { this.sup.stop(); return this.draw(); } return this.handset(true); }
    if (f === 'clear') {
      if (this.me.sup && this.sup && v === 'idle' && !this.sup.listening && this.sup.pending()) { this.sup.skip(); return this.draw(); }
      if (this.sup?.listening && this.me.sup) { this.sup.endCall(this.sup.listening.id); this.toast('Opkald afbrudt'); return this.draw(); }
      if (st === 'ringing') return this.phone.reject();
      if (this.mode === 'listen' && !this.me.sup) this.code = this.code.slice(0, -1);
      else if (this.mode !== 'dial') this.mode = 'dial';
      else this.dialled = this.dialled.slice(0, -1);
      return this.draw();
    }
    if (f === 'vol' || ((f === 'up' || f === 'down') && v === 'call')) {
      let l = +(localStorage.dpvol ?? 5);
      l = f === 'up' ? Math.min(5, l + 1) : f === 'down' ? Math.max(1, l - 1) : (l > 1 ? l - 1 : 5);
      localStorage.dpvol = l; this.applyVol(); beep(800, 150, 0.1);
      return this.toast('Lyd ' + '▮'.repeat(l) + '▯'.repeat(5 - l), l + '/5');
    }
    if (f === 'mute') { if (v === 'call') this.phone.setMuted(!this.phone.call?.muted); return this.draw(); }
    if (f === 'hold') { if (v === 'call' && st === 'active') { this.phone.call.held ? this.phone.resume() : this.phone.hold(); } return this.draw(); }
    if (f === 'redial') {
      const r = this.recents.find((x) => x.dir === 'out' && x.number);
      if (v !== 'idle') return;
      if (!r) return this.toast('Intet nummer');
      return this.dialNumber(r.number);
    }
    if (['contacts', 'recents', 'listen'].includes(f)) { if (v === 'idle') { this.mode = this.mode === f ? 'dial' : f; this.idx = 0; } return this.draw(); }
    if (f === 'up' || f === 'down') {
      const n = this.list().length;
      if (n) this.idx = (this.idx + (f === 'down' ? 1 : n - 1)) % n;
      return this.draw();
    }
    if (f === 'set') {
      if (this.me.sup && this.sup && v === 'idle' && !this.sup.listening && this.sup.pending()) { this.sup.accept(); return this.draw(); }
      if (this.me.sup && this.sup?.listening && v === 'idle') { if (this.sup.pending()) this.sup.accept(); else this.sup.talk(); return this.draw(); }
      if (v === 'call' && st === 'ringing') return this.phone.accept();
      if (v !== 'idle') return;
      if (this.mode === 'listen') {
        if (!this.me.sup) { const ok = await this.sup.unlock(this.code); this.code = ''; if (!ok) this.toast('Forkert kode'); return this.draw(); }
        if (this.sup.listening) { this.sup.talk(); return this.draw(); }
        const it = this.list()[this.idx]; if (it) this.sup.listen(it.listen); return this.draw();
      }
      if (this.mode !== 'dial') {
        const it = this.list()[this.idx];
        if (it?.peer) return this.phone.dial(it.peer, numberOf(it.peer) ?? it.peer.role);
        if (it?.dial) return this.dialNumber(it.dial);
        return;
      }
      if (this.dialled) return this.dialNumber(this.dialled);
      if (fromHandset) this.toast('Tast nr.');
    }
  }
}
