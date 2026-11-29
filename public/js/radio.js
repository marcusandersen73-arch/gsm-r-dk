// LKF cab radio, modelled on the Funkwerk MESA 23 / MMIS cab unit as described in the
// Train Sim World 4 "DB BR 101 Expert Driver's Manual" pp.180–213 (page numbers below refer to it).
// 360 x 128 pixel 1-bit display (p.182). Texts translated to Danish (own translation, not from a Danish source).
import { keyClick, warnTone, ringback, ringing, beep } from './tones.js';
import { resolve, pad5, numberOf } from './numbers.js';

const W = 360, H = 128;
const SIDE = 23;          // left softkey column (softkeys 11–14)
const BAR = 104;          // top of bottom softkey bar (softkeys 1–0)
const RX = 250;           // left edge of right status panel
const FONT = 'bold 11px Arial, sans-serif';
const SMALL = 'bold 9px Arial, sans-serif';

const FC_LIST = ['01', '02', '03', '04', '05']; // p.191: Tf1..Tf5
const FC_NAME = { '01': 'Lkf1', '02': 'Lkf2', '03': 'Lkf3', '04': 'Lkf4', '05': 'Lkf5' };

const WAHL_MENU = ['Dynamisk telefonbog', 'Telefonbog', 'Sidst kaldte', 'Indgående opkald', 'Indtast nummer',
  'Lkf-konference', 'Aktivér VGC', 'EF-SDN', 'Aktivér VBC', 'Ring til VGC', 'Ring til VBC']; // p.198 (Wahl-Menü)
// p.188 (Sonstige). Item 1 "Zone" is NOT from the source: it replaces "Netzwahl manuell" (manual network
// selection), because zones stand in for the radio cells that pick the controller on the real network.
const ANDET_MENU = ['Zone', 'Sprog', 'Læs beskeder', 'Send beskeder', 'Køretøjsovervågning', 'Selvtest', 'Service',
  'Indstil ur', 'Automatisk netvalg', 'CB-beskeder'];

export class CabRadio {
  constructor(root, { net, phone, me, onLog }) {
    this.net = net; this.phone = phone; this.me = me; this.log = onLog ?? (() => {});
    this.invert = false;
    this.volume = 3; // 1..5 (p.184: five sections)
    this.mode = null; // 'volume' while adjusting
    this.stack = [];
    this.screen = { kind: 'main' };
    this.msg = null;
    this.hist = { dialled: [], rung: [] };
    this.build(root);
    phone.addEventListener('state', (e) => this.onCall(e.detail));
    this.applyVolume();
    setInterval(() => this.draw(), 250);
    this.draw();
  }

