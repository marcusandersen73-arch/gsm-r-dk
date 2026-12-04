// DFL telephone: an ordinary desk phone (not a smartphone): handset with coiled cord, small LCD, keypad.
// Generic look, no brand. Same interface as the old DflPhone: new DeskPhone(root, {net, phone, me, emergency, sup}), toast().
//   Handset = off-hook: click to answer / hang up / dial. LCD shows time, dialled number, contacts, recent calls.
import { ringing, ringback, beep, keyClick } from './tones.js';
import { resolve, numberOf, dflNumber, padZone } from './numbers.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const LETTERS = { 2: 'ABC', 3: 'DEF', 4: 'GHI', 5: 'JKL', 6: 'MNO', 7: 'PQRS', 8: 'TUV', 9: 'WXYZ' };
const RECENTS_KEY = 'gsmr-recents';
const SPK = (c = '#f4f4f4') => `<svg viewBox="0 0 24 24" width="14" height="14"><path fill="${c}" d="M3 9v6h4l5 4V5L7 9z"/><path fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12"/></svg>`;
const TEL = '<svg viewBox="0 0 24 24" width="13" height="13"><path fill="#f4f4f4" d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z"/></svg>';
const REDIAL = '<svg viewBox="0 0 24 24" width="14" height="14"><path fill="none" stroke="#f4f4f4" stroke-width="2.2" stroke-linecap="round" d="M5 12a7 7 0 1 0 2.2-5.1M4.5 4v4.5H9"/><path stroke="#f4f4f4" stroke-width="2" stroke-linecap="round" d="M12 8.5V12l2.5 1.5"/></svg>';
const W = 600, H = 760;
const REST = { x: 165, y: 365 }, UP = { x: -150, y: 40 };
const WIRE_END = { x: 300, y: 544 };
// Spiralledning: tyk spiral fra rørets nederste venstre side, stor sløjfe ned og til højre, derefter en tynd ledning op til bunden af telefonen.
function coil(B) {
  const P = [B, { x: B.x - 120, y: B.y + 230 }, { x: B.x + 90, y: 735 }, { x: B.x + 235, y: 650 }];
  const at = (t) => { const u = 1 - t; return [0, 1].map((k) => { const c = k ? 'y' : 'x'; return u * u * u * P[0][c] + 3 * u * u * t * P[1][c] + 3 * u * t * t * P[2][c] + t * t * t * P[3][c]; }); };
  const pts = []; const N = 900;
  for (let i = 0; i <= N; i++) {
    const t = i / N, [x, y] = at(t), [x2, y2] = at(Math.min(1, t + 0.002));
    let tx = x2 - x, ty = y2 - y; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const a = t * 36 * Math.PI * 2;
    const nx = -ty, ny = tx;
    pts.push([x + nx * Math.cos(a) * 17 + tx * Math.sin(a) * 15, y + ny * Math.cos(a) * 17 + ty * Math.sin(a) * 15]);
  }
  const wire = `M${P[3].x} ${P[3].y} Q ${P[3].x - 40} ${P[3].y - 70} ${WIRE_END.x} ${WIRE_END.y}`;
  return { coil: 'M' + pts.map((q) => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' L'), wire };
}

