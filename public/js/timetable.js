// Køreplan ("papir") der vises, når et tognummer er tilmeldt. Planerne herunder er opfundne til test.
// Tilføj flere tog ved at lægge dem ind i PLANS med tognummeret som nøgle.
export const PLANS = {
  '42': {
    type: 'MF', vmax: 180, op: 'Regionaltog', rute: 'København H – Odense',
    laengde: 105, vaegt: 230, bremse: 135, materiel: 'MF 5012 + MF 5058', dato: null,
    // [station, sporn, ankomst, afgang, km/t, km]
    stops: [
      ['København H', '5', '', '08:12', 80, 0.0],
      ['Valby', '2', '08:17', '08:17', 120, 4.1],
      ['Høje Taastrup', '4', '08:26', '08:27', 160, 17.6],
      ['Roskilde', '3', '08:38', '08:40', 180, 30.5],
      ['Ringsted', '2', '08:54', '08:55', 180, 56.2],
      ['Sorø', '1', '09:04', '09:05', 180, 76.4],
      ['Slagelse', '3', '09:13', '09:15', 180, 90.8],
      ['Korsør', '2', '09:24', '09:26', 140, 107.3],
      ['Nyborg', '1', '09:42', '09:44', 180, 135.9],
      ['Odense', '4', '10:01', '', 80, 163.9],
    ],
    noter: ['Hastighedsnedsættelse 80 km/t ved Valby (sporarbejde)', 'Kør på sigt over Storebælt', 'Togfører og lokomotivfører skifter ikke undervejs'],
  },
};
export const planFor = (train) => PLANS[String(train ?? '').trim().replace(/^0+(?=\d)/, '')] ?? null;

let el;
const CSS = `
.tt-back{position:fixed;inset:0;background:#0006;z-index:9000;display:flex;align-items:center;justify-content:center}
.tt-paper{background:#fffdf3;color:#222;width:min(560px,94vw);max-height:92vh;overflow:auto;padding:22px 26px;box-shadow:0 10px 30px #0008;transform:rotate(-.6deg);font:14px/1.35 "Segoe UI",Arial,sans-serif;border-radius:2px}
.tt-paper h2{margin:0 0 2px;font:700 22px "Segoe UI",Arial,sans-serif;display:flex;justify-content:space-between;align-items:baseline}
.tt-paper h2 small{font-weight:400;font-size:13px;color:#666}
.tt-paper .tt-meta{display:grid;grid-template-columns:repeat(3,1fr);gap:6px 14px;margin:10px 0 12px;padding:8px 0;border-top:2px solid #222;border-bottom:1px solid #999}
.tt-paper .tt-meta div span{display:block;font-size:11px;text-transform:uppercase;color:#666}
.tt-paper .tt-meta div b{font-size:16px}
.tt-paper table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
.tt-paper th{font-size:11px;text-transform:uppercase;color:#666;text-align:right;border-bottom:1px solid #222;padding:3px 4px}
.tt-paper td{padding:4px;text-align:right;border-bottom:1px dotted #bbb}
.tt-paper th:first-child,.tt-paper td:first-child{text-align:left}
.tt-paper td:first-child{font-weight:600}
.tt-paper ul{margin:10px 0 0;padding-left:18px}
.tt-paper .tt-x{margin-top:12px;text-align:center;color:#888;font-size:12px}`;

export function closeTimetable() { el?.remove(); el = null; }

export function showTimetable(train) {
  const p = planFor(train); if (!p) return false;
  closeTimetable();
  if (!document.getElementById('tt-css')) { const s = document.createElement('style'); s.id = 'tt-css'; s.textContent = CSS; document.head.append(s); }
  const d = p.dato ?? new Date().toLocaleDateString('da-DK', { day: 'numeric', month: 'long', year: 'numeric' });
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  el = document.createElement('div'); el.className = 'tt-back';
  el.innerHTML = `<div class="tt-paper"><h2><span>Tog ${esc(train)} · ${esc(p.type)}</span><small>${esc(d)}</small></h2>
    <div>${esc(p.rute)} · ${esc(p.op)}</div>
    <div class="tt-meta">
      <div><span>Togart</span><b>${esc(p.type)}</b></div><div><span>Maks hastighed</span><b>${p.vmax} km/t</b></div><div><span>Bremseprocent</span><b>${p.bremse} %</b></div>
      <div><span>Længde</span><b>${p.laengde} m</b></div><div><span>Vægt</span><b>${p.vaegt} t</b></div><div><span>Materiel</span><b>${esc(p.materiel)}</b></div></div>
    <table><tr><th>Station</th><th>Spor</th><th>Ank.</th><th>Afg.</th><th>km/t</th><th>km</th></tr>
    ${p.stops.map(([s, sp, a, g, v, km]) => `<tr><td>${esc(s)}</td><td>${esc(sp)}</td><td>${esc(a || '–')}</td><td>${esc(g || '–')}</td><td>${v}</td><td>${km.toFixed(1)}</td></tr>`).join('')}</table>
    <ul>${p.noter.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>
    <div class="tt-x">Tryk på papiret eller Esc for at lukke</div></div>`;
  el.addEventListener('click', closeTimetable);
  const onKey = (e) => { if (e.key === 'Escape') { closeTimetable(); removeEventListener('keydown', onKey, true); } };
  addEventListener('keydown', onKey, true);
  document.body.append(el); return true;
}
