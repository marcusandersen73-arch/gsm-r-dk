// LKF cab radio. Look: the Danish GSM-R cab radio from the user's photo (keys around the display; white on black at the user's request).
// Functions: Funkwerk MESA 23 as described in the Train Sim World 4 "DB BR 101 Expert Driver's Manual"
// pp.180–213 (page numbers below refer to it), adapted to the user's key layout:
//   top key )1( and softkey 1 = call DFL, 4 = train number, 0 = zone, 11 (X) = back/cancel,
//   12 (wedge) = volume, 13 (sun) = light/dark display, ▲▼ alone = volume, 14 (✓) = OK.
// Texts are Danish (own translation, not from a Danish source).
import { showTimetable, closeTimetable } from './timetable.js';
import { msgChime, keyClick, warnTone, ringback, ringbackCall, ringbackLkf, ringing, beep, setMasterVolume, repeat } from './tones.js';
import { resolve, pad5, padZone, numberOf } from './numbers.js';
import { VERSION } from './update.js';

// Display in logical units; proportions measured on the user's photo (display ≈ 1.61 : 1).
const W = 400, H = 248;
const RES = 3;     // canvas pixels per unit (sharp when scaled up to full screen)
const SIDE = 38;   // left column with the icons for softkeys 11–14
const TOP = 37;    // bottom of the title bar
const BAR = 212;   // top of the bottom softkey row (1–0)
const RX = 276;    // left edge of the right status panel
const SIDE_ROWS = [[58, 97], [97, 137], [137, 177], [177, 212]]; // softkeys 11..14

// Whole radio laid out on a 1222 x 847 board = pixel positions measured on the user's photo
// (only the brand logo is left out). The board is scaled to fit the window.
export const BOARD_W = 1222, BOARD_H = 847;
const POS = {
  emg: [58, 108, 104, 104],
  pc: [449, 90, 62, 60], zub: [529, 90, 62, 60], pa: [609, 90, 62, 60], ic: [691, 90, 62, 60],
  reset: [1048, 63, 56, 56],
  s11: [108, 296, 62, 58], s12: [108, 375, 62, 58], s13: [108, 453, 62, 58], s14: [108, 531, 62, 58],
  up: [1053, 326, 62, 62], down: [1053, 406, 62, 62],
  screen: [196, 152, 820, 532],
  ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((n, i) => ['s' + n, [248 + i * 78, 700, 60, 60]])),
};
const at = (k) => { const [x, y, w, h] = POS[k]; return `left:${x}px;top:${y}px;width:${w}px;height:${h}px`; };
const FONT = '15px Arial, sans-serif';
const BIG = '19px Arial, sans-serif';
const SMALL = '11px Arial, sans-serif';

const FC_LIST = ['01', '02', '03', '04', '05']; // p.191: Tf1..Tf5
const FC_NAME = { '01': 'Lkf1', '02': 'Lkf2', '03': 'Lkf3', '04': 'Lkf4', '05': 'Lkf5' };

const WAHL_MENU = ['Dynamisk telefonbog', 'Telefonbog', 'Sidst kaldte', 'Indgående opkald', 'Indtast nummer',
  'Lkf-konference', 'Aktivér VGC', 'EF-SDN', 'Aktivér VBC', 'Ring til VGC', 'Ring til VBC']; // p.198

// Small inline SVGs for the hard keys above the screen (drawn after the photo).
const SVG = {
  // )1( : two bold curved brackets around a "1"
  ctrl1: '<svg viewBox="0 0 44 36"><path d="M7 4c7 4 9 9 9 14s-2 10-9 14M37 4c-7 4-9 9-9 14s2 10 9 14" stroke="currentColor" stroke-width="4" fill="none" stroke-linecap="square"/><text x="22" y="25" font-size="16" font-family="Arial" font-weight="bold" text-anchor="middle" fill="currentColor">1</text></svg>',
  // horn: small mouthpiece on the left, flaring bell to the right (outline)
  horn: '<svg viewBox="0 0 44 36"><path d="M5 12h7l26-7v26l-26-7H5z M12 12v12 M18 10.5v15" stroke="currentColor" stroke-width="2.6" fill="none" stroke-linejoin="round"/></svg>',
  // loudspeaker filled, with three sound bars
  speaker: '<svg viewBox="0 0 44 36"><path d="M5 13h7l11-9v28l-11-9H5z" fill="currentColor"/><path d="M28 13v10M32 10v16M36 7v22" stroke="currentColor" stroke-width="2.4"/></svg>',
  // intercom: (|—|)
  intercom: '<svg viewBox="0 0 44 36"><path d="M9 4c-5 6-5 22 0 28M35 4c5 6 5 22 0 28M15 18h14M15 11v14M29 11v14" stroke="currentColor" stroke-width="3" fill="none"/></svg>',
  // emergency: front of a train with rays (lit red)
  emg: '<svg viewBox="0 0 40 40"><rect x="12" y="12" width="16" height="17" rx="3" fill="none" stroke="currentColor" stroke-width="2.4"/><rect x="15" y="15" width="10" height="6" fill="currentColor"/><circle cx="16" cy="25" r="1.6" fill="currentColor"/><circle cx="24" cy="25" r="1.6" fill="currentColor"/><path d="M15 29l-2.5 4M25 29l2.5 4M20 4v5M11 6.5l2.5 4M29 6.5l-2.5 4M5.5 13l4 2M34.5 13l-4 2" stroke="currentColor" stroke-width="2.2"/></svg>',
  up: '<svg viewBox="0 0 30 30"><path d="M15 6.5L25.5 23H4.5z" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linejoin="round"/></svg>',
  down: '<svg viewBox="0 0 30 30"><path d="M15 23.5L25.5 7H4.5z" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linejoin="round"/></svg>',
};