export class DeskPhone {
  constructor(root, { net, phone, me, emergency, sup }) {
    this.root = root; this.sup = sup; this.net = net; this.phone = phone; this.me = me; this.emg = emergency;
    this.mode = 'dial'; // dial | contacts | recents | listen
    this.idx = 0; this.dialled = ''; this.code = '';
    try { this.recents = JSON.parse(localStorage.getItem(RECENTS_KEY)) ?? []; } catch { this.recents = []; }
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
    root.innerHTML = `
      <div class="dp-fit"><div class="dp" style="width:${W}px;height:${H}px">
        <svg class="dp-cord" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
          <path class="w" fill="none" stroke="#111" stroke-width="4" stroke-linecap="round"/>
          <path class="c1" fill="none" stroke="#0a0a0b" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>
          <path class="c2" fill="none" stroke="#3a3c41" stroke-width="2.5" stroke-linecap="round" transform="translate(-2,-3)"/>
        </svg>
        <div class="dp-body">
          <i class="dp-line" style="top:185px"></i><i class="dp-line" style="top:300px"></i>
          <div class="dp-lcd"><div class="dp-l1"></div><div class="dp-l2"></div></div>
          <button class="b" style="left:175px;top:205px" data-f="${sup ? 'listen' : 'recents'}" title="${sup ? 'Lyt med' : 'Seneste opkald'}">P</button>
          <button class="b" style="left:324px;top:205px" data-f="mute" title="Lyd fra">${SPK()}</button>
          <button class="b" style="left:175px;top:263px" data-f="hold">HOLD</button>
          <button class="b" style="left:324px;top:263px" data-f="contacts" title="Kontakter">Memory</button>
          <div class="dp-nav">
            <button class="u" data-f="up">▲</button><button class="d" data-f="down">▼</button>
            <button class="l" data-f="call" title="Ring / besvar">${TEL}</button><button class="r" data-f="clear" title="Slet">✕</button>
            <button class="s" data-f="set">SET</button>
          </div>
          ${keys.map((k, i) => `<button class="k" style="left:${175 + (i % 3) * 68}px;top:${320 + Math.floor(i / 3) * 38}px" data-k="${k}"><b>${k}</b><small>${LETTERS[k] ?? ''}</small></button>`).join('')}
          <button class="b" style="left:175px;top:483px" data-f="hang" title="Læg på / afvis">R</button>
          <button class="b" style="left:243px;top:483px" data-f="redial" title="Genkald">${REDIAL}</button>
          <button class="b" style="left:311px;top:483px" data-f="${sup ? 'recents' : 'mute'}" title="${sup ? 'Seneste opkald' : 'Lyd fra'}">${SPK('#4cd964')}</button>
        </div>
        <div class="dp-cradle"></div>
        <div class="dp-handset" title="Røret: løft = besvar / ring, læg på = afslut">
          <svg viewBox="0 0 123 510" width="123" height="510">
            <defs><linearGradient id="dpg" x1="0" x2="1"><stop offset="0" stop-color="#1c1d1f"/><stop offset=".3" stop-color="#0b0b0c"/><stop offset="1" stop-color="#030303"/></linearGradient></defs>
            <rect x="1.5" y="1.5" width="120" height="507" rx="24" fill="url(#dpg)" stroke="#303236" stroke-width="2"/>
            <path d="M12 30 Q12 12 30 12 H93" fill="none" stroke="#ffffff1c" stroke-width="2"/>
            <circle cx="62" cy="70" r="16" fill="#e4e4e6"/><circle cx="62" cy="70" r="8" fill="#0b0b0c"/>
          </svg>
        </div>
      </div></div>`;
    this.fitBox = root.querySelector('.dp-fit'); this.dev = root.querySelector('.dp');
    this.$ = (s) => root.querySelector(s);
    const fit = () => {
      const r = this.fitBox.getBoundingClientRect();
      const sc = Math.min(1, (r.width - 16) / W, (r.height - 16) / H);
      this.dev.style.transform = `translate(-50%, -50%) scale(${sc})`;
    };
    new ResizeObserver(fit).observe(this.fitBox); fit();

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
    emergency?.addEventListener('state', () => this.draw());
    setInterval(() => this.draw(), 1000);
    this.draw();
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
    if (state === 'ringing' && this.visible()) this.stopTone = ringing();
    if (state === 'dialling' && this.visible()) this.stopTone = ringback();
    if (state === 'active' && call && call.connected && !call.t0) { call.t0 = Date.now(); beep(1000, 80, 0.1); }
    if (ended) {
      this.addRecent(ended, reason);
      this.dialled = ''; this.mode = 'dial';
      this.toast({ busy: 'Optaget', rejected: 'Afvist', noanswer: 'Intet svar', hangup: 'Opkaldet er afsluttet', failed: 'Forbindelsen blev afbrudt', error: 'Fejl: ' + (detail ?? '') }[reason]);
    }
    this.draw();
  }

  toast(text) { if (!text) return; this.msg = text; clearTimeout(this.msgT); this.msgT = setTimeout(() => { this.msg = ''; this.draw(); }, 3000); this.draw(); }

  // Lists shown on the display
  list() {
    if (this.mode === 'contacts') {
      const lkf = this.net.list().filter((p) => p.role === 'LKF');
      const mine = this.me.role === 'SUP' ? [] : lkf.filter((p) => padZone(p.zone) === padZone(this.me.zone));
      return [...mine, ...lkf.filter((p) => !mine.includes(p))].map((p) => ({ text: this.titleOf(p), peer: p }));
    }
    if (this.mode === 'recents') return this.recents.map((r) => ({ text: r.number ?? '', dial: r.number, tag: r.missed ? '✕' : r.dir === 'out' ? '↗' : '↙' }));
    if (this.mode === 'listen' && this.me.sup) return this.sup.callList().map((c) => ({ text: `${c.a}>${c.b}`, listen: c.id, tag: 'Z' + padZone(c.zone) }));
    return [];
  }

