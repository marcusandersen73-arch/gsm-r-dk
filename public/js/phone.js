// DFL phone: a modern smartphone with a phone app (user's choice, 2026-11-29). Generic look –
// not a copy of any brand. The phone always has the same size (390 x 800 units); it is only
// scaled down when the window is smaller than that.
//   Tabs: Kontakter (LKF in my zone + other zones), Seneste (call log), Tastatur (keypad).
//   Full-screen views: incoming call, call in progress (mute / keypad / end), emergency call.
import { ringing, ringback, beep, keyClick } from './tones.js';
import { resolve, numberOf, dflNumber, padZone } from './numbers.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const PHONE_W = 390, PHONE_H = 800;
const LETTERS = { 2: 'ABC', 3: 'DEF', 4: 'GHI', 5: 'JKL', 6: 'MNO', 7: 'PQRS', 8: 'TUV', 9: 'WXYZ', 0: '+' };
const RECENTS_KEY = 'gsmr-recents';

const ICON = {
  phone: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z"/></svg>',
  hang: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 9c-1.6 0-3.1.3-4.6.7v3.1c0 .4-.2.7-.6.9-1 .5-1.9 1.1-2.7 1.8-.2.2-.4.3-.7.3s-.5-.1-.7-.3L.3 13.1A1 1 0 0 1 0 12.4c0-.3.1-.5.3-.7C3.3 8.8 7.4 7 12 7s8.7 1.8 11.7 4.7c.2.2.3.4.3.7s-.1.5-.3.7l-2.4 2.4c-.2.2-.4.3-.7.3s-.5-.1-.7-.3c-.8-.7-1.7-1.3-2.7-1.8-.4-.2-.6-.5-.6-.9V9.7C15.1 9.3 13.6 9 12 9z"/></svg>',
  mute: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V21h2v-3.1A7 7 0 0 0 19 11z"/></svg>',
  keypad: '<svg viewBox="0 0 24 24"><g fill="currentColor"><circle cx="6" cy="5" r="2"/><circle cx="12" cy="5" r="2"/><circle cx="18" cy="5" r="2"/><circle cx="6" cy="11" r="2"/><circle cx="12" cy="11" r="2"/><circle cx="18" cy="11" r="2"/><circle cx="6" cy="17" r="2"/><circle cx="12" cy="17" r="2"/><circle cx="18" cy="17" r="2"/><circle cx="12" cy="22" r="1.6"/></g></svg>',
  contacts: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zm0 2c-3.3 0-9 1.7-9 5v2h18v-2c0-3.3-5.7-5-9-5z"/></svg>',
  recents: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 10.4 3.6 2.1-.8 1.3L11 13V7h2z"/></svg>',
  listen: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 3a9 9 0 0 0-9 9v7a2 2 0 0 0 2 2h3v-8H5v-1a7 7 0 0 1 14 0v1h-3v8h3a2 2 0 0 0 2-2v-7a9 9 0 0 0-9-9z"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M22 5H8l-7 7 7 7h14zM18.6 14.6l-1.4 1.4-2.6-2.6-2.6 2.6-1.4-1.4 2.6-2.6-2.6-2.6L12 8l2.6 2.6L17.2 8l1.4 1.4-2.6 2.6z"/></svg>',
  out: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M9 5v2h6.6L4 18.6 5.4 20 17 8.4V15h2V5z"/></svg>',
  in: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M20 5.4 18.6 4 7 15.6V9H5v10h10v-2H8.4z"/></svg>',
};

