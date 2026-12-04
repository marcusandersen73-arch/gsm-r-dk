// DFL telephone: an ordinary desk phone (not a smartphone): handset with coiled cord, small LCD, keypad.
// Generic look, no brand. Same interface as the old DflPhone: new DeskPhone(root, {net, phone, me, emergency, sup}), toast().
//   Handset = off-hook: click to answer / hang up / dial. LCD shows time, dialled number, contacts, recent calls.
import { ringing, ringback, beep, keyClick } from './tones.js';
import { resolve, numberOf, dflNumber, padZone } from './numbers.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const W = 400, H = 620;
function grille(cx, cy) { let o = ''; for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) if (Math.abs(r) + Math.abs(c) < 4) o += `<circle cx="${cx + c * 9}" cy="${cy + r * 9}" r="2.2"/>`; return o; }
// spiralledning: slynger sig fra rørets nederste ende ned langs bunden
function coil() {
  const pts = []; const N = 700;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const x = 56 + 100 * t * t + 8 * Math.sin(t * 6), y = 410 + 185 * t;
    const a = t * 62;
    pts.push([x + Math.cos(a) * 24, y + Math.sin(a) * 15]);
  }
  return 'M' + pts.map((q) => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' L');
}
const LETTERS = { 2: 'ABC', 3: 'DEF', 4: 'GHI', 5: 'JKL', 6: 'MNO', 7: 'PQRS', 8: 'TUV', 9: 'WXYZ' };
const RECENTS_KEY = 'gsmr-recents';

export class DeskPhone {
  constructor(root, { net, phone, me, emergency, sup }) {
    this.root = root; this.sup = sup; this.net = net; this.phone = phone; this.me = me; this.emg = emergency;
    this.mode = 'dial'; // dial | contacts | recents | listen
    this.idx = 0; this.dialled = ''; this.code = '';
    try { this.recents = JSON.parse(localStorage.getItem(RECENTS_KEY)) ?? []; } catch { this.recents = []; }
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
    root.innerHTML = `
      <div class="dp-fit"><div class="dp" style="width:${W}px;height:${H}px">
        <svg class="dp-cord" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><path d="${coil()}" fill="none" stroke="#0d0d0f" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/><path d="${coil()}" fill="none" stroke="#34363b" stroke-width="3" stroke-linecap="round" transform="translate(-2,-2)"/></svg>
        <div class="dp-body">
          <div class="dp-lcd"><div class="dp-l1"></div><div class="dp-l2"></div></div>
          <div class="dp-mid">
            <div class="dp-col"><button data-f="redial">Genkald</button><button data-f="hold">Hold</button></div>
            <div class="dp-circle">
              <button class="u" data-f="up">▲</button><button class="d" data-f="down">▼</button>
              <button class="l" data-f="clear">◀</button><button class="r" data-f="recents">▶</button>
              <button class="s" data-f="set">SET</button>
            </div>
            <div class="dp-col"><button data-f="mute">Lyd fra</button><button data-f="contacts">Kontakt</button></div>
          </div>
          ${sup ? '<button class="dp-sup" data-f="listen">Lyt med</button>' : ''}
          <div class="dp-pad">${keys.map((k) => `<button data-k="${k}"><b>${k}</b><small>${LETTERS[k] ?? ''}</small></button>`).join('')}</div>
        </div>
        <div class="dp-handset" title="Røret: løft = besvar / ring, læg på = afslut">
          <svg viewBox="0 0 104 400" width="104" height="400">
            <defs><linearGradient id="dpg" x1="0" x2="1"><stop offset="0" stop-color="#2a2c30"/><stop offset=".45" stop-color="#141517"/><stop offset="1" stop-color="#0a0a0b"/></linearGradient></defs>
            <path d="M4 22 Q4 4 26 4 H78 Q100 4 100 22 V76 Q88 96 86 124 V276 Q88 304 100 324 V378 Q100 396 78 396 H26 Q4 396 4 378 V324 Q16 304 18 276 V124 Q16 96 4 76 Z" fill="url(#dpg)" stroke="#3a3c41" stroke-width="2"/>
            <path d="M18 112 Q20 96 12 82" fill="none" stroke="#ffffff22" stroke-width="2"/>
            <g fill="#000">${grille(52, 40)}${grille(52, 360)}</g>
            <rect x="74" y="170" width="8" height="60" rx="4" fill="#26282b"/>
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
      l1 = `${clock}  ${'▂▄▆█'.slice(0, up ? Math.max(1, Math.round((up / total) * 4)) : 0).padEnd(4, '·')}`;
      l2 = this.dialled || (this.me.role === 'SUP' ? 'Supervisor' : dflNumber(this.me));
    }
    this.$('.dp-l1').textContent = l1;
    const l2e = this.$('.dp-l2'); l2e.textContent = l2.slice(-16); l2e.classList.toggle('blink', blink);
    this.$('.dp').classList.toggle('off', v !== 'idle');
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
