import { getNotes, setNotes } from './timetable.js';
// DFL: skærm ved siden af mappen. Viser alle tog (LKF) i DFL's zone og sender beskeder til dem.
// Beskederne kommer på togets GSM-R-skærm (i kø hvis der er et opkald) og skal kvitteres med ✓.
// Intet gemmes: oversigten over sendte beskeder findes kun, til siden genindlæses.
const CSS = `
.dfp{position:fixed;right:16px;top:50%;transform:translateY(-50%) scale(var(--mks,1));transform-origin:right center;width:620px;display:flex;flex-direction:column;align-items:center;z-index:60;font:13px Arial,sans-serif}
.dfp.open{display:flex}
.dfp .mon{width:100%;box-sizing:border-box;background:linear-gradient(#2b2e33,#17191c);border-radius:14px;padding:14px 14px 10px;box-shadow:0 10px 28px #000a,inset 0 1px 0 #ffffff22}
.dfp .scr{background:#0a1322;color:#d6e4ff;border-radius:5px;border:2px solid #05080f;box-shadow:inset 0 0 24px #000c;padding:10px 12px;display:flex;flex-direction:column;gap:8px;height:400px;overflow:auto}
.dfp .chin{display:flex;justify-content:space-between;align-items:center;padding:7px 6px 0;color:#7c828b;font:700 11px Arial,sans-serif;letter-spacing:2px}
.dfp .led{width:8px;height:8px;border-radius:50%;background:#35d07f;box-shadow:0 0 6px #35d07f}
.dfp .neck{width:70px;height:34px;background:linear-gradient(90deg,#1a1c1f,#34373c,#1a1c1f)}
.dfp .base{width:190px;height:10px;border-radius:5px;background:linear-gradient(#3a3d42,#17191c);box-shadow:0 6px 12px #0008}
.dfp h3{margin:0;font-size:14px;display:flex;justify-content:space-between;align-items:center;gap:6px;color:#8fb4ff}
.dfp button,.dfp select,.dfp textarea{font:13px Arial,sans-serif;color:#d6e4ff;background:#16243b;border:1px solid #2f4a75;border-radius:4px}
.dfp button{padding:5px 9px;cursor:pointer}
.dfp button:hover{background:#1f3556}
.dfp select{padding:4px}
.dfp .cols{display:grid;grid-template-columns:1fr 1fr;gap:12px;flex:1;min-height:0}.dfp .c1,.dfp .c2{display:flex;flex-direction:column;gap:8px;overflow:auto;min-height:0}
.dfp .c1 .tr{flex:1;min-height:80px}.dfp .c2 .lg{flex:1}
.dfp .tr{overflow:auto;border:1px solid #1f3556;background:#07101e;border-radius:4px}
.dfp .tr label{display:flex;gap:8px;align-items:center;padding:5px 8px;border-bottom:1px solid #12203a;cursor:pointer}
.dfp .tr label:hover{background:#0f1c33}
.dfp .tr .d{width:8px;height:8px;border-radius:50%;background:#35d07f;flex:none}
.dfp .tr .d.off{background:#7a8599}
.dfp .tr .none{padding:10px;color:#7a8599}
.dfp .ch{display:flex;flex-wrap:wrap;gap:5px}
.dfp textarea{width:100%;box-sizing:border-box;height:62px;padding:6px;resize:none}
.dfp .go{background:#1d5fb8;border-color:#3d7fd8;color:#fff;font-weight:700}
.dfp .go:hover{background:#2670d4}
.dfp .e{color:#ff7d7d;min-height:16px}
.dfp .lg{border-top:1px solid #1f3556;padding-top:6px;display:grid;gap:6px}
.dfp .m{background:#0e1b31;border:1px solid #1f3556;border-radius:4px;padding:5px 8px}
.dfp .m small{color:#7a8599;display:block}
.dfp .ok{color:#4fe08e;font-weight:700}
.dfp .late{color:#ff7d7d;font-weight:700}.dfp .late button{margin-left:6px;padding:1px 6px;font-size:12px}
.dfp .net{background:#b00;color:#fff;padding:6px 8px;border-radius:4px;font-weight:700}
.dfp .hint{font-size:11px;color:#6b7690}
#dfp-tgl{position:fixed;left:112px;top:12px;z-index:70;font:13px "Segoe UI",Arial,sans-serif;padding:6px 12px;border:1px solid #999;background:#f2efe0;border-radius:4px;cursor:pointer}
body:not(.dfl3) .dfp{display:none;right:auto;left:8px;top:48px;transform:none;width:min(404px,calc(100vw - 16px))}
body:not(.dfl3) .dfp .cols{grid-template-columns:1fr;display:flex;flex-direction:column}
body:not(.dfl3) .dfp.open{display:flex}
body:not(.dfl3) .dfp .scr{height:min(620px,calc(100vh - 48px - 96px))}
body.dfl3 #dfp-tgl{display:none}
body.dfl3 .dfp{top:auto;bottom:calc(110px * var(--mks,1));transform:scale(var(--mks,1));transform-origin:right bottom}
body.dfl3 .info{max-width:min(640px,calc(100vw - 24px));width:max-content;column-count:2;column-gap:22px;overflow:visible}
body.dfl3 .info>*{break-inside:avoid}
body.dfl3 .info #rec{border-right:1px solid #444;padding-right:14px}
.dfp .mon{position:relative}
.dfp .nt{position:absolute;left:22px;top:calc(100% - 6px);width:210px;box-sizing:border-box;z-index:3;background:#ffe98a;color:#3b3200;padding:14px 12px 10px;transform:rotate(-2deg);transform-origin:top center;box-shadow:0 6px 10px #0007;font:15px/1.3 "Segoe Print","Bradley Hand","Comic Sans MS",cursive}
.dfp .nt .tape{position:absolute;top:-8px;left:50%;margin-left:-28px;width:56px;height:16px;background:#ffffffa0;box-shadow:0 1px 2px #0004;transform:rotate(2deg)}
.dfp .nt b{display:block;border-bottom:1px solid #3b32004d;margin-bottom:4px}
.dfp .nt-t{min-height:60px;max-height:120px;overflow:auto;outline:none;white-space:pre-wrap;word-break:break-word}
.dfp .nt-t:empty:before{content:attr(data-ph);opacity:.45}`;