export class DflPhone {
  constructor(root, { net, phone, me, emergency, sup }) {
    this.root = root; this.sup = sup;
    this.net = net; this.phone = phone; this.me = me; this.emg = emergency;
    this.tab = 'contacts';
    this.dialled = '';
    this.showKeys = false; // keypad inside a call
    try { this.recents = JSON.parse(localStorage.getItem(RECENTS_KEY)) ?? []; } catch { this.recents = []; }
    root.innerHTML = `
      <div class="sp-fit">
        <div class="sp" style="width:${PHONE_W}px;height:${PHONE_H}px">
          <div class="sp-screen">
            <div class="sp-status"><span class="sp-time"></span><span class="sp-cam"></span><span class="sp-sig"></span></div>
            <div class="sp-app"></div>
            <div class="sp-home"></div>
          </div>
        </div>
      </div>`;
    this.fitBox = root.querySelector('.sp-fit');
    this.dev = root.querySelector('.sp');
    this.app = root.querySelector('.sp-app');
    this.$ = (s) => root.querySelector(s);
    const fit = () => {
      const r = this.fitBox.getBoundingClientRect();
      const sc = Math.min(1, (r.width - 16) / PHONE_W, (r.height - 16) / PHONE_H);
      this.dev.style.transform = `translate(-50%, -50%) scale(${sc})`;
    };
    new ResizeObserver(fit).observe(this.fitBox);
    fit();

    net.addEventListener('peers', () => { if (this.view() === 'tabs') this.render(); });
    sup?.addEventListener('change', () => { if (this.view() === 'tabs' && this.tab === 'listen') this.render(); });
    net.addEventListener('brokers', () => this.status());
    phone.addEventListener('state', (e) => this.onCall(e.detail));
    emergency?.addEventListener('state', () => this.render());
    setInterval(() => { this.status(); const t = this.$('.sp-timer'); if (t) t.textContent = this.callTime(); }, 1000);
    this.render();
  }

  view() { return this.emg?.active ? 'emergency' : this.phone.state !== 'idle' ? 'call' : 'tabs'; }

  status() {
    this.$('.sp-time').textContent = new Date().toTimeString().slice(0, 5);
    const { up, total } = this.net.brokerCount();
    const bars = up ? Math.max(1, Math.round((up / total) * 4)) : 0;
    this.$('.sp-sig').innerHTML = `<span class="sp-bars">${[1, 2, 3, 4].map((i) => `<i class="${i <= bars ? 'on' : ''}" style="height:${3 + i * 2.5}px"></i>`).join('')}</span><span class="sp-batt"><i></i></span>`;
  }

  callTime() {
    const c = this.phone.call;
    if (!c?.t0) return 'Forbinder…';
    const s = Math.floor((Date.now() - c.t0) / 1000);
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  addRecent(call, reason) {
    const who = call.remote ?? {};
    this.recents.unshift({
      name: who.role === 'LKF' ? (who.train ? `Tog ${who.train}` : who.name ?? 'LKF') : who.name ?? '',
      sub: who.role === 'LKF' ? who.name : '',
      number: call.outgoing ? call.dialled : who.number,
      dir: call.outgoing ? 'out' : 'in',
      missed: !call.outgoing && !call.t0 && reason !== 'rejected-by-me',
      t: Date.now(),
    });
    this.recents = this.recents.slice(0, 30);
    try { localStorage.setItem(RECENTS_KEY, JSON.stringify(this.recents)); } catch {}
  }

  onCall({ state, call, ended, reason, detail }) {
    this.stopTone?.(); this.stopTone = null;
    const vis = this.root.getClientRects().length > 0; // supervisor: kun den viste ringer
    if (state === 'ringing' && vis) this.stopTone = ringing();
    if (state === 'dialling' && vis) this.stopTone = ringback();
    if (state === 'active' && call && call.connected && !call.t0) { call.t0 = Date.now(); beep(1000, 80, 0.1); }
    if (ended) {
      this.addRecent(ended, reason);
      this.showKeys = false;
      this.toast({ busy: 'Optaget', rejected: 'Afvist', noanswer: 'Intet svar', hangup: 'Opkaldet er afsluttet', failed: 'Forbindelsen blev afbrudt', error: 'Fejl: ' + (detail ?? '') }[reason]);
    }
    // Redraw when the kind of screen changes; otherwise only update timer/buttons.
    if (state !== this.shown || this.phone.call !== this.shownCall) this.render();
    else this.updateCall();
  }

  toast(text) {
    if (!text) return;
    const t = document.createElement('div');
    t.className = 'sp-toast'; t.textContent = text;
    this.$('.sp-screen').appendChild(t);
    setTimeout(() => t.remove(), 3000);
  }

  render() {
    this.status();
    this.shown = this.phone.state; this.shownCall = this.phone.call;
    const v = this.view();
    if (v === 'emergency') return this.renderEmergency();
    if (v === 'call') return this.renderCall();
    this.app.innerHTML = `
      <div class="sp-page">${this.tab === 'contacts' ? this.contactsHtml() : this.tab === 'recents' ? this.recentsHtml() : this.tab === 'listen' ? this.listenHtml() : this.keypadHtml()}</div>
      <nav class="sp-tabs ${this.sup ? 'four' : ''}">
        ${[['contacts', 'Kontakter'], ['recents', 'Seneste'], ['keypad', 'Tastatur'], ...(this.sup ? [['listen', 'Lyt med']] : [])].map(([k, l]) => `<button data-tab="${k}" class="${this.tab === k ? 'on' : ''}">${ICON[k]}<span>${l}</span></button>`).join('')}
      </nav>`;
    this.app.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { this.tab = b.dataset.tab; this.render(); });
    this.app.querySelectorAll('[data-peer]').forEach((b) => b.onclick = () => {
      const p = this.net.peers.get(b.dataset.peer);
      if (p) this.phone.dial(p, numberOf(p) ?? p.name);
    });
    this.app.querySelectorAll('[data-listen]').forEach((b) => b.onclick = () => { b.dataset.listen === 'stop' ? this.sup.stop() : this.sup.listen(b.dataset.listen); });
    this.app.querySelectorAll('[data-unlock]').forEach((b) => b.onclick = async () => {
      const ok = await this.sup.unlock(this.$('.sp-supcode').value);
      if (ok) this.render(); else this.toast('Forkert kode');
    });
    this.app.querySelectorAll('[data-dial]').forEach((b) => b.onclick = () => this.dialNumber(b.dataset.dial));
    this.app.querySelectorAll('[data-key]').forEach((b) => b.onpointerdown = (e) => { e.preventDefault(); this.pressKey(b.dataset.key); });
  }