export class CabRadio {
  constructor(root, { net, phone, me, emergency, onLog, sup }) {
    this.root = root; this.sup = sup;
    this.net = net; this.phone = phone; this.me = me; this.emg = emergency; this.log = onLog ?? (() => {});
    emergency?.addEventListener('state', () => { this.standby = false; this.home(); this.draw(); });
    try { this.light = localStorage.getItem('gsmr-light') === '1'; } catch { this.light = false; } // sun key: light/dark
    net.addEventListener('peers', () => { if (!this.ttOn()) closeTimetable(); }); // supervisor slår køreplaner fra
    this.inbox = []; // beskeder fra DFL i kø (kun i hukommelsen – skrives ned selv)
    net.addEventListener('message', (e) => {
      const m = e.detail; if (m.type !== 'dfl-msg' || !m.text) return;
      if (this.inbox.some((x) => x.mid === m.mid)) return;
      this.inbox.push({ mid: m.mid, from: m.from, text: String(m.text).slice(0, 160), t: m.t });
      this.note('Besked fra DFL'); this.draw();
    });
    this.volume = 3; // 1..5 – starter altid på trin 3
    this.mode = null; // 'volume' while adjusting
    this.stack = [];
    this.screen = { kind: 'main' };
    this.msg = null;
    this.hist = { dialled: [], rung: [] };
    this.events = [];      // logbog (taste 6)
    this.standby = false;  // taste 3: skærmen slukket til en tast trykkes
    const flag = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v === '1'; } catch { return d; } };
    this.loud = flag('gsmr-loud', false);       // højttaler (hård tast over skærmen)
    this.keySound = flag('gsmr-keysound', true);
    this.build(root);
    phone.addEventListener('state', (e) => this.onCall(e.detail));
    net.addEventListener('peers', () => { // to tog tilmeldte samtidig med samme nummer: den der var først beholder det
      if (!this.me.registered) return;
      const o = this.net.list().find((p) => p.role === 'LKF' && p.id !== this.me.id && p.registered && p.train && p.train === this.me.train);
      if (o && ((o.regAt ?? 0) < (this.me.regAt ?? 0) || ((o.regAt ?? 0) === (this.me.regAt ?? 0) && o.id < this.me.id))) this.busyTrain(o);
    });
    this.applyVolume();
    setInterval(() => this.draw(), 250);
    this.draw();
  }

  // ---------- DOM ----------
  build(root) {
    const key = (k, inner, cls = '', title = '') => `<button data-k="${k}" class="key ${cls}" style="${at(k)}" title="${title}">${inner}</button>`;
    root.innerHTML = `
      <div class="cab-fit">
        <div class="cab" style="width:${BOARD_W}px;height:${BOARD_H}px">
          ${key('emg', SVG.emg, 'emg', 'Nødopkald')}
          ${key('pc', SVG.ctrl1, 'icon', 'Ring til DFL')}${key('zub', SVG.horn, 'icon', 'Togpersonale')}${key('pa', SVG.speaker, 'icon', 'Højttaler')}${key('ic', SVG.intercom, 'icon', 'Intercom')}
          ${key('reset', 'R', '', 'R')}
          ${[11, 12, 13, 14].map((n) => key('s' + n, n)).join('')}
          <div class="c-screen" style="${at('screen')}"><canvas width="${W * RES}" height="${H * RES}"></canvas></div>
          ${key('up', SVG.up, 'icon', 'Op')}${key('down', SVG.down, 'icon', 'Ned')}
          ${[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((n) => key('s' + n, n)).join('')}
        </div>
      </div>`;
    this.cv = root.querySelector('canvas');
    this.g = this.cv.getContext('2d');
    this.fitBox = root.querySelector('.cab-fit');
    this.board = root.querySelector('.cab');
    // Scale the board to the space available (follows window size and phone rotation).
    const fit = () => {
      const r = this.fitBox.getBoundingClientRect();
      const sc = Math.min(r.width / BOARD_W, r.height / BOARD_H);
      this.board.style.transform = `translate(-50%, -50%) scale(${sc})`;
    };
    new ResizeObserver(fit).observe(this.fitBox);
    window.addEventListener('orientationchange', () => setTimeout(fit, 300));
    fit();
    root.querySelectorAll('button[data-k]').forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); this.key(b.dataset.k); }));
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || !this.visible()) return;
      const map = { ArrowUp: 'up', ArrowDown: 'down', Enter: 's14', Backspace: 's11', Escape: 's11' };
      const k = /^[0-9]$/.test(e.key) ? 's' + e.key : map[e.key];
      if (k) { e.preventDefault(); this.key(k); }
    });
  }

  // Supervisor har både radio og telefon; kun den der vises må ringe og reagere på taster.
  visible() { return this.root.getClientRects().length > 0; }

  // Supervisor: nyt opkald et sted ringer ind som et normalt opkald (i kø) og tages med Svar
  supIn() { return this.sup && !this.sup.listening && this.phone.state === 'idle' && !this.emg?.active ? this.sup.pending() : null; }
  drawSupIn(inc, blink) {
    const g = this.g, lab = (x) => String(x).replace(/^Tog /, '').slice(0, 9);
    g.font = FONT; g.fillText('Opkald i zone ' + padZone(inc.zone), SIDE + 6, TOP + 8);
    g.font = BIG; g.fillText(`${lab(inc.a)} > ${lab(inc.b)}`, SIDE + 6, TOP + 30);
    g.font = FONT; if (inc.more) g.fillText(`+${inc.more} i kø`, SIDE + 6, TOP + 56);
    if (blink) { g.fillRect(192, 126, 68, 68); g.fillStyle = this.bg; g.strokeStyle = this.bg; this.icon('ring', 226, 160, 1.25); g.fillStyle = this.fg; g.strokeStyle = this.fg; }
    this.softRow(['', '', '', '', '', 'Svar', '', '', 'Afvis', '']);
  }
  drawSupLis(lis) {
    const g = this.g, lab = (x) => String(x).replace(/^Tog /, '').slice(0, 9);
    g.font = FONT; g.fillText(lis.state === 'listening' ? (lis.talking ? 'Du taler' : 'Lytter med') : 'Forbinder…', SIDE + 6, TOP + 8);
    g.font = BIG; g.fillText(`${lab(lis.info.a)} > ${lab(lis.info.b)}`, SIDE + 6, TOP + 30);
    g.font = FONT; g.fillText('Zone ' + padZone(lis.info.zone), SIDE + 6, TOP + 56);
    g.fillText('Tast 0: bryd ind / afbryd', SIDE + 6, TOP + 84);
    const w = this.sup.pending(); // et andet opkald venter, mens man lytter
    if (w) { g.fillText(`Venter: ${lab(w.a)} > ${lab(w.b)}${w.more ? ' +' + w.more : ''}`, SIDE + 6, TOP + 108); g.fillText('✓ = tag det', SIDE + 6, TOP + 130); }
    this.softRow(['', '', '', '', '', '', '', '', '', (x, y) => this.icon('hook', x, y, 0.6)]);
  }

  // ---------- state helpers ----------
  // Besked fra DFL: vises som en funktion på skærmen, men først når der ikke er et opkald (ellers står den i kø)
  msgIn() { return !this.sup && this.inbox.length && this.phone.state === 'idle' && !this.emg?.active && !this.fail ? this.inbox[0] : null; }
  drawMsg(m) {
    const g = this.g; g.font = FONT; g.fillText('Besked fra DFL' + (this.inbox.length > 1 ? `  (+${this.inbox.length - 1})` : ''), SIDE + 6, TOP + 6);
    g.font = BIG; const words = m.text.split(/\s+/), lines = []; let l = '';
    for (const w of words) { if (g.measureText((l + ' ' + w).trim()).width > RX - SIDE - 16 && l) { lines.push(l); l = w; } else l = (l + ' ' + w).trim(); }
    if (l) lines.push(l);
    lines.slice(0, 6).forEach((x, i) => g.fillText(x, SIDE + 6, TOP + 32 + i * 22));
    g.font = FONT; g.fillText('✓ = Forstået', SIDE + 6, BAR - 22);
    this.softRow([]);
  }
  get registered() { return !!this.me.registered; }
  push(s) { this.stack.push(this.screen); this.screen = s; this.draw(); }
  pop() { this.screen = this.stack.pop() ?? { kind: 'main' }; this.draw(); }
  home() { this.stack = []; this.screen = { kind: 'main' }; this.draw(); }
  note(text) { this.events.unshift({ t: new Date(), text }); this.events.length = Math.min(this.events.length, 30); }
  flash(text, ms = 1800, then) {
    this.note(text);
    this.msg = { text, until: Date.now() + ms };
    setTimeout(() => { if (this.msg?.text === text) this.msg = null; then?.(); this.draw(); }, ms);
    this.draw();
  }
  applyVolume() { // trin 1–5; alt (toner, tastelyd, stemmer) er skruet 1,5× op. Stemmer kan højst være 1.
    const v = [0.045, 0.15, 0.375, 0.825, 1.5][this.volume - 1], vv = Math.min(1, v);
    setMasterVolume(v); this.phone.audio.volume = vv; this.phone.call?.relay?.setVolume(vv); this.emg?.setVolume(vv); this.sup?.setVolume?.(vv); }

  // ---------- keys ----------
  key(k) {
    if (this.standby) { this.standby = false; return this.draw(); } // første tast vækker radioen
    if (this.keySound) keyClick();
    if (k === 'enter') k = 's14';
    const st = this.phone.state;

    // Lydstyrken ændres kun med ▲▼ (og vises ved højttaler-ikonet).
    if (k === 's12') { this.flash('Lydstyrke: tryk ▲ ▼', 1500); return; }
    if (k === 's13') {
      this.light = !this.light;
      try { localStorage.setItem('gsmr-light', this.light ? '1' : '0'); } catch {}
      return this.draw();
    }
    // ▲▼ change the volume directly, except where they move through a list.
    if ((k === 'up' || k === 'down') && !(st === 'idle' && this.screen.kind === 'list')) {
      this.volume = k === 'up' ? Math.min(5, this.volume + 1) : Math.max(1, this.volume - 1);
      this.applyVolume(); return this.draw();
    }

    // Emergency call (red key): cannot be left; only the one who started it ends it (0 or R).
    if (this.emg?.active) { if (['s0', 'reset'].includes(k) && this.emg.canEnd) this.emg.end(); else warnTone(); return; }
    if (k === 'emg') return this.emg?.start();

    const mi = this.msgIn(); // besked fra DFL: ✓ kvitterer
    if (mi) { if (k === 's14') { this.inbox.shift(); this.net.send(mi.from, 'dfl-msg-ack', { mid: mi.mid }); this.draw(); } else warnTone(); return; }

    // Supervisor: nyt opkald i kø – Svar (✓/6) lytter med, Afvis (X/9/R) springer over
    const inc = this.supIn();
    if (inc) { if (k === 's14' || k === 's6') this.sup.accept(); else if (['s11', 's9', 'reset'].includes(k)) this.sup.skip(); else warnTone(); return this.draw(); }
    if (this.sup?.listening && (k === 's14' || k === 's6') && this.sup.pending()) { this.sup.accept(); return this.draw(); }
    if (this.sup?.listening && k === 'reset') { this.sup.stop(); return this.draw(); }
    // Calls: ✓ (14) or 6 answers; X (11), 9 or R rejects; X (11), 0 or R hangs up.
    if (this.fail && st === 'idle') { if (['s11', 'reset'].includes(k)) { this.clearFail(); return this.draw(); } return warnTone(); }
    if (st === 'dialling') { if (['s11', 's9', 's0', 'reset'].includes(k)) this.phone.hangup(); else warnTone(); return; }
    if (st === 'ringing') { if (k === 's14' || k === 's6') this.phone.accept(); else if (['s11', 's9', 'reset'].includes(k)) this.phone.reject(); else warnTone(); return; }
    if (st === 'active') { if (['s11', 's0', 'reset'].includes(k)) this.phone.hangup(); else warnTone(); return; }

    if (k === 'reset') { this.home(); return; }
    if (k === 'pc') return this.dial('1300');
    if (k === 'pa') return this.toggleLoud();
    if (['zub', 'ic'].includes(k)) return warnTone(); // Togpersonale og Intercom er opkald – endnu ikke lavet

    const s = this.screen;
    if (s.kind === 'main') return this.keyMain(k);
    if (s.kind === 'zd') return this.keyZd(k);
    if (s.kind === 'entry') return this.keyEntry(k);
    if (s.kind === 'list') return this.keyList(k);
  }

  keyMain(k) {
    // User's layout: 1 = call DFL, 4 = enter train number, 0 = change zone, 5 = dial a number.
    if (k === 's1') return this.dial('1300');
    if (k === 's4') return this.registered ? this.deregister() : this.enterTrain(); // 4: tilmeld tognummer / når tilmeldt: afmeld
    if (k === 's0') return this.sup ? this.supMenu() : this.enterZone();
    if (k === 's5') return this.wahlMenu(4);
    if (k === 's2') return this.netInfo();
    if (k === 's3') { this.standby = true; return this.draw(); }
    if (k === 's6') return this.logbook();
    if (k === 's8') return this.toggleRegistration();
    if (k === 's9') return this.settings();
    if (k === 's7') return this.push({ kind: 'list', title: 'Opkaldsmenu', items: WAHL_MENU, sel: 0, onEnter: (i) => this.wahlMenu(i) });
    warnTone();
  }

  // Train number entry; ✓ registers the train straight away.
  enterTrain() {
    this.push({ kind: 'entry', title: 'Togdata', label: 'Tognummer:', value: '', max: 8, onEnter: (v) => {
      if (!v) return;
      this.net.setMe({ train: v.length < 5 ? pad5(v) : v, registered: false });
      this.register();
    } });
  }

  // ---------- funktioner der ikke er opkald ----------
  toggleLoud() {
    this.loud = !this.loud;
    try { localStorage.setItem('gsmr-loud', this.loud ? '1' : '0'); } catch {}
    this.applyVolume();
    this.flash(this.loud ? 'Højttaler til' : 'Højttaler fra', 1500);
  }

  // Softkey 2: netværksstatus
  netInfo() {
    const { up, total } = this.net.brokerCount();
    const online = this.net.list().length;
    const items = ['Net: GSM-R DK', `Mødesteder: ${up} af ${total}`, `Signal: ${up ? Math.max(1, Math.round((up / total) * 5)) : 0} af 5`, `Online: ${online} andre`, `Version: ${VERSION}`];
    this.push({ kind: 'list', title: 'Netværk', items, sel: 0, onEnter: () => {} });
  }

  // Softkey 6: logbog over hændelser (nyeste først)
  logbook() {
    const hh = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const items = this.events.length ? this.events.map((e) => `${hh(e.t)} ${e.text}`.slice(0, 34)) : ['(ingen hændelser endnu)'];
    this.push({ kind: 'list', title: 'Logbog', items, sel: 0, onEnter: () => {} });
  }

  // Softkey 8: tilmeld/afmeld tog med ét tryk
  toggleRegistration() {
    if (!this.me.train) return this.flash('Ingen tognummer – tast 4', 2200);
    if (this.registered) this.deregister(); else this.register();
  }

  // Softkey 9: indstillinger
  settings() {
    const onoff = (b) => (b ? 'til' : 'fra');
    const items = [`Visning: ${this.light ? 'lys' : 'mørk'}`, `Tastelyd: ${onoff(this.keySound)}`, `Højttaler: ${onoff(this.loud)}`, 'Standby'];
    this.push({ kind: 'list', title: 'Indstillinger', items, sel: 0, onEnter: (i) => {
      if (i === 0) { this.light = !this.light; try { localStorage.setItem('gsmr-light', this.light ? '1' : '0'); } catch {} this.flash(`Visning: ${this.light ? 'lys' : 'mørk'}`, 1200); }
      else if (i === 1) { this.keySound = !this.keySound; try { localStorage.setItem('gsmr-keysound', this.keySound ? '1' : '0'); } catch {} this.flash(`Tastelyd ${onoff(this.keySound)}`, 1200); }
      else if (i === 2) this.toggleLoud();
      else if (i === 3) { this.standby = true; this.draw(); }
    } });
  }

  // Supervisor: Zone-tasten åbner et valg: skift zone, eller lyt med opkald i alle zoner (kun lyd, man kan ikke tale).
  supMenu() {
    if (!this.me.sup) { // låst: skriv supervisor-koden
      return this.push({ kind: 'entry', title: 'Supervisor', label: 'Kode:', value: '', max: 8, onEnter: async (v) => {
        if (v && await this.sup.unlock(v)) this.flash('Supervisor låst op', 2500);
        else { warnTone(); this.flash('Forkert kode', 2500); }
      } });
    }
    const calls = this.sup.callList();
    const lis = this.sup.listening;
    const head = lis ? ['Stop lyt med', lis.talking ? 'Stop tale' : 'Bryd ind (tal)', 'Afbryd opkald'] : [];
    const trains = this.net.list().filter((q) => q.role === 'LKF');
    const items = [...head, `Tog inde (${trains.length})`, ...(calls.length ? calls.map((c) => `Z${padZone(c.zone)} ${String(c.a).replace(/^Tog /, '').slice(0, 11)} > ${String(c.b).slice(0, 9)}${lis?.id === c.id ? ' *' : ''}`) : ['(ingen opkald lige nu)'])];
    this.push({ kind: 'list', title: 'Lyt med', items, sel: 0, onEnter: (i) => {
      if (lis && i === 0) { this.sup.stop(); return this.flash('Lytter ikke med mere'); }
      if (lis && i === 1) { const on = this.sup.talk(); return this.flash(on ? 'Du taler nu' : 'Tale slukket', 2500); }
      if (lis && i === 2) { this.sup.endCall(lis.id); return this.flash('Opkald afbrudt', 2500); }
      if (i === head.length) { // tog der er inde, med zone
        const rows = trains.map((q) => ({ z: padZone(q.zone), t: q.registered && q.train ? String(q.train).replace(/^0+(?=\d)/, '') : (q.num ?? '?') }))
          .sort((a, b) => a.z.localeCompare(b.z) || String(a.t).localeCompare(String(b.t), 'da', { numeric: true }));
        return this.push({ kind: 'list', title: 'Tog inde', items: rows.length ? rows.map((x) => `Z${x.z}  tog ${x.t}`) : ['(ingen tog)'], sel: 0, onEnter: () => {} });
      }
      const c = calls[i - head.length - 1];
      if (c) { this.sup.listen(c.id); this.flash(`Lytter med – kun lyd (zone ${padZone(c.zone)})`, 2500); }
    } });
  }

  enterZone() {
    this.push({ kind: 'entry', title: 'Zone', label: 'Zone (2 cifre):', value: '', max: 2, onEnter: (v) => {
      if (!v) return;
      this.net.setMe({ zone: padZone(v) }); this.onZone?.(); this.flash(`Zone ${padZone(v)} valgt`);
    } });
  }

  wahlMenu(i) {
    if (i === 4) return this.push({ kind: 'entry', title: 'Indtast nummer', label: 'Nummer:', value: '', max: 20, onEnter: (v) => v && this.dial(v) });
    if (i === 2 || i === 3) {
      const items = i === 2 ? this.hist.dialled : this.hist.rung;
      return this.push({ kind: 'list', title: WAHL_MENU[i], items, sel: 0, onEnter: (j) => items[j] && this.dial(items[j]) });
    }
    warnTone();
  }

  keyZd(k) { // pp.189–193
    if (k === 's11') return this.pop();
    const hasTn = !!this.me.train;
    if (k === 's1') return this.push({ kind: 'entry', title: 'Togdata', label: 'Tognummer:', value: '', max: 8, onEnter: (v) => this.setTrain(v) });
    if (k === 's2') return this.push({ kind: 'list', title: 'Funktionskode', items: FC_LIST.map((f) => `FK ${f} (${FC_NAME[f]})`), sel: FC_LIST.indexOf(this.me.fc), onEnter: (i) => this.setFc(FC_LIST[i]) });
    if (k === 's5' && hasTn && !this.registered) return this.register();
    if (k === 's7' && this.registered) return this.deregister();
    warnTone();
  }

  keyEntry(k) { // digits via softkeys 1–0, X deletes (or goes back when empty), ✓ accepts
    const s = this.screen;
    if (k === 's11') { if (s.value) { s.value = s.value.slice(0, -1); return this.draw(); } return this.pop(); }
    const m = /^s(\d)$/.exec(k);
    if (m) { if (s.value.length < s.max) s.value += m[1]; return this.draw(); }
    if (k === 's14') { const v = s.value; this.pop(); s.onEnter(v); return; }
    warnTone();
  }

  keyList(k) { // p.183
    const s = this.screen;
    if (k === 's11') return this.pop();
    if (!s.items.length) return warnTone();
    if (k === 'up') s.sel = (s.sel - 1 + s.items.length) % s.items.length;
    else if (k === 'down') s.sel = (s.sel + 1) % s.items.length;
    else if (/^s\d$/.test(k)) { const n = Number(k.slice(1)) || 10; if (n <= s.items.length) s.sel = n - 1; else warnTone(); }
    else if (k === 's14') { const i = s.sel; this.pop(); s.onEnter(i); return; }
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

  // Et tognummer kan kun bruges af ét tog ad gangen: er det optaget af en anden, afvises tilmeldingen.
  ttOn() { return !!this.me.tt || this.net.list().some((p) => p.role === 'SUP' && p.tt); } // køreplaner slås til af en supervisor
  takenBy() { return this.net.list().find((p) => p.role === 'LKF' && p.id !== this.me.id && p.registered && p.train && p.train === this.me.train); }

  busyTrain(taken) {
    const bad = this.me.train; this.net.setMe({ train: '', registered: false });
    this.push({ kind: 'list', title: `Tognummer ${String(bad).replace(/^0+(?=\d)/, '')} optaget`, items: ['Ret tognummer', 'Ring til optaget nummer'], sel: 0,
      onEnter: (i) => { if (i === 0) this.enterTrain(); else this.dial(numberOf(taken)); } });
  }

  register() { // p.192
    const t0 = this.takenBy(); if (t0) return this.busyTrain(t0);
    this.flash('Togdata tilmeldes...', 4000, () => {
      const taken = this.takenBy(); if (taken) return this.busyTrain(taken); // optaget imens
      this.net.setMe({ registered: true, regAt: Date.now() });
      this.flash('Tilmelding gennemført!', 2500);
      if (this.visible() && this.ttOn()) showTimetable(this.me.train); // køreplanen kommer op som et papir
    });
  }

  deregister() { // p.193
    this.flash('Togdata afmeldes...', 4000, () => { this.net.setMe({ registered: false, train: '' }); closeTimetable(); this.flash('Afmeldt', 2000); });
  }

  forcedOff() { // p.192–193: force deregistered by someone else
    this.net.setMe({ registered: false, train: '' }); closeTimetable();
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
        return this.push({ kind: 'list', title: 'Vælg DFL', items: dfls.map((d) => `${numberOf(d) ?? ''} (zone ${padZone(d.zone)})`), sel: 0,
          onEnter: (i) => { this.home(); this.phone.dial(dfls[i], numberOf(dfls[i])); } });
      }
    }
    if (!peer) { warnTone(); this.flash(`${number} kan ikke nås`, 2500); this.log(`Ingen svarer på ${number}`); return; }
    this.home();
    this.phone.dial(peer, number);
  }

  clearFail() { this.fail = null; this.failTone?.(); this.failTone = null; }

  onCall({ state, call, ended, reason, resumed, heldEnded, remoteHeld }) {
    this.stopTone?.(); this.stopTone = null;
    this.applyVolume(); // stemmen følger altid radioens lydstyrke
    const vis = this.visible();
    if (state === 'ringing') this.standby = false;
    if (state === 'dialling') this.note(`Ringer til ${call?.dialled ?? ''}`);
    if (state === 'ringing') this.note(`Opkald fra ${call?.remote?.number ?? ''}`);
    if (state === 'dialling') this.stopTone = ringback(); // mens der ringes op: den gamle ringetone
    if (state === 'ringing') {
      // DFL ringer til LKF: brugerens optagelse; LKF ringer til LKF: den gamle ringetone
      if (vis) this.stopTone = call.remote?.role === 'DFL' ? ringbackLkf(this.phone.audio.volume) : ringing();
      const n = call.remote?.number;
      if (n) this.hist.rung = [n, ...this.hist.rung.filter((x) => x !== n)].slice(0, 10);
    }
    if (state === 'active' && !call?.connectedBeep) { call.connectedBeep = true; beep(1000, 80, 0.1); }
    if (state === 'dialling' || state === 'active' || state === 'ringing') this.clearFail();
    if (ended && !resumed && ended.outgoing && ['noanswer', 'rejected', 'busy', 'failed'].includes(reason)) {
      // Ingen tog opkaldet: "Forbindelse fejlet" + lyden (tre stigende toner, ca. 3 s pause) til man trykker X
      this.clearFail(); this.fail = { number: ended.dialled ?? '' }; this.failTone = ringbackCall();
    } else if (ended) {
      const t = { busy: 'Optaget', rejected: 'Opkald afvist', noanswer: 'Intet svar', hangup: 'Samtale afsluttet', failed: 'Forbindelse tabt', error: 'Fejl', preempted: 'Afbrudt af DFL' }[reason];
      if (resumed) this.flash('Samtale genoptaget', 2500);
      else if (t) this.flash(t, 2500);
    }
    if (heldEnded) this.flash('Opkald på hold afsluttet', 2500);
    if (remoteHeld === true) this.flash('Sat på hold af DFL-opkald', 2500);
    this.draw();
  }

  // ---------- drawing ----------
  draw() {
    const g = this.g;
    g.setTransform(RES, 0, 0, RES, 0, 0);
    const bg = this.light ? '#f2f2f2' : '#050505';
    const fg = this.light ? '#050505' : '#f2f2f2';
    this.fg = fg; this.bg = bg;
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.strokeStyle = fg; g.fillStyle = fg; g.lineWidth = 1.5; g.textBaseline = 'top'; g.lineJoin = 'miter';
    const blink = Math.floor(Date.now() / 500) % 2 === 0;
    if (this.standby) { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); return; } // taste 3: skærmen er slukket

    // frame (after the photo)
    this.line(SIDE, TOP, RX, TOP);                 // under title
    this.line(SIDE, SIDE_ROWS[0][0], SIDE, BAR);   // left column edge
    for (const [y] of SIDE_ROWS) this.line(0, y, SIDE, y);
    this.line(RX, 0, RX, BAR);                      // right panel edge
    for (const y of [29, 52, 86]) this.line(RX, y, W, y);
    this.line(0, BAR, W, BAR);                      // softkey row

    const st = this.phone.state;
    const s = this.screen;
    const inCall = st !== 'idle';
    const sub = !inCall && s.kind !== 'main';

    // title bar: network name or menu title, signal strength
    g.font = BIG; g.textAlign = 'left';
    g.fillText(sub ? s.title : 'GSM-R DK', SIDE + 3, 12);
    const { up, total } = this.net.brokerCount();
    this.signal(222, 13, up ? Math.max(1, Math.round((up / total) * 5)) : 0);

    // right panel: train number (flashes while not registered, p.183), FC + company, zone
    g.font = FONT; g.textAlign = 'right';
    if (this.registered && this.me.train) g.fillText(this.me.train, W - 4, 7);
    // User's choice: the LKF radio number instead of the function code (FC); zone on its own row.
    g.fillText(`LKF ${this.me.num ?? '---'}  ${this.me.evu}`, W - 4, 33);
    g.fillText(this.me.role === 'SUP' ? 'Alle zoner' : `Zone ${padZone(this.me.zone)}`, W - 4, 62); // zone: not on the real radio

    // volume: speaker + rising bars (after the photo)
    this.volumeIcon(blink);
    if (this.loud) { g.font = SMALL; g.textAlign = 'left'; g.fillText('H', 337, 188); g.strokeRect(333.5, 186.5, 13, 14); g.font = FONT; } // højttaler til

    this.drawSide(this.fail && st === 'idle' ? [1, 0, 0, 0] : st === 'dialling' ? [0, 1, 1, 0] : [1, 1, 1, 1]);
    g.textAlign = 'left'; g.font = FONT;
    const inc = this.supIn(), supLis = this.sup?.listening;
    const wantRing = !!inc && this.visible();
    const wantMsg = !!this.msgIn() && this.visible() && !this.standby;
    if (wantMsg && !this.msgTone) this.msgTone = repeat(msgChime, 8000); else if (!wantMsg && this.msgTone) { this.msgTone(); this.msgTone = null; }
    if (this.inbox.length && !this.msgIn() && !this.standby) { g.font = SMALL; g.textAlign = 'right'; g.fillText('✉ ' + this.inbox.length, RX - 4, 20); g.textAlign = 'left'; g.font = FONT; } // venter i kø
    if (wantRing && !this.supRing) this.supRing = ringing(); else if (!wantRing && this.supRing) { this.supRing(); this.supRing = null; }
    if (this.emg?.active) this.drawEmergency(blink);
    else if (inCall) this.drawCall(st, blink);
    else if (this.fail && s.kind === 'main') this.drawFail();
    else if (this.msgIn()) this.drawMsg(this.msgIn());
    else if (inc) this.drawSupIn(inc, blink);
    else if (supLis && s.kind === 'main') this.drawSupLis(supLis);
    else if (s.kind === 'main') this.drawMain();
    else if (s.kind === 'zd') this.drawZd();
    else if (s.kind === 'entry') this.drawEntry(s, blink);
    else if (s.kind === 'list') this.drawList(s);

    if (this.msg) {
      const x0 = SIDE + 6, w = RX - SIDE - 12;
      g.fillStyle = bg; g.fillRect(x0, 105, w, 34); g.fillStyle = fg;
      g.strokeRect(x0 + 0.5, 105.5, w - 1, 33);
      g.textAlign = 'center'; g.font = FONT; g.fillText(this.msg.text, (SIDE + RX) / 2, 115);
    }
  }

  line(x1, y1, x2, y2) { const g = this.g; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }

  signal(x, y, bars) { // mast + stair bars (photo top bar)
    const g = this.g;
    g.beginPath(); g.moveTo(x - 5, y); g.lineTo(x + 5, y); g.moveTo(x - 4, y); g.lineTo(x, y + 6); g.lineTo(x + 4, y);
    g.moveTo(x, y + 6); g.lineTo(x, y + 22); g.stroke();
    for (let i = 0; i < 5; i++) {
      const bx = x + 6 + i * 9, bh = 4 + i * 4;
      if (i < bars) g.fillRect(bx, y + 22 - bh, 8, bh);
      else g.strokeRect(bx + 0.5, y + 22.5 - bh, 7, bh - 1);
    }
  }

  // After the photo: speaker outline, a tall segmented scale at the right edge and a filled wedge
  // next to it that grows with the volume.
  volumeIcon(blink) {
    const g = this.g;
    g.beginPath(); g.moveTo(334, 156); g.lineTo(341, 156); g.lineTo(352, 145); g.lineTo(352, 183); g.lineTo(341, 172); g.lineTo(334, 172); g.closePath(); g.stroke();
    const cx0 = 385, cx1 = 394, top = 92, bot = 208, n = 5, seg = (bot - top) / n;
    const yLvl = bot - this.volume * seg;
    // wedge: wide at the top, narrow at the bottom
    g.beginPath(); g.moveTo(cx0, yLvl); g.lineTo(cx0 - 9 - (bot - yLvl) * 0.17, yLvl); g.lineTo(cx0 - 9, bot); g.lineTo(cx0, bot); g.closePath(); g.fill();
    g.fillRect(cx0, yLvl, cx1 - cx0, bot - yLvl);
    g.strokeRect(cx0 + 0.5, top + 0.5, cx1 - cx0 - 1, bot - top - 1);
    g.save(); g.strokeStyle = this.bg; g.lineWidth = 1.5;
    for (let i = 1; i < n; i++) { const y = bot - i * seg; if (y > yLvl) this.line(cx0 - 40, y, cx1 - 1, y); }
    g.restore();
    g.save(); g.lineWidth = 1;
    for (let i = 1; i < n; i++) { const y = bot - i * seg; if (y <= yLvl) this.line(cx0, y, cx1, y); }
    g.restore();
  }

  drawSide(show = [1, 1, 1, 1]) { // fixed icons for 11 (X), 12 (wedge), 13 (sun), 14 (✓) – after the photo
    const g = this.g;
    const cx = SIDE / 2;
    const [r11, r12, r13, r14] = SIDE_ROWS.map(([a, b]) => (a + b) / 2);
    g.save(); g.lineWidth = 5; g.lineCap = 'butt';
    if (show[0]) { g.beginPath(); g.moveTo(cx - 11, r11 - 11); g.lineTo(cx + 11, r11 + 11); g.moveTo(cx + 11, r11 - 11); g.lineTo(cx - 11, r11 + 11); g.stroke(); }
    if (show[1]) {
      g.beginPath(); g.moveTo(cx - 14, r12 + 14); g.lineTo(cx + 14, r12 + 14); g.lineTo(cx + 14, r12 - 14); g.closePath(); g.fill();
    }
    g.lineWidth = 2.5;
    if (show[2]) {
      g.beginPath(); g.arc(cx, r13, 7, 0, Math.PI * 2); g.fill();
      for (let a = 0; a < 8; a++) { const c = Math.cos(a * Math.PI / 4), si = Math.sin(a * Math.PI / 4); this.line(cx + c * 10, r13 + si * 10, cx + c * 15, r13 + si * 15); }
    }
    g.lineWidth = 5;
    if (show[3]) { g.beginPath(); g.moveTo(cx - 12, r14); g.lineTo(cx - 3, r14 + 9); g.lineTo(cx + 13, r14 - 11); g.stroke(); }
    g.restore();
  }

  // Bottom softkey row; each entry: string, icon function (cx, cy) or ''.
  softRow(items) {
    const g = this.g; const cw = W / 10;
    items.forEach((it, i) => {
      const x = i * cw;
      if (i > 0) this.line(Math.round(x) + 0.5, BAR, Math.round(x) + 0.5, H);
      if (!it) return;
      if (typeof it === 'function') { g.save(); it(x + cw / 2, (BAR + H) / 2); g.restore(); }
      else { g.font = FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(it, x + cw / 2, (BAR + H) / 2); g.textBaseline = 'top'; }
    });
  }

  drawMain() { // softkey symbols from the photo
    this.softRow([
      (x, y) => this.icon('ctrl', x, y, 0.62, '2'),
      (x, y) => this.icon('dk', x, y),
      (x, y) => this.icon('power', x, y, 0.62),
      (x, y) => { // 4: pilen vender modsat vej når man er tilmeldt (så bruges den til at afmelde)
        if (!this.registered) return this.icon('exit', x, y);
        const g = this.g; g.save(); g.translate(x, 0); g.scale(-1, 1); g.translate(-x, 0); this.icon('exit', x, y); g.restore();
      },
      (x, y) => this.icon('keypadQ', x, y),
      (x, y) => this.icon('doc', x, y),
      (x, y) => this.icon('keypadBox', x, y),
      (x, y) => this.icon('swap', x, y),
      (x, y) => this.icon('keypad', x, y),
      (x, y) => this.icon('docList', x, y),
    ]);
  }

  drawZd() {
    const hasTn = !!this.me.train;
    this.softRow(['TN', 'FK', '', '', hasTn && !this.registered ? 'Tilm' : '', '', this.registered ? 'Afm' : '', '', '', '']);
  }

  drawEntry(s, blink) {
    const g = this.g;
    g.font = FONT; g.fillText(s.label, SIDE + 8, TOP + 14);
    g.font = BIG; g.fillText(s.value, SIDE + 12, TOP + 40);
    const w = g.measureText(s.value).width;
    const full = s.value.length >= s.max;
    if (blink) g.fillRect(SIDE + 13 + w, TOP + 40, full ? 2 : 9, 19); // caret narrows at max length (p.182)
    this.softRow(['1', '2', '3', '4', '5', '6', '7', '8', '9', '0']);
  }

  drawList(s) {
    const g = this.g;
    g.font = FONT;
    if (!s.items.length) { g.fillText('Listen er tom', SIDE + 6, TOP + 8); this.softRow([]); return; }
    const rows = 8, top = Math.max(0, Math.min(s.sel - 3, s.items.length - rows));
    for (let i = top; i < Math.min(s.items.length, top + rows); i++) {
      const y = TOP + 4 + (i - top) * 21;
      const text = `${i + 1} ${s.items[i]}`;
      if (i === s.sel) { g.fillRect(SIDE + 2, y, RX - SIDE - 4, 20); g.fillStyle = this.bg; g.fillText(text, SIDE + 6, y + 3); g.fillStyle = this.fg; }
      else g.fillText(text, SIDE + 6, y + 3);
    }
    this.softRow(s.items.slice(0, 10).map((_, i) => String((i + 1) % 10)));
  }

  // After the user's video of the emergency screen: text on the left, big emergency symbol (p.207).
  drawEmergency(blink) {
    const g = this.g; const e = this.emg.active;
    const mine = e.initiator === this.me.id;
    const from = mine ? 'Eget nødopkald' : (e.info?.train ? `Tog ${e.info.train}` : (e.info?.number ?? ''));
    g.font = BIG; g.fillText('Nødopkald!', SIDE + 6, TOP + 6);
    g.font = FONT;
    g.fillText(`Gruppe 299 · zone ${padZone(e.zone)}`, SIDE + 6, TOP + 32);
    g.fillText(from, SIDE + 6, TOP + 52);
    if (this.emg.talker) { g.fillRect(SIDE + 5, TOP + 80, 66, 22); g.fillStyle = this.bg; g.fillText('Tal nu!', SIDE + 10, TOP + 84); g.fillStyle = this.fg; }
    else g.fillText('Kun lyt', SIDE + 6, TOP + 84);
    if (blink) this.icon('emg', RX - 50, 150, 1.3);
    this.softRow(['', '', '', '', '', '', '', '', '', this.emg.canEnd ? (x, y) => this.icon('hook', x, y, 0.6) : '']);
  }

  drawCall(st, blink) { // pp.203–206
    const g = this.g; const c = this.phone.call ?? {};
    const remoteNo = c.outgoing ? c.dialled : (c.remote?.number ?? '?');
    g.font = FONT;
    if (st === 'dialling') g.fillText('Ringer', SIDE + 6, TOP + 8);
    if (st === 'ringing') g.fillText('Opkald fra', SIDE + 6, TOP + 8);
    if (st === 'dialling') { g.font = FONT; g.fillText(remoteNo ?? '', SIDE + 6, TOP + 30); } else { g.font = BIG; g.fillText(remoteNo ?? '', SIDE + 6, TOP + 30); }
    g.font = FONT;
    const sub = [c.relay ? 'via mødested' : '', c.remoteHeld ? 'PÅ HOLD' : '', this.phone.heldCall ? '1 opkald på hold' : ''].filter(Boolean).join(' · ');
    if (sub) g.fillText(sub, SIDE + 6, TOP + 56);
    if (st === 'active') { g.fillRect(SIDE + 5, TOP + 84, 66, 22); g.fillStyle = this.bg; g.fillText('Tal nu!', SIDE + 10, TOP + 88); g.fillStyle = this.fg; }
    // big icon: caller function (DFL = )2(, p.203) or call state (p.204)
    const kind = st === 'dialling' ? 'dial' : st === 'ringing' ? 'ring' : 'est';
    const ix = 226, iy = 160;
    if (st !== 'ringing' || blink) {
      g.fillRect(ix - 34, iy - 34, 68, 68);
      g.fillStyle = this.bg; g.strokeStyle = this.bg;
      if (c.remote?.role === 'DFL' && st === 'active') this.icon('ctrl', ix, iy, 1.25, '2');
      else this.icon(kind, ix, iy, 1.25);
      g.fillStyle = this.fg; g.strokeStyle = this.fg;
    }
    if (st === 'ringing') this.softRow(['', '', '', '', '', 'Svar', '', '', 'Afvis', '']);
    else if (st === 'dialling') this.softRow([(x, y) => this.icon('ctrl', x, y, 0.62, '2'), (x, y) => this.icon('dk', x, y), (x, y) => this.icon('power', x, y, 0.62), '', '', '', '', '', (x, y) => this.icon('hook', x, y, 0.6), '']);
    else this.softRow(['', '', '', '', '', '', '', '', '', (x, y) => this.icon('hook', x, y, 0.6)]);
  }

  // Opkald uden svar: "Forbindelse fejlet" + nummer, kun X (11) kvitterer
  drawFail() {
    const g = this.g;
    g.font = FONT; g.fillText('Forbindelse fejlet', SIDE + 6, TOP + 8);
    g.fillText(this.fail.number, SIDE + 6, TOP + 30);
    g.fillRect(192, 126, 68, 68); g.fillStyle = this.bg; g.strokeStyle = this.bg; this.icon('fail', 226, 160, 1.25); g.fillStyle = this.fg; g.strokeStyle = this.fg;
    this.softRow(['', '', '', '', '', '', '', '', '', '']);
  }

  // Vector icons approximating the symbols in the photo and on manual pp.203–204
  icon(kind, x, y, s = 1, digit) {
    const g = this.g;
    g.save(); g.translate(x, y); g.scale(s, s); g.lineWidth = 4; g.lineCap = 'butt';
    const bracketL = () => { g.beginPath(); g.moveTo(-18, -18); g.quadraticCurveTo(-4, 0, -18, 18); g.stroke(); };
    const bracketR = () => { g.beginPath(); g.moveTo(18, -18); g.quadraticCurveTo(4, 0, 18, 18); g.stroke(); };
    const tiny = (rows, x0, y0, step, size = 6) => {
      g.font = `bold ${size}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle';
      rows.forEach((r, j) => [...r].forEach((ch, i) => ch !== ' ' && g.fillText(ch, x0 + i * step, y0 + j * step)));
    };
    if (kind === 'emg') { // front of a train with rays (manual p.203)
      g.lineWidth = 2.5; g.strokeRect(-12, -10, 24, 24); g.fillRect(-8, -6, 16, 8);
      g.beginPath(); g.arc(-6, 8, 2, 0, 7); g.arc(6, 8, 2, 0, 7); g.fill();
      g.lineWidth = 2.5; for (const [x1, y1, x2, y2] of [[0, -22, 0, -15], [-14, -19, -10, -14], [14, -19, 10, -14], [-22, -8, -16, -6], [22, -8, 16, -6], [-8, 14, -11, 20], [8, 14, 11, 20]]) this.line(x1, y1, x2, y2);
    } else if (kind === 'ctrl') {
      bracketL(); bracketR();
      g.font = 'bold 22px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(digit, 0, 1);
    } else if (kind === 'power') {
      bracketL(); bracketR();
      g.lineWidth = 3; g.beginPath(); g.moveTo(3, -16); g.lineTo(-5, 1); g.lineTo(5, -1); g.lineTo(-3, 16); g.stroke();
    } else if (kind === 'dk') {
      g.lineWidth = 1; g.setLineDash([2, 2]);
      g.beginPath(); g.moveTo(-14, -12); g.lineTo(14, 12); g.moveTo(14, -12); g.lineTo(-14, 12); g.moveTo(0, -14); g.lineTo(0, 14); g.stroke();
      g.setLineDash([]);
      tiny(['DK DK', '     ', 'DK DK'], -12, -10, 6, 7);
      tiny(['DK'], 0, 0, 6, 7);
    } else if (kind === 'exit') {
      g.lineWidth = 2.5; g.strokeRect(-14, -14, 28, 28);
      g.fillRect(-14, -3, 22, 6); g.beginPath(); g.moveTo(-14, 0); g.lineTo(-4, -10); g.lineTo(-4, 10); g.fill();
    } else if (kind === 'keypadQ') {
      tiny(['123', '456', '789', ' 0 '], -12, -12, 6, 6);
      g.font = 'bold 22px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', 9, 6);
    } else if (kind === 'doc' || kind === 'docList') {
      g.lineWidth = 2; g.beginPath(); g.moveTo(-12, -15); g.lineTo(8, -15); g.lineTo(13, -10); g.lineTo(13, 15); g.lineTo(-12, 15); g.closePath(); g.stroke();
      g.lineWidth = 2;
      const n = kind === 'doc' ? 5 : 4;
      for (let i = 0; i < n; i++) this.line(-8, -9 + i * 5, kind === 'doc' ? 9 : 4 + (i % 2) * 5, -9 + i * 5);
      if (kind === 'docList') { g.beginPath(); g.moveTo(5, 15); g.lineTo(13, 7); g.lineTo(13, 15); g.fill(); }
    } else if (kind === 'keypadBox') {
      g.lineWidth = 2; g.strokeRect(-14, -16, 28, 32);
      tiny(['123', '456', '789', ' 0 '], -6, -10, 6, 6);
    } else if (kind === 'swap') {
      g.lineWidth = 3; g.beginPath(); g.moveTo(-10, -16); g.lineTo(-16, -16); g.lineTo(-16, 16); g.lineTo(-10, 16);
      g.moveTo(10, -16); g.lineTo(16, -16); g.lineTo(16, 16); g.lineTo(10, 16); g.stroke();
      g.lineWidth = 2; this.line(-8, -5, 8, -5); this.line(-8, 5, 8, 5);
      g.beginPath(); g.moveTo(11, -5); g.lineTo(5, -10); g.lineTo(5, 0); g.fill();
      g.beginPath(); g.moveTo(-11, 5); g.lineTo(-5, 0); g.lineTo(-5, 10); g.fill();
    } else if (kind === 'keypad') {
      g.lineWidth = 1;
      for (let i = 0; i <= 3; i++) this.line(-13 + i * 9, -16, -13 + i * 9, 11);
      for (let j = 0; j <= 3; j++) this.line(-13, -16 + j * 9, 14, -16 + j * 9);
      tiny(['123', '456', '789'], -8.5, -11.5, 9, 7);
      tiny(['0'], 0, 15, 9, 7);
    } else if (kind === 'hook') {
      g.beginPath(); g.moveTo(-16, 4); g.quadraticCurveTo(0, -12, 16, 4); g.lineWidth = 6; g.stroke();
    } else {
      g.lineWidth = 6; bracketL();
      g.beginPath(); g.moveTo(15, -16); g.lineTo(15, 16); g.stroke();
      g.lineWidth = 3;
      if (kind === 'est') { g.beginPath(); g.moveTo(-8, 0); g.lineTo(14, 0); g.stroke(); }
      if (kind === 'dial') { g.beginPath(); g.moveTo(-8, 0); g.lineTo(6, 0); g.stroke(); g.beginPath(); g.moveTo(10, 0); g.lineTo(2, -6); g.lineTo(2, 6); g.fill(); }
      if (kind === 'ring') { g.beginPath(); g.moveTo(14, 0); g.lineTo(0, 0); g.stroke(); g.beginPath(); g.moveTo(-6, 0); g.lineTo(2, -6); g.lineTo(2, 6); g.fill(); }
    }
    g.restore();
  }
}