const TEMPLATES = ['Hastighedsnedsættelse __ km/t ved __', 'Nedsættelse ved __ er ophævet', 'Spor ændret: kør på spor __', 'Ekstra stop ved __', 'Kør uden stop forbi __', 'Ring til DFL'];
const clean = (z) => String(z ?? '').replace(/^0+(?=\d)/, '');
const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hhmm = (t) => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };

export function mountDflPanel({ net, me, put }) {
  if (document.getElementById('dfp')) return;
  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
  const p = document.createElement('div'); p.id = 'dfp'; p.className = 'dfp';
  p.innerHTML = `<div class="mon"><div class="scr"><div class="net" hidden>Ingen forbindelse – beskeder når ikke frem</div><div class="cols"><div class="c1">
    <h3><span>Tog</span><span><select class="zs"></select> <button data-a="all">Vælg alle</button></span></h3>
    <div class="tr"></div>
    <div class="ch">${TEMPLATES.map((t, i) => `<button data-t="${i}">${esc(t.split(' __')[0])}</button>`).join('')}</div>
    </div><div class="c2">
    <textarea maxlength="160" placeholder="Besked til valgte tog…"></textarea>
    <div class="e"></div>
    <button class="go" data-a="send">Send besked</button>
    <div class="lg"></div>
    <div class="hint">Beskeder gemmes ikke. Skriv dem ned i Noter, hvis de skal bruges senere.</div></div></div></div><div class="chin"><span>DFL</span><i class="led"></i></div><div class="nt"><i class="tape"></i><b>Noter</b><div class="nt-t" contenteditable="plaintext-only" spellcheck="false" data-ph="Skriv her..."></div></div></div><div class="neck"></div><div class="base"></div>`;
  const tgl = document.createElement('button'); tgl.id = 'dfp-tgl'; tgl.textContent = '✉ Beskeder';
  tgl.onclick = () => p.classList.toggle('open');
  document.body.append(p, tgl);
  p.addEventListener('keydown', (e) => e.stopPropagation());

  const $ = (s) => p.querySelector(s), sel = new Set(), log = []; let zsel = 'mine', upT;
  const csv = () => '\ufeffTid;Fra;Zone;Til;Besked;Kvitteret\n' + log.flatMap((m) => m.to.map((r) => [new Date(m.t).toLocaleString('da-DK'), me.name, r.zone, r.label, m.text, r.ack ? new Date(r.ack).toLocaleString('da-DK') : ''].map((x) => `"${String(x ?? '').replace(/"/g, '""')}"`).join(';'))).join('\n');
  const upload = () => { if (log.length) put?.('beskeder.csv', csv()); };
  const label = (x) => (x.registered && x.train ? `Tog ${clean(x.train)}` : 'Ikke tilmeldt') + (x.num ? ` · LKF ${x.num}` : '') + (zsel === 'mine' ? '' : ` · zone ${String(x.zone).padStart(2, '0')}`);
  const lkf = () => net.list().filter((x) => x.role === 'LKF' && x.zone != null);
  const trains = () => lkf().filter((x) => zsel === 'all' || clean(x.zone) === clean(zsel === 'mine' ? me.zone : zsel)).sort((a, b) => label(a).localeCompare(label(b), 'da', { numeric: true }));

  const drawTrains = () => {
    const l = trains(); for (const id of [...sel]) if (!l.some((x) => x.id === id)) sel.delete(id);
    const zones = [...new Set(lkf().map((x) => clean(x.zone)))].sort((a, b) => a - b), cur = zsel;
    $('.zs').innerHTML = `<option value="mine">Min zone (${esc(me.zone)})</option><option value="all">Alle zoner</option>` + zones.filter((z) => z !== clean(me.zone)).map((z) => `<option value="${z}">Zone ${z.padStart(2, '0')}</option>`).join('');
    $('.zs').value = [...$('.zs').options].some((o) => o.value === cur) ? cur : 'mine'; zsel = $('.zs').value;
    $('.net').hidden = net.brokerCount().up > 0;
    $('.tr').innerHTML = l.length ? l.map((x) => `<label><input type="checkbox" data-id="${esc(x.id)}" ${sel.has(x.id) ? 'checked' : ''}><i class="d ${x.registered && x.train ? '' : 'off'}"></i>${esc(label(x))}</label>`).join('') : '<div class="none">Ingen tog her</div>';
  };
  const drawLog = () => {
    $('.lg').innerHTML = log.map((m) => `<div class="m"><b>${esc(m.text)}</b><small>${hhmm(m.t)}</small>${m.to.map((r) => `<div>${esc(r.label)}: ${r.ack ? `<span class="ok">Kvitteret ${hhmm(r.ack)}</span>` : Date.now() - r.sent > 60000 ? `<span class="late">Ikke kvitteret (over 60 s)<button data-re="${m.mid}|${esc(r.id)}">Send igen</button></span>` : 'Sendt – venter på kvittering'}</div>`).join('')}</div>`).join('');
    clearTimeout(upT); upT = setTimeout(upload, 2000);
  };
  net.addEventListener('peers', drawTrains);
  net.addEventListener('message', (e) => {
    const m = e.detail; if (m.type !== 'dfl-msg-ack') return;
    const entry = log.find((x) => x.mid === m.mid), r = entry?.to.find((x) => x.id === m.from);
    if (r) { r.ack = m.t ?? Date.now(); drawLog(); }
  });
  p.addEventListener('change', (e) => { if (e.target.classList?.contains('zs')) { zsel = e.target.value; sel.clear(); return drawTrains(); } const id = e.target.dataset?.id; if (id) { e.target.checked ? sel.add(id) : sel.delete(id); } });
  p.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.re) { const [mid, id] = b.dataset.re.split('|'), m = log.find((x) => x.mid === mid); if (m) { await net.send(id, 'dfl-msg', { mid, text: m.text }); const r = m.to.find((x) => x.id === id); if (r) r.sent = Date.now(); drawLog(); } return; }
    if (b.dataset.t != null) { const ta = $('textarea'); ta.value = TEMPLATES[b.dataset.t]; const i = ta.value.indexOf('__'); ta.focus(); if (i >= 0) ta.setSelectionRange(i, i + 2); return; }
    if (b.dataset.a === 'all') { const l = trains(); const every = l.length && l.every((x) => sel.has(x.id)); l.forEach((x) => (every ? sel.delete(x.id) : sel.add(x.id))); return drawTrains(); }
    if (b.dataset.a === 'send') {
      const text = $('textarea').value.trim(), to = trains().filter((x) => sel.has(x.id));
      if (!to.length) return void ($('.e').textContent = 'Vælg mindst ét tog');
      if (!text || /__/.test(text)) return void ($('.e').textContent = 'Udfyld beskeden');
      $('.e').textContent = '';
      const mid = crypto.randomUUID();
      if (net.brokerCount().up === 0) return void ($('.e').textContent = 'Ingen forbindelse – beskeden kan ikke sendes');
      log.unshift({ mid, text, t: Date.now(), to: to.map((x) => ({ id: x.id, label: label(x), zone: String(x.zone).padStart(2, '0'), sent: Date.now() })) });
      await Promise.all(to.map((x) => net.send(x.id, 'dfl-msg', { mid, text })));
      $('textarea').value = ''; drawLog();
    }
  });
  const nt = $('.nt-t'); nt.innerText = getNotes();
  nt.addEventListener('input', () => setNotes(nt.innerText));
  addEventListener('notes-sync', () => { if (document.activeElement !== nt) nt.innerText = getNotes(); });
  net.addEventListener('brokers', drawTrains);
  setInterval(() => { drawTrains(); if (log.length) drawLog(); }, 5000); drawTrains();
}
