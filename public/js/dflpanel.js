// DFL: skærm ved siden af mappen. Viser alle tog (LKF) i DFL's zone og sender beskeder til dem.
// Beskederne kommer på togets GSM-R-skærm (i kø hvis der er et opkald) og skal kvitteres med ✓.
// Intet gemmes: oversigten over sendte beskeder findes kun, til siden genindlæses.
const CSS = `
.dfp{position:fixed;top:50%;transform:translateY(-50%);width:330px;max-height:94vh;display:none;flex-direction:column;gap:8px;z-index:60;background:#f2efe0;color:#111;border-radius:6px;box-shadow:0 8px 24px #0008;padding:12px 14px;font:13px Arial,sans-serif;overflow:auto}
.dfp.open{display:flex}
.dfp h3{margin:0;font-size:15px;display:flex;justify-content:space-between;align-items:center}
.dfp h3 button{font-size:12px}
.dfp button{font:13px Arial,sans-serif;padding:5px 9px;border:1px solid #999;background:#fff;border-radius:4px;cursor:pointer}
.dfp button:hover{background:#e8e4cf}
.dfp .tr{max-height:170px;overflow:auto;border:1px solid #bbb;background:#fff;border-radius:4px}
.dfp .tr label{display:flex;gap:8px;align-items:center;padding:4px 8px;border-bottom:1px solid #eee;cursor:pointer}
.dfp .tr .none{padding:8px;color:#666}
.dfp .ch{display:flex;flex-wrap:wrap;gap:5px}
.dfp textarea{width:100%;box-sizing:border-box;height:62px;padding:6px;font:13px Arial,sans-serif;resize:vertical}
.dfp .go{background:#1d5fb8;color:#fff;border-color:#1d5fb8;font-weight:700}
.dfp .go:hover{background:#174b92}
.dfp .e{color:#b00;min-height:16px}
.dfp .lg{border-top:1px solid #bbb;padding-top:6px;display:grid;gap:6px;max-height:200px;overflow:auto}
.dfp .m{background:#fff;border:1px solid #ddd;border-radius:4px;padding:5px 8px}
.dfp .m small{color:#555;display:block}
.dfp .ok{color:#17803d;font-weight:700}
.dfp .hint{font-size:11px;color:#666}
#dfp-tgl{position:fixed;left:112px;top:12px;z-index:70;font:13px "Segoe UI",Arial,sans-serif;padding:6px 12px;border:1px solid #999;background:#f2efe0;border-radius:4px;cursor:pointer}
@media (max-width:1299px){.dfp{left:8px}}
@media (min-width:1300px){.dfp{display:flex;left:calc(16px + 452px * var(--bks,1) + 16px)}#dfp-tgl{display:none}}`;

const TEMPLATES = ['Hastighedsnedsættelse __ km/t ved __', 'Nedsættelse ved __ er ophævet', 'Spor ændret: kør på spor __', 'Ekstra stop ved __', 'Kør uden stop forbi __', 'Ring til DFL'];
const clean = (z) => String(z ?? '').replace(/^0+(?=\d)/, '');
const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hhmm = (t) => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };

export function mountDflPanel({ net, me }) {
  if (document.getElementById('dfp')) return;
  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
  const p = document.createElement('div'); p.id = 'dfp'; p.className = 'dfp';
  p.innerHTML = `<h3><span>Tog i zone <span class="z"></span></span><button data-a="all">Vælg alle</button></h3>
    <div class="tr"></div>
    <div class="ch">${TEMPLATES.map((t, i) => `<button data-t="${i}">${esc(t.split(' __')[0])}</button>`).join('')}</div>
    <textarea maxlength="160" placeholder="Besked til valgte tog…"></textarea>
    <div class="e"></div>
    <button class="go" data-a="send">Send besked</button>
    <div class="lg"></div>
    <div class="hint">Beskeder gemmes ikke. Skriv dem ned i Noter, hvis de skal bruges senere.</div>`;
  const tgl = document.createElement('button'); tgl.id = 'dfp-tgl'; tgl.textContent = '✉ Beskeder';
  tgl.onclick = () => p.classList.toggle('open');
  document.body.append(p, tgl);
  p.addEventListener('keydown', (e) => e.stopPropagation());

  const $ = (s) => p.querySelector(s), sel = new Set(), log = [];
  const label = (x) => (x.registered && x.train ? `Tog ${clean(x.train)}` : 'Ikke tilmeldt') + (x.num ? ` · LKF ${x.num}` : '');
  const trains = () => net.list().filter((x) => x.role === 'LKF' && clean(x.zone) === clean(me.zone)).sort((a, b) => label(a).localeCompare(label(b), 'da', { numeric: true }));

  const drawTrains = () => {
    const l = trains(); for (const id of [...sel]) if (!l.some((x) => x.id === id)) sel.delete(id);
    $('.z').textContent = String(me.zone ?? '');
    $('.tr').innerHTML = l.length ? l.map((x) => `<label><input type="checkbox" data-id="${esc(x.id)}" ${sel.has(x.id) ? 'checked' : ''}>${esc(label(x))}</label>`).join('') : '<div class="none">Ingen tog i zonen</div>';
  };
  const drawLog = () => {
    $('.lg').innerHTML = log.map((m) => `<div class="m"><b>${esc(m.text)}</b><small>${hhmm(m.t)}</small>${m.to.map((r) => `<div>${esc(r.label)}: ${r.ack ? `<span class="ok">Kvitteret ${hhmm(r.ack)}</span>` : 'Sendt – ikke kvitteret'}</div>`).join('')}</div>`).join('');
  };
  net.addEventListener('peers', drawTrains);
  net.addEventListener('message', (e) => {
    const m = e.detail; if (m.type !== 'dfl-msg-ack') return;
    const entry = log.find((x) => x.mid === m.mid), r = entry?.to.find((x) => x.id === m.from);
    if (r) { r.ack = m.t ?? Date.now(); drawLog(); }
  });
  p.addEventListener('change', (e) => { const id = e.target.dataset?.id; if (id) { e.target.checked ? sel.add(id) : sel.delete(id); } });
  p.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.t != null) { const ta = $('textarea'); ta.value = TEMPLATES[b.dataset.t]; const i = ta.value.indexOf('__'); ta.focus(); if (i >= 0) ta.setSelectionRange(i, i + 2); return; }
    if (b.dataset.a === 'all') { const l = trains(); const every = l.length && l.every((x) => sel.has(x.id)); l.forEach((x) => (every ? sel.delete(x.id) : sel.add(x.id))); return drawTrains(); }
    if (b.dataset.a === 'send') {
      const text = $('textarea').value.trim(), to = trains().filter((x) => sel.has(x.id));
      if (!to.length) return void ($('.e').textContent = 'Vælg mindst ét tog');
      if (!text || /__/.test(text)) return void ($('.e').textContent = 'Udfyld beskeden');
      $('.e').textContent = '';
      const mid = crypto.randomUUID();
      log.unshift({ mid, text, t: Date.now(), to: to.map((x) => ({ id: x.id, label: label(x) })) });
      await Promise.all(to.map((x) => net.send(x.id, 'dfl-msg', { mid, text })));
      $('textarea').value = ''; drawLog();
    }
  });
  setInterval(drawTrains, 5000); drawTrains();
}
