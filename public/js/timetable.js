// Køreplan ("tjenestekøreplan") der vises, når et tognummer er tilmeldt. Planerne er opfundne til test.
// Tilføj flere tog i PLANS med tognummeret (uden foranstillede nuller) som nøgle.
// Stationsrække: [navn, kode, ankomst, afgang]. Ankomst null = gennemkørende/teknisk station (kun afgang vises).
// Tider skrives 'tt:mm' eller 'tt:mm½' (halve minutter).
const S = (n, c, a, g) => [n, c, a, g];
export const PLANS = {
  '42': {
    produkt: 'IC', op: 'DSB', type: 'MF', vmax: 180, rute: 'København H - Odense', side: 26,
    koerer: 'daglig.',
    stops: [
      S('København H', 'KH', null, '08:12'), S('Valby', 'VAL', null, '08:17'), S('Glostrup', 'GL', null, '08:21½'),
      S('Høje Taastrup', 'HTÅ', '08:25', '08:26'), S('Hedehusene', 'HH', null, '08:29'), S('Trekroner', 'TRK', null, '08:32'),
      S('Roskilde', 'RO', '08:35', '08:37'), S('Viby Sj', 'VY', null, '08:42½'), S('Borup', 'BO', null, '08:45'),
      S('Kværkeby', 'KY', null, '08:48'), S('Ringsted', 'RG', '08:51', '08:52½'), S('Fjenneslev', 'FJ', null, '08:56'),
      S('Sorø', 'SO', '08:59', '09:00'), S('Slagelse', 'SG', '09:07', '09:09'), S('Forlev', 'FO', null, '09:13'),
      S('Korsør', 'KØ', '09:17', '09:19'), S('Sprogø', 'SPR', null, '09:25'), S('Nyborg', 'NG', '09:31½', '09:33'),
      S('Hjulby', 'JU', null, '09:38'), S('Ullerslev', 'UV', null, '09:41½'), S('Langeskov', 'LV', null, '09:44'),
      S('Marslev', 'MV', null, '09:46½'), S('Odense', 'OD', '09:50', null),
    ],
    noter: ['Hastighedsnedsættelse 80 km/t ved Valby (sporarbejde)'],
  },
};
export const clean = (t) => String(t ?? '').trim().replace(/^0+(?=\d)/, '');
export const planFor = (train) => PLANS[clean(train)] ?? null;

const ROWS_PER_SHEET = 18; // længere køreplaner deles op i flere ark
const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Del stationerne i ark; bryd helst efter en station hvor toget holder.
export function paginate(stops) {
  const n = stops.length, pages = Math.ceil(n / ROWS_PER_SHEET);
  if (pages <= 1) return [stops];
  const out = []; let from = 0;
  for (let p = 1; p < pages; p++) {
    let cut = Math.round((n * p) / pages);
    while (cut < n - 1 && stops[cut - 1][2] == null) cut++; // sidste række på arket skal være et holdested
    out.push(stops.slice(from, cut)); from = cut;
  }
  out.push(stops.slice(from));
  return out;
}

// tt:mm eller kun mm når timen er den samme som sidst viste tid på arket
function fmt(t, st) {
  if (!t) return '';
  const m = /^(\d\d):(\d\d)(½?)$/.exec(t); if (!m) return esc(t);
  const out = m[1] !== st.h ? `${m[1]}:${m[2]}${m[3]}` : `${m[2]}${m[3]}`;
  st.h = m[1]; return out;
}