  // ---------- DOM ----------
  build(root) {
    root.innerHTML = `
      <div class="cab">
        <div class="hard left">
          <button data-k="emg" class="emg" title="Nødopkald">🚨</button>
          <button data-k="sc" title="]2[ – ring til DFL (1300)">]2[</button>
          <button data-k="zub" title="Togpersonale">Tog</button>
          <button data-k="pa" title="Højttaler">🔊</button>
          <button data-k="ic" title="Intercom">(–)</button>
        </div>
        <div class="soft side">${[11, 12, 13, 14].map((n) => `<button data-k="s${n}">${n}</button>`).join('')}</div>
        <div class="screen"><canvas width="${W}" height="${H}"></canvas>
          <div class="soft bottom">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((n) => `<button data-k="s${n}">${n}</button>`).join('')}</div>
        </div>
        <div class="hard right">
          <button data-k="reset" title="Reset">R</button>
          <button data-k="up" title="Op">▲</button>
          <button data-k="down" title="Ned">▼</button>
          <button data-k="enter" title="Enter">E</button>
        </div>
      </div>
      <div class="easy"></div>`;
    this.easy = root.querySelector('.easy');
    this.easy.addEventListener('click', (e) => {
      const a = e.target.closest('button')?.dataset.a;
      if (a === 'call') this.key('sc');
      if (a === 'accept') this.phone.accept();
      if (a === 'reject') this.phone.reject();
      if (a === 'hangup') this.phone.hangup();
      if (a === 'zone') {
        const v = prompt('Hvilken zone er du i? (et tal, fx 1)', String(Number(this.me.zone)));
        if (v && /^\d{1,5}$/.test(v.trim())) { this.net.setMe({ zone: pad5(v.trim()) }); this.onZone?.(); this.flash(`Zone ${pad5(v.trim())} valgt`); }
      }
    });
    this.cv = root.querySelector('canvas');
    this.g = this.cv.getContext('2d');
    root.querySelectorAll('button[data-k]').forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); this.key(b.dataset.k); }));
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT') return;
      const map = { ArrowUp: 'up', ArrowDown: 'down', Enter: 'enter', Backspace: 's14', Escape: 's11' };
      const k = /^[0-9]$/.test(e.key) ? 's' + e.key : map[e.key];
      if (k) { e.preventDefault(); this.key(k); }
    });
  }

  // ---------- state helpers ----------
  get registered() { return !!this.me.registered; }
  push(s) { this.stack.push(this.screen); this.screen = s; this.draw(); }
  pop() { this.screen = this.stack.pop() ?? { kind: 'main' }; this.draw(); }
  home() { this.stack = []; this.screen = { kind: 'main' }; this.draw(); }
  flash(text, ms = 1800, then) {
    this.msg = { text, until: Date.now() + ms };
    setTimeout(() => { if (this.msg?.text === text) this.msg = null; then?.(); this.draw(); }, ms);
    this.draw();
  }
  applyVolume() { const v = [0.2, 0.4, 0.6, 0.8, 1][this.volume - 1]; this.phone.audio.volume = v; this.phone.call?.relay?.setVolume(v); }

  // ---------- keys ----------
  key(k) {
    keyClick();
    const st = this.phone.state;

    if (this.mode === 'volume') { // p.185
      if (k === 'up') this.volume = Math.min(5, this.volume + 1);
      else if (k === 'down') this.volume = Math.max(1, this.volume - 1);
      else if (k === 'enter' || k === 's11') this.mode = null;
      else warnTone();
      this.applyVolume(); return this.draw();
    }
    if (k === 'reset') { this.home(); return; }

    // Call screens (pp.205–206)
    // Besides the softkeys from the manual, E answers and R rejects/hangs up (simpler to use).
    if (st === 'dialling') { if (k === 's0' || k === 'reset') this.phone.hangup(); else this.sidebar(k) || warnTone(); return; }
    if (st === 'ringing') { if (k === 's6' || k === 'enter') this.phone.accept(); else if (k === 's9' || k === 'reset') this.phone.reject(); else this.sidebar(k) || warnTone(); return; }
    if (st === 'active') { if (k === 's0' || k === 'reset') this.phone.hangup(); else this.sidebar(k) || warnTone(); return; }

    if (k === 'sc') return this.dial('1300'); // ]2[ hardkey: secondary controller (p.181, p.209)
    if (['emg', 'zub', 'pa', 'ic'].includes(k)) return warnTone(); // not implemented yet

    const s = this.screen;
    if (s.kind === 'main') return this.keyMain(k);
    if (s.kind === 'zd') return this.keyZd(k);
    if (s.kind === 'entry') return this.keyEntry(k);
    if (s.kind === 'list') return this.keyList(k);
  }

  // Sidebar softkeys 11–13 when not used by the page (p.184)
  sidebar(k) {
    if (k === 's11') { this.mode = 'volume'; this.draw(); return true; }
    if (k === 's12') { this.invert = !this.invert; this.draw(); return true; }
    return false;
  }

  keyMain(k) { // p.187
    if (this.sidebar(k)) return;
    if (k === 's1') return this.dial('1200');
    if (k === 's0') return this.push({ kind: 'list', title: 'Andet', items: ANDET_MENU, sel: 0, onEnter: (i) => this.andetMenu(i) });
    if (k === 's5') return this.push({ kind: 'list', title: 'Opkaldsmenu', items: WAHL_MENU, sel: 0, onEnter: (i) => this.wahlMenu(i) });
    if (k === 's9') return this.push({ kind: 'zd', title: 'Togdata' });
    warnTone();
  }

  wahlMenu(i) {
    if (i === 4) return this.push({ kind: 'entry', title: 'Indtast nummer', label: 'Nummer :', value: '', max: 20, onEnter: (v) => v && this.dial(v) });
    if (i === 2 || i === 3) {
      const items = i === 2 ? this.hist.dialled : this.hist.rung;
      return this.push({ kind: 'list', title: WAHL_MENU[i], items, sel: 0, onEnter: (j) => items[j] && this.dial(items[j]) });
    }
    warnTone();
  }

  andetMenu(i) {
    if (i === 0) return this.push({ kind: 'entry', title: 'Zone', label: 'Zone (1–99999) :', value: '', max: 5,
      onEnter: (v) => { if (!v) return; this.net.setMe({ zone: pad5(v) }); this.onZone?.(); this.flash(`Zone ${pad5(v)} valgt`); } });
    warnTone();
  }

  keyZd(k) { // pp.189–193
    if (k === 's11') return this.pop();
    const hasTn = !!this.me.train;
    if (k === 's1') return this.push({ kind: 'entry', title: 'Togdata', label: 'Tognummer :', value: '', max: 8, onEnter: (v) => this.setTrain(v) });
    if (k === 's2') return this.push({ kind: 'list', title: 'Funktionskode', items: FC_LIST.map((f) => `FK ${f} (${FC_NAME[f]})`), sel: FC_LIST.indexOf(this.me.fc), onEnter: (i) => this.setFc(FC_LIST[i]) });
    if (k === 's3') return this.push({ kind: 'list', title: 'Selskab', items: [this.me.evu], sel: 0, onEnter: () => {} });
    if (k === 's5' && hasTn && !this.registered) return this.register();
    if (k === 's7' && this.registered) return this.deregister();
    if (k === 's9' && hasTn) return this.interrogate();
    warnTone();
  }

  keyEntry(k) { // p.182: digits via softkeys, 14 = backspace, Enter accepts
    const s = this.screen;
    if (k === 's11') return this.pop();
    if (k === 's14') { s.value = s.value.slice(0, -1); return this.draw(); }
    const m = /^s(\d)$/.exec(k);
    if (m) { if (s.value.length < s.max) s.value += m[1]; return this.draw(); }
    if (k === 'enter') { const v = s.value; this.pop(); s.onEnter(v); return; }
    warnTone();
  }

  keyList(k) { // p.183
    const s = this.screen;
    if (k === 's11') return this.pop();
    if (!s.items.length) return warnTone();
    if (k === 'up') s.sel = (s.sel - 1 + s.items.length) % s.items.length;
    else if (k === 'down') s.sel = (s.sel + 1) % s.items.length;
    else if (/^s\d$/.test(k)) { const n = Number(k.slice(1)) || 10; if (n <= s.items.length) s.sel = n - 1; else warnTone(); }
    else if (k === 'enter') { const i = s.sel; this.pop(); s.onEnter(i); return; }
    else warnTone();
    this.draw();
  }

  // ---------- train data ----------
  setTrain(v) {
    if (!v) return;
    const tn = v.length < 5 ? pad5(v) : v; // p.190: padded to 5 digits
    const wasReg = this.registered;
    this.net.setMe({ train: tn, registered: false });
    if (wasReg) this.register(); // p.190: re-register automatically
  }

  setFc(fc) {
    const wasReg = this.registered;
    this.net.setMe({ fc, registered: false });
    if (wasReg) this.register();
  }

  register() { // p.192
    const taken = this.net.list().find((p) => p.role === 'LKF' && p.registered && p.train === this.me.train && p.fc === this.me.fc);
    this.flash('Togdata tilmeldes...', 1200, () => {
      if (taken) {
        this.push({ kind: 'list', title: 'Tognummer optaget', items: ['Ret togdata', 'Ring til optaget nummer', 'Gentag tilmelding'], sel: 0,
          onEnter: (i) => {
            if (i === 0) this.push({ kind: 'zd', title: 'Togdata' });
            else if (i === 1) this.dial(numberOf(taken));
            else { this.net.send(taken.id, 'force-dereg', {}); this.net.setMe({ registered: true }); this.flash('Tilmelding gennemført!'); }
          } });
        return;
      }
      this.net.setMe({ registered: true });
      this.flash('Tilmelding gennemført!');
    });
  }

  deregister() { // p.193
    this.flash('Togdata afmeldes...', 1200, () => this.net.setMe({ registered: false }));
  }

  interrogate() { // p.193
    this.flash('Togdata kontrolleres...', 1200, () => this.flash(this.registered ? 'Gyldig registrering!' : 'Ingen registrering!'));
  }

  forcedOff() { // p.192–193: force deregistered by someone else, confirm with Enter
    this.net.setMe({ registered: false });
    this.push({ kind: 'list', title: 'Togdata', items: ['Togdata afmeldt!'], sel: 0, onEnter: () => {} });
  }

  // ---------- calls ----------
  dial(number) {
    this.hist.dialled = [number, ...this.hist.dialled.filter((n) => n !== number)].slice(0, 10); // p.200
    let peer = resolve(number, this.me, this.net.list());
    if (!peer && /^13\d\d$/.test(number)) {
      // No DFL in my zone: if only one DFL is online, call that one; if several, let the driver pick.
      const dfls = this.net.list().filter((p) => p.role === 'DFL');
      if (dfls.length === 1) peer = dfls[0];
      else if (dfls.length > 1) {
        return this.push({ kind: 'list', title: 'Vælg DFL', items: dfls.map((d) => `${d.name} (zone ${pad5(d.zone)})`), sel: 0,
          onEnter: (i) => { this.home(); this.phone.dial(dfls[i], numberOf(dfls[i])); } });
      }
    }
    if (!peer) { warnTone(); this.flash(`${number} kan ikke nås`, 2500); this.log(`Ingen svarer på ${number}`); return; }
    this.home();
    this.phone.dial(peer, number);
  }

  onCall({ state, call, ended, reason }) {
    this.stopTone?.(); this.stopTone = null;
    if (state === 'dialling') this.stopTone = ringback();
    if (state === 'ringing') {
      this.stopTone = ringing();
      const n = call.remote?.number;
      if (n) this.hist.rung = [n, ...this.hist.rung.filter((x) => x !== n)].slice(0, 10);
    }
    if (state === 'active' && !call?.connectedBeep) { call.connectedBeep = true; beep(1000, 80, 0.1); }
    if (state === 'idle' && ended) {
      const t = { busy: 'Optaget', rejected: 'Opkald afvist', noanswer: 'Intet svar', hangup: 'Samtale afsluttet', failed: 'Forbindelse tabt', error: 'Fejl' }[reason];
      if (t) this.flash(t, 2500);
    }
    this.draw();
  }

  // Big plain buttons under the radio (not part of the real radio).
  drawEasy() {
    const st = this.phone.state;
    const dfl = this.net.list().filter((p) => p.role === 'DFL');
    const html = {
      idle: `<button data-a="call" class="green">📞 Ring til DFL</button><button data-a="zone">Zone ${pad5(this.me.zone)} – skift</button>
             <span>${dfl.length ? `DFL online: ${dfl.map((d) => `${d.name} (zone ${Number(d.zone)})`).join(', ')}` : 'Ingen DFL online endnu'}</span>`,
      dialling: '<span>Ringer op…</span><button data-a="hangup" class="red">Læg på</button>',
      ringing: '<button data-a="accept" class="green">📞 Svar</button><button data-a="reject" class="red">Afvis</button>',
      active: `<span>${this.phone.call?.connected ? 'I samtale' : 'Forbinder…'}${this.phone.call?.relay ? ' (via mødested)' : ''}</span><button data-a="hangup" class="red">Læg på</button>`,
    }[st];
    if (html !== this.easyHtml) { this.easyHtml = html; this.easy.innerHTML = html; }
  }

  // ---------- drawing ----------
  draw() {
    this.drawEasy();
    const g = this.g;
    const bg = this.invert ? '#e8e8e0' : '#0c0c0c';
    const fg = this.invert ? '#0c0c0c' : '#e8e8e0';
    this.fg = fg; this.bg = bg;
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.strokeStyle = fg; g.fillStyle = fg; g.lineWidth = 1; g.textBaseline = 'top';
    const blink = Math.floor(Date.now() / 500) % 2 === 0;

    // frame lines
    this.line(SIDE + 0.5, 0, SIDE + 0.5, H);
    this.line(SIDE, BAR + 0.5, W, BAR + 0.5);
    this.line(0, BAR + 0.5, SIDE, BAR + 0.5);
    for (let i = 1; i < 4; i++) this.line(0, i * 26 + 0.5, SIDE, i * 26 + 0.5);
    this.line(RX + 0.5, 0, RX + 0.5, BAR);
    this.line(SIDE, 12.5, RX, 12.5);

    // clock (p.182)
    const now = new Date();
    g.font = FONT; g.textAlign = 'left';
    g.fillText(now.toTimeString().slice(0, 8), SIDE + 5, 1);
    this.line(SIDE + 56.5, 0, SIDE + 56.5, 12);

    const st = this.phone.state;
    const s = this.screen;
    const inCall = st !== 'idle';
    const sub = !inCall && s.kind !== 'main';
    const title = inCall ? 'GSM-R DK' : sub ? s.title : 'GSM-R DK';
    if (sub) { g.fillRect(SIDE + 58, 1, RX - SIDE - 60, 11); g.fillStyle = bg; }
    g.textAlign = 'center'; g.fillText(title, (SIDE + 58 + RX) / 2, 1); g.fillStyle = fg;

    // train data status (p.183): flashing while not registered
    const show = this.registered || blink;
    g.textAlign = 'right';
    if (show) {
      if (this.me.train) g.fillText(this.me.train, W - 3, 1);
      g.fillText(`FK ${this.me.fc} (${FC_NAME[this.me.fc]})`, W - 3, 13);
    }
    g.fillText(this.me.evu, W - 3, 25);
    this.line(RX + 4, 36.5, W - 3, 36.5);
    g.fillText(`Zone ${pad5(this.me.zone)}`, W - 3, 38); // not from the source
    this.line(RX, 50.5, W, 50.5);

    // connectivity (p.184): mast + up to 4 bars = number of brokers reachable
    const { up } = this.net.brokerCount();
    if (up > 0) {
      const x = W - 44, y = 92;
      this.line(x + 3.5, y - 9, x + 3.5, y + 2); this.line(x, y - 9.5, x + 7, y - 9.5);
      for (let i = 0; i < Math.min(4, up + 1); i++) g.fillRect(x + 7, y - 1 - i * 3, 3, 2);
    }
    // volume wedge (p.184): five sections
    const vx = W - 30, vy = 62, vw = 26, vh = 34;
    g.beginPath(); g.moveTo(vx, vy); g.lineTo(vx + vw, vy); g.lineTo(vx + vw, vy + vh); g.closePath(); g.stroke();
    for (let i = 0; i < this.volume; i++) {
      const y0 = vy + (i * vh) / 5, y1 = vy + ((i + 1) * vh) / 5;
      const xa = vx + (vw * i) / 5;
      g.fillRect(xa + 2, y0 + 1, vx + vw - xa - 3, y1 - y0 - 1);
    }
    if (this.mode === 'volume' && blink) { g.fillStyle = bg; g.fillRect(vx - 2, vy - 2, vw + 4, vh + 4); g.fillStyle = fg; }

    // sidebar 11–13 icons (p.184), or page actions
    this.drawSide(s, inCall);

    g.textAlign = 'left'; g.font = FONT;
    if (inCall) this.drawCall(st);
    else if (s.kind === 'main') this.drawMain();
    else if (s.kind === 'zd') this.drawZd();
    else if (s.kind === 'entry') this.drawEntry(s, blink);
    else if (s.kind === 'list') this.drawList(s);

    if (this.msg) {
      g.fillStyle = bg; g.fillRect(SIDE + 4, 40, RX - SIDE - 8, 26); g.fillStyle = fg;
      g.strokeRect(SIDE + 4.5, 40.5, RX - SIDE - 9, 25);
      g.textAlign = 'center'; g.fillText(this.msg.text, (SIDE + RX) / 2, 47);
    }
  }

  line(x1, y1, x2, y2) { const g = this.g; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }

  softLabels(labels) { // labels for softkeys 1..0
    const g = this.g; const cw = (W - SIDE) / 10;
    g.font = SMALL; g.textAlign = 'center';
    labels.forEach((l, i) => {
      const x = SIDE + i * cw;
      if (i > 0) this.line(Math.round(x) + 0.5, BAR, Math.round(x) + 0.5, H);
      if (!l) return;
      if (typeof l === 'function') l(x + cw / 2, BAR + 12);
      else g.fillText(l, x + cw / 2, BAR + 8);
    });
    g.font = FONT;
  }

  drawSide(s, inCall) {
    const g = this.g;
    const sub = !inCall && s.kind !== 'main';
    if (sub) { // "zurück" on softkey 11 (pp.182–183)
      g.font = SMALL; g.textAlign = 'center';
      g.fillText('til-', SIDE / 2, 4); g.fillText('bage', SIDE / 2, 13);
      if (s.kind === 'entry') { g.font = FONT; g.fillText('←', SIDE / 2, BAR + 7); }
      g.font = FONT; return;
    }
    // 11: volume wedge, 12: contrast, 13: brightness
    g.beginPath(); g.moveTo(5, 20); g.lineTo(18, 20); g.lineTo(18, 8); g.closePath(); g.fill();
    g.beginPath(); g.arc(11.5, 39, 5.5, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(11.5, 39, 5.5, -Math.PI / 2, Math.PI / 2); g.fill();
    g.beginPath(); g.arc(11.5, 65, 3.5, 0, Math.PI * 2); g.stroke();
    for (let a = 0; a < 8; a++) { const c = Math.cos(a * Math.PI / 4), si = Math.sin(a * Math.PI / 4); this.line(11.5 + c * 5, 65 + si * 5, 11.5 + c * 8, 65 + si * 8); }
  }

  drawMain() { // p.187 softkey row
    this.softLabels([
      (x, y) => this.icon('ctrl', x, y, 0.42, '1'),
      'Lkf',
      (x, y) => this.icon('ctrl', x, y, 0.42, 'ϟ'),
      'TP', '123', '→☎', 'Rang', 'SYS', 'TD', 'Menu']);
  }

  drawZd() { // pp.189–190
    const hasTn = !!this.me.train;
    this.softLabels(['TN', 'FK', 'Selsk', '', hasTn && !this.registered ? 'Tilm.' : '', '', this.registered ? 'Afm.' : '', '', hasTn ? 'Kontr.' : '', '']);
  }

  drawEntry(s, blink) { // p.182, p.190
    const g = this.g;
    g.fillText(s.label, SIDE + 8, 18);
    g.fillText(s.value, SIDE + 12, 31);
    const w = g.measureText(s.value).width;
    const full = s.value.length >= s.max;
    if (blink) g.fillRect(SIDE + 13 + w, 31, full ? 2 : 6, 11); // caret narrows at max length
    this.softLabels(['1', '2', '3', '4', '5', '6', '7', '8', '9', '0']);
  }

  drawList(s) { // p.183
    const g = this.g;
    if (!s.items.length) { g.fillText('Listen er tom', SIDE + 4, 15); this.softLabels([]); return; }
    const rows = 6, top = Math.max(0, Math.min(s.sel - 2, s.items.length - rows));
    for (let i = top; i < Math.min(s.items.length, top + rows); i++) {
      const y = 14 + (i - top) * 15;
      const text = `${i + 1} - ${s.items[i]}`;
      if (i === s.sel) { g.fillRect(SIDE + 2, y, RX - SIDE - 20, 13); g.fillStyle = this.bg; g.fillText(text, SIDE + 4, y + 1); g.fillStyle = this.fg; }
      else g.fillText(text, SIDE + 4, y + 1);
    }
    if (s.items.length > 1) { g.textAlign = 'center'; g.fillText('⇕', RX - 9, 40); g.textAlign = 'left'; }
    this.softLabels(s.items.slice(0, 10).map((_, i) => String((i + 1) % 10)));
  }

  drawCall(st) { // pp.203–206
    const g = this.g; const c = this.phone.call ?? {};
    const remoteNo = c.outgoing ? c.dialled : (c.remote?.number ?? '?');
    if (st === 'dialling') { g.fillText('Ringer op', SIDE + 4, 15); g.fillText(remoteNo, SIDE + 4, 28); }
    if (st === 'ringing') { g.fillText('Opkald fra', SIDE + 4, 15); g.fillText(remoteNo, SIDE + 4, 28); }
    if (st === 'active') {
      g.fillText(remoteNo, SIDE + 4, 28);
      if (c.remote?.name) { g.font = SMALL; g.fillText(c.remote.name, SIDE + 4, 42); g.font = FONT; }
      g.fillRect(SIDE + 3, 56, 48, 13); g.fillStyle = this.bg; g.fillText('Tal nu!', SIDE + 5, 57); g.fillStyle = this.fg;
    }
    // big icon: caller function (DFL = secondary controller ]2[, p.203) or call state (p.204)
    const blink = Math.floor(Date.now() / 500) % 2 === 0;
    const kind = st === 'dialling' ? 'dial' : st === 'ringing' ? 'ring' : 'est';
    const ix = 190, iy = 52;
    if (st !== 'ringing' || blink) {
      g.fillRect(ix - 27, iy - 27, 54, 54);
      g.fillStyle = this.bg; g.strokeStyle = this.bg;
      if (c.remote?.role === 'DFL' && st === 'active') this.icon('ctrl', ix, iy, 1, '2');
      else this.icon(kind, ix, iy, 1);
      g.fillStyle = this.fg; g.strokeStyle = this.fg;
    }
    if (st === 'ringing') this.softLabels(['', '', '', '', '', 'Svar', '', '', 'Afvis', '']);
    else this.softLabels(['', '', '', st === 'active' ? 'DTMF' : '', '', '', '', '', '', (x, y) => this.icon('hook', x, y, 0.5)]);
  }

  // Vector icons approximating the symbols on pp.203–204
  icon(kind, x, y, s, digit) {
    const g = this.g;
    g.save(); g.translate(x, y); g.scale(s, s); g.lineWidth = 4; g.lineCap = 'butt';
    const bracketL = () => { g.beginPath(); g.moveTo(-18, -18); g.quadraticCurveTo(-4, 0, -18, 18); g.stroke(); };
    const bracketR = () => { g.beginPath(); g.moveTo(18, -18); g.quadraticCurveTo(4, 0, 18, 18); g.stroke(); };
    if (kind === 'ctrl') {
      bracketL(); bracketR();
      g.font = 'bold 22px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(digit, 0, 1);
    } else if (kind === 'hook') {
      g.beginPath(); g.moveTo(-16, 4); g.quadraticCurveTo(0, -12, 16, 4); g.lineWidth = 6; g.stroke();
    } else {
      bracketL();
      g.beginPath(); g.moveTo(14, -16); g.lineTo(14, 16); g.stroke();
      g.lineWidth = 3;
      if (kind === 'est') { g.beginPath(); g.moveTo(-8, 0); g.lineTo(14, 0); g.stroke(); }
      if (kind === 'dial') { g.beginPath(); g.moveTo(-8, 0); g.lineTo(6, 0); g.stroke(); g.beginPath(); g.moveTo(10, 0); g.lineTo(2, -6); g.lineTo(2, 6); g.fill(); }
      if (kind === 'ring') { g.beginPath(); g.moveTo(14, 0); g.lineTo(0, 0); g.stroke(); g.beginPath(); g.moveTo(-6, 0); g.lineTo(2, -6); g.lineTo(2, 6); g.fill(); }
    }
    g.restore();
  }
}