  avatar(text, cls = '') { return `<span class="sp-av ${cls}">${esc(text)}</span>`; }

  contactsHtml() {
    const lkf = this.net.list().filter((p) => p.role === 'LKF');
    const sup = this.me.role === 'SUP'; // supervisor er ikke i nogen zone: alle lokomotivførere vises samlet
    const mine = sup ? [] : lkf.filter((p) => padZone(p.zone) === padZone(this.me.zone));
    const others = lkf.filter((p) => !mine.includes(p));
    const row = (p) => {
      const n = numberOf(p);
      const title = p.registered && p.train ? `Tog ${p.train}` : p.name;
      return `<li>${this.avatar(p.registered && p.train ? '🚆' : (p.name?.[0] ?? '?').toUpperCase())}
        <div class="sp-who"><b>${esc(title)}</b><small>${esc(p.registered && p.train ? p.name : 'Lokomotivfører')}${p.num ? ' · nr ' + esc(p.num) : ''}${n && n !== p.num ? ' · ' + esc(n) : ''}</small></div>
        <button class="sp-callbtn" data-peer="${esc(p.id)}" title="Ring">${ICON.phone}</button></li>`;
    };
    return `
      <header class="sp-head"><h1>Kontakter</h1><div class="sp-me">${esc(this.me.name)} · ${sup ? 'Supervisor · alle zoner' : 'DFL zone ' + esc(padZone(this.me.zone)) + ' · ' + esc(dflNumber(this.me))}</div></header>
      <div class="sp-scroll">
        ${sup ? '' : `<h2>Min zone (${esc(padZone(this.me.zone))})</h2>
        <ul class="sp-list">${mine.map(row).join('') || '<li class="sp-empty">Ingen lokomotivførere i zonen lige nu</li>'}</ul>`}
        ${others.length ? `<h2>${sup ? 'Lokomotivførere (alle zoner)' : 'Andre zoner'}</h2><ul class="sp-list">${others.map(row).join('')}</ul>` : ''}
      </div>`;
  }