export function sheetHtml(train, p, rows, i, pages) {
  const st = { h: null }, first = p.stops[0][1], last = p.stops.at(-1)[1], seg = `${first} - ${last}`, no = clean(train);
  const body = rows.map(([name, code, a, g]) => {
    const A = a == null ? '-' : fmt(a, st), G = g == null ? '-' : fmt(g, st);
    return `<tr class="${a == null ? 'thru' : 'stop'}"><td>${esc(name)}</td><td>${A}</td><td>${G}</td><td>${esc(code)}</td></tr>`;
  }).join('');
  const head = i === 0
    ? `<div class="tt-top"><b>Tjenestekøreplan Øst</b><span>K-${p.side}</span></div>
       <div class="tt-title">${esc(p.produkt)} ${esc(no)}</div><div class="tt-op">${esc(p.op)}</div><div class="tt-route">${esc(p.rute)}</div>
       <div class="tt-sec"><div class="tt-lab">Kører:</div><div class="tt-row"><span>${esc(seg)}</span><span>${esc(p.koerer)}</span></div></div>
       <div class="tt-sec"><div class="tt-lab">Togart:</div><div class="tt-row"><span>${esc(seg)}</span><span>${esc(p.type)}</span></div></div>
       <div class="tt-sec"><div class="tt-lab">Hast km/t:</div><div class="tt-row"><span>${esc(seg)}</span><span>${p.vmax}</span></div></div>`
    : `<div class="tt-top"><span></span><span>K-${p.side}</span></div>`;
  const foot = i < pages - 1 ? `<div class="tt-forts">(forts. ${i + 1} af ${pages})</div>` : '';
  return `<div class="tt-sheet">${head}<table><tr class="tt-h"><th>${esc(p.produkt)} ${esc(no)}</th><th>Ank</th><th>Afg</th><th>X-tog</th></tr>${body}</table>${foot}</div>`;
}
// Ændringer fra DFL og lokomotivførerens egne noter (kun i hukommelsen; slettes ved afmelding)
let dflNotes = [], userText = '';
export const addDflNote = (text, t = Date.now()) => { const d = new Date(t); dflNotes.push({ text, time: String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') }); };
export const resetNotes = () => { dflNotes = []; userText = ''; };
export function noteHtml(p, editable = false) {
  const items = [...(p.noter ?? []).map(esc), ...(p.live ? dflNotes.map((n) => `${esc(n.text)} <small>(ændret ${n.time})</small>`) : [])];
  const own = editable ? `<div class="tt-own" contenteditable="plaintext-only" spellcheck="false" data-ph="Skriv her...">${esc(userText)}</div>` : (p.live && userText ? `<div class="tt-own">${esc(userText)}</div>` : '');
  if (!items.length && !own) return '';
  return `<div class="tt-note"><b>Husk</b>${items.map((n) => `<div class="tt-it">${n}</div>`).join('')}${own}</div>`;
}
const sheetsHtml = (train, p, editable = false) => { const pg = paginate(p.stops); const h = pg.map((r, i) => sheetHtml(train, p, r, i, pg.length)); const last = h.pop(); return h.join('') + `<div class="tt-col">${last}${noteHtml({ ...p, live: true }, editable)}</div>`; };

export const CSS = `
.tt-sheets{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start}
.tt-sheet{background:#fff;color:#111;width:350px;box-sizing:border-box;padding:16px 18px 14px;box-shadow:0 8px 24px #0008;font:13px/1.3 Arial,Helvetica,sans-serif}
.tt-top{display:flex;justify-content:space-between;font-size:13px;margin-bottom:6px}
.tt-title{text-align:center;font:700 22px Arial,Helvetica,sans-serif;margin-top:4px}
.tt-op,.tt-route{text-align:center;font-weight:700;font-size:13px}
.tt-op{margin-top:2px}.tt-route{margin-bottom:8px}
.tt-sec{border-top:1px solid #333;padding:5px 0}
.tt-lab{margin-bottom:2px}
.tt-row{display:grid;grid-template-columns:62px 1fr;gap:8px;font-size:13px}
.tt-sheet table{width:100%;border-collapse:collapse;border-top:1px solid #333;margin-top:2px;font-variant-numeric:tabular-nums}
.tt-sheet th{font-size:12px;font-weight:400;border-bottom:1px solid #333;padding:4px 3px;text-align:right}
.tt-sheet td{padding:2px 3px;text-align:right;white-space:nowrap}
.tt-sheet th:first-child,.tt-sheet td:first-child{text-align:left}
.tt-sheet th:last-child,.tt-sheet td:last-child{text-align:left;padding-left:14px}
.tt-sheet tr.stop td{border-bottom:1px solid #444}
.tt-sheet tr.stop td:first-child{font-weight:400}
.tt-forts{text-align:right;font-size:11px;margin-top:6px}
.tt-col{display:flex;flex-direction:column;align-items:flex-start}
.tt-note{background:#ffe98a;color:#3b3200;width:200px;box-sizing:border-box;padding:14px 16px;transform:rotate(-2.5deg);box-shadow:0 5px 10px #0006;font-family:"Segoe Print","Bradley Hand","Comic Sans MS",cursive;font-size:17px;line-height:1.35;margin-top:14px}
.tt-it{margin-bottom:4px}.tt-it small{font-size:12px;opacity:.75}
.tt-own{min-height:46px;margin-top:8px;border-top:1px dashed #3b32004d;padding-top:6px;outline:none;white-space:pre-wrap;word-break:break-word}.tt-own:empty:before{content:attr(data-ph);opacity:.45}
.tt-note b{display:block;font-size:19px;border-bottom:1px solid #3b32004d;margin-bottom:6px}
.tt-btns{display:flex;gap:8px;margin-bottom:8px}
.tt-btns button{font:13px "Segoe UI",Arial,sans-serif;padding:6px 12px;border:1px solid #999;background:#f2efe0;border-radius:4px;cursor:pointer}
.tt-btns button:hover{background:#e8e4cf}`;
const PANEL_CSS = `
.tt-side{position:fixed;left:16px;top:50%;transform:translateY(-50%);width:372px;max-height:96vh;overflow:auto;z-index:50}
.tt-side.tt-wide{width:748px}
body.tt-open main#app{left:404px}
body.tt-open.tt-wideb main#app{left:780px}
@media (max-width:1000px){.tt-side,.tt-side.tt-wide{left:0;right:0;top:auto;bottom:0;transform:none;width:auto;max-height:46vh;padding:0 8px}body.tt-open main#app,body.tt-open.tt-wideb main#app{left:0;bottom:46vh}}`;

let el;
export function closeTimetable() { el?.remove(); el = null; document.body.classList.remove('tt-open', 'tt-wideb'); }

export function openTimetableTab(train, print = false) {
  const p = planFor(train); if (!p) return;
  const w = window.open('', '_blank'); if (!w) return;
  w.document.write(`<!doctype html><meta charset="utf-8"><title>Køreplan ${esc(p.produkt)} ${esc(clean(train))}</title><style>body{margin:0;background:#000;padding:16px}${CSS}@media print{body{background:#fff;padding:0}.tt-sheet{box-shadow:none;break-inside:avoid}.no-print{display:none}}.no-print{margin:0 0 12px}.no-print button{font:14px sans-serif;padding:8px 14px;cursor:pointer}</style><div class="no-print"><button onclick="print()">Udskriv / gem som PDF</button></div><div class="tt-sheets">${sheetsHtml(train, p)}</div>`);
  if (print) setTimeout(() => w.print(), 400);
  w.document.close();
}

export function showTimetable(train) {
  const p = planFor(train); if (!p) return false;
  closeTimetable();
  if (!document.getElementById('tt-css')) { const s = document.createElement('style'); s.id = 'tt-css'; s.textContent = CSS + PANEL_CSS; document.head.append(s); }
  const pages = paginate(p.stops).length, wide = pages > 1 && innerWidth >= 1450;
  el = document.createElement('div'); el.className = 'tt-side' + (wide ? ' tt-wide' : '');
  el.innerHTML = `<div class="tt-btns"><button data-a="tab">Åbn i ny fane</button><button data-a="print">Udskriv / PDF</button><button data-a="x">Luk</button></div><div class="tt-sheets">${sheetsHtml(train, p, true)}</div>`;
  el.addEventListener('input', (e) => { if (e.target.classList?.contains('tt-own')) userText = e.target.innerText.slice(0, 400); });
  el.addEventListener('keydown', (e) => { if (e.target.classList?.contains('tt-own')) e.stopPropagation(); });
  el.addEventListener('click', (e) => { const a = e.target.closest('button')?.dataset.a; if (a === 'tab') openTimetableTab(train); if (a === 'print') openTimetableTab(train, true); if (a === 'x') closeTimetable(); });
  document.body.append(el); document.body.classList.add('tt-open'); document.body.classList.toggle('tt-wideb', wide); return true;
}