  draw() {
    const v = this.view(), st = this.phone.state, c = this.phone.call ?? {};
    let l1 = '', l2 = '', blink = false;
    const clock = new Date().toTimeString().slice(0, 5);
    if (this.msg) { l1 = ''; l2 = this.msg; }
    else if (v === 'emergency') {
      const e = this.emg.active;
      l1 = 'NØDOPKALD ' + padZone(e.zone); l2 = e.info?.train ? `Tog ${e.info.train}` : (e.info?.number ?? ''); blink = true;
    } else if (v === 'call') {
      const t = this.titleOf(c.remote, c.dialled ?? '');
      if (st === 'ringing') { l1 = 'Indgående opkald'; l2 = t; blink = true; }
      else if (st === 'dialling') { l1 = 'Ringer op…'; l2 = t; }
      else { l1 = this.callTime() + (c.relay ? ' via mødested' : '') + (c.muted ? ' · lyd fra' : '') + (c.held ? ' · hold' : ''); l2 = t; }
    } else if (this.mode === 'listen' && !this.me.sup) {
      l1 = 'Lyt med · skriv kode'; l2 = '*'.repeat(this.code.length) || 'Kode?';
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
      if (this.mode === 'listen' && cur) l1 = cur.state === 'listening' ? 'LYTTER MED · SET stopper' : 'Forbinder…';
    } else {
      const { up, total } = this.net.brokerCount();
      l1 = `${new Date().toLocaleDateString('da-DK', { month: '2-digit', day: '2-digit' }).replace('/', '-').replace('.', '-')} ${clock} ${'▂▄▆█'.slice(0, up ? Math.max(1, Math.round((up / total) * 4)) : 0).padEnd(4, '·')}`;
      l2 = this.dialled || (this.me.role === 'SUP' ? 'Supervisor' : dflNumber(this.me));
    }
    this.$('.dp-l1').textContent = l1;
    const l2e = this.$('.dp-l2'); l2e.textContent = l2.slice(-16); l2e.classList.toggle('blink', blink);
    const off = v !== 'idle';
    this.$('.dp').classList.toggle('off', off);
    if (this.cordOff !== off) {
      this.cordOff = off;
      const d = coil(off ? { x: REST.x + UP.x, y: REST.y + UP.y } : REST);
      this.$('.c1').setAttribute('d', d.coil); this.$('.c2').setAttribute('d', d.coil); this.$('.w').setAttribute('d', d.wire);
    }
    this.$('.dp').classList.toggle('ringing', v === 'call' && st === 'ringing' || v === 'emergency');
    this.$('[data-f=mute]').classList.toggle('on', !!c.muted);
    this.$('[data-f=hold]').classList.toggle('on', !!c.held);
  }

  dialNumber(n) {
    const p = resolve(n, this.me, this.net.list());
    if (!p) return this.toast(`Ingen svarer: ${n}`);
    this.phone.dial(p, n);
  }

  digit(k) {
    keyClick();
    const v = this.view();
    if (v !== 'idle') return; // (tonevalg under opkald bruges ikke i GSM-R)
    if (this.mode === 'listen' && !this.me.sup) { if (this.code.length < 12) this.code += k; return this.draw(); }
    if (this.mode !== 'dial') { this.mode = 'dial'; }
    if (this.dialled.length < 20) this.dialled += k;
    this.draw();
  }

  handset(esc_ = false) {
    const v = this.view(), st = this.phone.state;
    if (v === 'emergency') return this.emg.end();
    if (v === 'call') return st === 'ringing' ? (esc_ ? this.phone.reject() : this.phone.accept()) : this.phone.hangup();
    if (esc_) return;
    this.fn('set', true);
  }

  async fn(f, fromHandset = false) {
    keyClick();
    const v = this.view(), st = this.phone.state;
    if (f === 'call') return this.handset();
    if (f === 'hang') return this.handset(true);
    if (f === 'clear') {
      if (st === 'ringing') return this.phone.reject();
      if (this.mode === 'listen' && !this.me.sup) this.code = this.code.slice(0, -1);
      else if (this.mode !== 'dial') this.mode = 'dial';
      else this.dialled = this.dialled.slice(0, -1);
      return this.draw();
    }
    if (f === 'mute') { if (v === 'call') this.phone.setMuted(!this.phone.call?.muted); return this.draw(); }
    if (f === 'hold') { if (v === 'call' && st === 'active') { this.phone.call.held ? this.phone.resume() : this.phone.hold(); } return this.draw(); }
    if (f === 'redial') {
      const r = this.recents.find((x) => x.dir === 'out' && x.number);
      if (v !== 'idle') return;
      if (!r) return this.toast('Intet at genkalde');
      return this.dialNumber(r.number);
    }
    if (['contacts', 'recents', 'listen'].includes(f)) { if (v === 'idle') { this.mode = this.mode === f ? 'dial' : f; this.idx = 0; } return this.draw(); }
    if (f === 'up' || f === 'down') {
      const n = this.list().length;
      if (n) this.idx = (this.idx + (f === 'down' ? 1 : n - 1)) % n;
      return this.draw();
    }
    if (f === 'set') {
      if (v === 'call' && st === 'ringing') return this.phone.accept();
      if (v !== 'idle') return;
      if (this.mode === 'listen') {
        if (!this.me.sup) { const ok = await this.sup.unlock(this.code); this.code = ''; if (!ok) this.toast('Forkert kode'); return this.draw(); }
        if (this.sup.listening) { this.sup.stop(); return this.draw(); }
        const it = this.list()[this.idx]; if (it) this.sup.listen(it.listen); return this.draw();
      }
      if (this.mode !== 'dial') {
        const it = this.list()[this.idx];
        if (it?.peer) return this.phone.dial(it.peer, numberOf(it.peer) ?? it.peer.role);
        if (it?.dial) return this.dialNumber(it.dial);
        return;
      }
      if (this.dialled) return this.dialNumber(this.dialled);
      if (fromHandset) this.toast('Tast nummer');
    }
  }
}