  // Supervisor: opkald i alle zoner, man kan lytte med (kun lyd – man kan ikke tale).
  listenHtml() {
    if (!this.me.sup) return `
      <header class="sp-head"><h1>Lyt med</h1><div class="sp-me">Låst</div></header>
      <div class="sp-scroll"><div class="sp-listening" style="display:block">Skriv supervisor-koden for at lytte med (kan også skrives i radioen: tast 0).<br><br>
        <input class="sp-supcode" inputmode="numeric" type="password" placeholder="Kode" style="width:60%;padding:8px;border-radius:8px;border:0"> <button class="sp-callbtn small" data-unlock="1" title="Lås op">✓</button></div></div>`;
    const calls = this.sup.callList();
    const cur = this.sup.listening;
    const mins = (t) => { const s = Math.max(0, Math.round((Date.now() - t) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
    return `
      <header class="sp-head"><h1>Lyt med</h1><div class="sp-me">Kun lyd – du kan ikke tale</div></header>
      <div class="sp-scroll">
        ${cur ? `<div class="sp-listening">🎧 ${cur.state === 'listening' ? 'Lytter med' : cur.state === 'failed' ? 'Kunne ikke forbinde' : 'Forbinder…'}: ${esc(cur.info.a)} → ${esc(cur.info.b)} <button class="sp-callbtn small stop" data-listen="stop">■</button></div>` : ''}
        <h2>Opkald lige nu (alle zoner)</h2>
        <ul class="sp-list">${calls.map((c) => `<li>${this.avatar(padZone(c.zone))}
          <div class="sp-who"><b>${esc(c.a)} → ${esc(c.b)}</b><small>${c.kind === 'nød' ? 'Nødopkald' : 'Opkald'} · zone ${esc(padZone(c.zone))} · ${mins(c.t0)}</small></div>
          <button class="sp-callbtn small" data-listen="${esc(c.id)}" title="Lyt med">🎧</button></li>`).join('') || '<li class="sp-empty">Ingen opkald i gang lige nu</li>'}</ul>
      </div>`;
  }

  recentsHtml() {
    const fmt = (t) => { const d = new Date(t); return d.toDateString() === new Date().toDateString() ? d.toTimeString().slice(0, 5) : d.toLocaleDateString('da-DK', { day: 'numeric', month: 'short' }); };
    return `
      <header class="sp-head"><h1>Seneste</h1></header>
      <div class="sp-scroll">
        <ul class="sp-list">${this.recents.map((r) => `<li class="${r.missed ? 'missed' : ''}">
          <span class="sp-dir">${r.dir === 'out' ? ICON.out : ICON.in}</span>
          <div class="sp-who"><b>${esc(r.name || r.number)}</b><small>${r.missed ? 'Ubesvaret' : r.dir === 'out' ? 'Udgående' : 'Indgående'}${r.number ? ' · ' + esc(r.number) : ''}</small></div>
          <span class="sp-when">${fmt(r.t)}</span>
          ${r.number ? `<button class="sp-callbtn small" data-dial="${esc(r.number)}" title="Ring">${ICON.phone}</button>` : ''}</li>`).join('') || '<li class="sp-empty">Ingen opkald endnu</li>'}</ul>
      </div>`;
  }

  keypadHtml() {
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
    return `
      <div class="sp-dialer">
        <div class="sp-number">${esc(this.dialled)}</div>
        <div class="sp-hint">${this.dialled ? '' : 'Tog: 2 + tognummer + 01, fx 20037301'}</div>
        <div class="sp-pad">${keys.map((k) => `<button class="sp-key" data-key="${k}"><b>${k}</b><small>${LETTERS[k] ?? '&nbsp;'}</small></button>`).join('')}</div>
        <div class="sp-padrow">
          <span></span>
          <button class="sp-bigcall" data-key="call" title="Ring">${ICON.phone}</button>
          <button class="sp-del ${this.dialled ? '' : 'hide'}" data-key="del" title="Slet">${ICON.back}</button>
        </div>
      </div>`;
  }

  dialNumber(n) {
    const p = resolve(n, this.me, this.net.list());
    if (!p) return this.toast(`Ingen svarer på ${n}`);
    this.phone.dial(p, n);
  }

  pressKey(k) {
    keyClick();
    if (k === 'del') this.dialled = this.dialled.slice(0, -1);
    else if (k === 'call') { if (this.dialled) this.dialNumber(this.dialled); return; }
    else if (this.dialled.length < 20) this.dialled += k;
    const n = this.$('.sp-number'); if (n) n.textContent = this.dialled;
    this.$('.sp-hint') && (this.$('.sp-hint').textContent = this.dialled ? '' : 'Tog: 2 + tognummer + 01, fx 20037301');
    this.$('.sp-del')?.classList.toggle('hide', !this.dialled);
  }

  renderCall() {
    const st = this.phone.state, c = this.phone.call ?? {};
    const who = c.remote ?? {};
    const title = who.role === 'LKF' ? (who.train ? `Tog ${who.train}` : who.name ?? 'Lokomotivfører') : (who.name ?? c.dialled ?? '');
    const sub = [who.role === 'LKF' && who.train ? who.name : '', c.outgoing ? c.dialled : who.number].filter(Boolean).join(' · ');
    const initial = who.role === 'LKF' ? '🚆' : (title?.[0] ?? '?').toUpperCase();
    if (st === 'ringing') {
      this.app.innerHTML = `
        <div class="sp-call incoming">
          <div class="sp-call-top"><div class="sp-label">Indgående opkald · GSM-R</div><div class="sp-name">${esc(title)}</div><div class="sp-sub">${esc(sub)}</div></div>
          <div class="sp-big-av">${esc(initial)}</div>
          <div class="sp-answer">
            <div><button class="sp-round red" data-a="reject">${ICON.hang}</button><span>Afvis</span></div>
            <div><button class="sp-round green pulse" data-a="accept">${ICON.phone}</button><span>Besvar</span></div>
          </div>
        </div>`;
    } else {
      this.app.innerHTML = `
        <div class="sp-call">
          <div class="sp-call-top"><div class="sp-name">${esc(title)}</div><div class="sp-sub">${esc(sub)}</div>
            <div class="sp-timer">${st === 'dialling' ? 'Ringer op…' : this.callTime()}</div></div>
          <div class="sp-big-av">${esc(initial)}</div>
          <div class="sp-incall-pad"></div>
          <div class="sp-controls">
            <div><button class="sp-ctl" data-a="mute">${ICON.mute}</button><span>Lyd fra</span></div>
            <div><button class="sp-ctl" data-a="keys">${ICON.keypad}</button><span>Tastatur</span></div>
          </div>
          <div class="sp-endrow"><button class="sp-round red" data-a="hangup">${ICON.hang}</button></div>
        </div>`;
    }
    this.app.querySelectorAll('[data-a]').forEach((b) => b.onclick = () => {
      const a = b.dataset.a;
      if (a === 'mute') this.phone.setMuted(!this.phone.call?.muted);
      else if (a === 'keys') { this.showKeys = !this.showKeys; this.updateCall(); }
      else this.phone[a]();
    });
    this.updateCall();
  }

  updateCall() {
    const c = this.phone.call;
    const t = this.$('.sp-timer');
    if (t && this.phone.state === 'active') t.textContent = c?.relay ? `${this.callTime()} · via mødested` : this.callTime();
    this.$('[data-a=mute]')?.classList.toggle('on', !!c?.muted);
    this.$('[data-a=keys]')?.classList.toggle('on', this.showKeys);
    const pad = this.$('.sp-incall-pad');
    if (pad) pad.innerHTML = this.showKeys ? `<div class="sp-pad small">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'].map((k) => `<button class="sp-key"><b>${k}</b></button>`).join('')}</div>` : '';
    this.$('.sp-big-av')?.classList.toggle('hide', this.showKeys);
    if (this.phone.call && this.phone.call.connected && !this.phone.call.t0 && this.phone.state === 'active') this.phone.call.t0 = Date.now();
  }

  // Emergency group call in my zone: DFL can always talk and can end it.
  renderEmergency() {
    const e = this.emg.active;
    const from = e.info?.train ? `Tog ${e.info.train}` : (e.info?.name ?? 'LKF');
    const held = this.phone.call?.held ? `<div class="sp-sub">Samtalen med ${esc(this.phone.call.remote?.name ?? '')} er sat på hold</div>` : '';
    this.app.innerHTML = `
      <div class="sp-call emergency">
        <div class="sp-call-top"><div class="sp-label">NØDOPKALD · gruppe 299</div><div class="sp-name">${esc(from)}</div>
          <div class="sp-sub">${e.info?.name && e.info?.train ? esc(e.info.name) + ' · ' : ''}zone ${esc(padZone(e.zone))}</div>${held}</div>
        <div class="sp-big-av sos">SOS</div>
        <div class="sp-sub center">Du kan tale – alle i zonen lytter</div>
        <div class="sp-endrow"><div><button class="sp-round red" data-a="end">${ICON.hang}</button><span>Afslut nødopkald</span></div></div>
      </div>`;
    this.app.querySelector('[data-a=end]').onclick = () => this.emg.end();
  }
}
