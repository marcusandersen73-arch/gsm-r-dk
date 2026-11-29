// DFL "just a phone": a plain mobile-phone style screen. No source needed for this – it is a
// generic phone, not a railway device. Lists the LKF in the DFL's zone and can dial any number.
import { ringing, ringback, beep, keyClick } from './tones.js';
import { resolve, numberOf, dflNumber, padZone } from './numbers.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class DflPhone {
  constructor(root, { net, phone, me }) {
    this.net = net; this.phone = phone; this.me = me;
    this.dialled = '';
    root.innerHTML = `
      <div class="mobile">
        <div class="m-top"><span class="m-clock"></span><span class="m-net"></span></div>
        <div class="m-me"></div>
        <div class="m-body"></div>
      </div>`;
    this.el = (sel) => root.querySelector(sel);
    this.body = this.el('.m-body');
    net.addEventListener('peers', () => this.render());
    net.addEventListener('brokers', () => this.top());
    phone.addEventListener('state', (e) => this.onCall(e.detail));
    setInterval(() => { this.top(); if (this.phone.state === 'active') this.render(); }, 1000);
    this.render();
  }

  top() {
    this.el('.m-clock').textContent = new Date().toTimeString().slice(0, 5);
    const { up, total } = this.net.brokerCount();
    this.el('.m-net').textContent = up ? `Net ${'▮'.repeat(up)}${'▯'.repeat(total - up)}` : 'Intet net';
    this.el('.m-me').innerHTML = `<b>DFL ${esc(this.me.name)}</b> · zone ${esc(padZone(this.me.zone))} · nr. ${esc(dflNumber(this.me))}`;
  }

  onCall({ state, call, ended, reason, detail }) {
    this.stopTone?.(); this.stopTone = null;
    if (state === 'ringing') this.stopTone = ringing();
    if (state === 'dialling') this.stopTone = ringback();
    if (state === 'active' && call && !call.t0) { call.t0 = Date.now(); beep(1000, 80, 0.1); }
    if (state === 'idle' && ended) {
      this.note = { busy: 'Optaget', rejected: 'Afvist', noanswer: 'Intet svar', hangup: 'Samtalen er afsluttet', failed: 'Forbindelsen blev afbrudt', error: 'Fejl: ' + (detail ?? '') }[reason] ?? '';
      setTimeout(() => { this.note = ''; this.render(); }, 4000);
    }
    this.render();
  }

  render() {
    this.top();
    const st = this.phone.state, c = this.phone.call;
    if (st !== 'idle') return this.renderCall(st, c);
    const lkf = this.net.list().filter((p) => p.role === 'LKF');
    const mine = lkf.filter((p) => padZone(p.zone) === padZone(this.me.zone));
    const row = (p) => {
      const n = numberOf(p);
      return `<li><div><b>${p.registered ? 'Tog ' + esc(p.train) : 'LKF ' + esc(p.name)}</b><small>${esc(p.name)}${n ? ' · ' + esc(n) : ''} · zone ${esc(padZone(p.zone))}</small></div>
        <button class="call" data-peer="${esc(p.id)}">Ring</button></li>`;
    };
    const others = lkf.filter((p) => !mine.includes(p));
    this.body.innerHTML = `
      ${this.note ? `<div class="m-note">${esc(this.note)}</div>` : ''}
      <h3>LKF i min zone</h3>
      <ul class="m-list">${mine.map(row).join('') || '<li class="empty">Ingen lige nu</li>'}</ul>
      ${others.length ? `<h3>Andre zoner</h3><ul class="m-list">${others.map(row).join('')}</ul>` : ''}
      <h3>Tastatur</h3>
      <div class="m-display">${esc(this.dialled) || '&nbsp;'}</div>
      <div class="m-keys">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '✆'].map((k) => `<button data-key="${k}" class="${k === '✆' ? 'green' : ''}">${k}</button>`).join('')}</div>
      <p class="m-hint">Tog ringes op på 2 + tognummer + 01, fx 20037301.</p>`;
    this.body.querySelectorAll('button.call').forEach((b) => b.onclick = () => {
      const p = this.net.peers.get(b.dataset.peer);
      if (p) this.phone.dial(p, numberOf(p) ?? p.name);
    });
    this.body.querySelectorAll('.m-keys button').forEach((b) => b.onclick = () => this.pressKey(b.dataset.key));
  }

  pressKey(k) {
    keyClick();
    if (k === '⌫') this.dialled = this.dialled.slice(0, -1);
    else if (k === '✆') {
      if (!this.dialled) return;
      const p = resolve(this.dialled, this.me, this.net.list());
      if (!p) { this.note = `Ingen svarer på ${this.dialled}`; setTimeout(() => { this.note = ''; this.render(); }, 4000); }
      else this.phone.dial(p, this.dialled);
    } else if (this.dialled.length < 20) this.dialled += k;
    this.render();
  }

  renderCall(st, c) {
    const who = c?.remote ?? {};
    const no = c?.outgoing ? c.dialled : who.number;
    const title = who.role === 'LKF' ? (who.train ? `Tog ${who.train}` : 'Lokomotivfører') : (who.name ?? '');
    const secs = c?.t0 ? Math.floor((Date.now() - c.t0) / 1000) : 0;
    const time = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
    const line = { dialling: 'Ringer op…', ringing: 'Indgående opkald', active: c?.connected ? time : 'Forbinder…' }[st];
    this.body.innerHTML = `
      <div class="m-call ${st}">
        <div class="m-avatar">${who.role === 'LKF' ? '🚆' : '☎'}</div>
        <div class="m-who">${esc(title)}</div>
        <div class="m-no">${esc(no)}${who.name && who.role === 'LKF' ? ' · ' + esc(who.name) : ''}</div>
        <div class="m-state">${line}</div>
        <div class="m-actions">
          ${st === 'ringing' ? '<button class="red" data-a="reject">Afvis</button><button class="green" data-a="accept">Besvar</button>' : '<button class="red" data-a="hangup">Læg på</button>'}
        </div>
      </div>`;
    this.body.querySelectorAll('[data-a]').forEach((b) => b.onclick = () => this.phone[b.dataset.a]());
  }
}
