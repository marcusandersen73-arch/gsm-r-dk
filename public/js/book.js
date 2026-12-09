// Køreplansbog til DFL: en bog med to sider ad gangen. Side 1 er indholdsfortegnelsen, derefter ét ark pr. side.
import { PLANS, paginate, sheetHtml, noteHtml, CSS as SHEET_CSS } from './timetable.js';

const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CSS = `
.bk{position:fixed;left:16px;top:50%;transform:translateY(-50%);z-index:55;max-height:96vh;display:flex;flex-direction:column;gap:8px;font-family:"Segoe UI",Arial,sans-serif}
.bk-cover{background:linear-gradient(#6a4423,#4a2e16);padding:12px 14px 14px;border-radius:6px 10px 10px 6px;box-shadow:0 10px 28px #000a,inset 0 0 0 2px #2c1a0b;overflow:auto}
.bk-spread{display:flex;position:relative}
.bk-spread::after{content:"";position:absolute;left:50%;top:0;bottom:0;width:36px;margin-left:-18px;background:linear-gradient(90deg,#0000,#0003 45%,#0005 50%,#0003 55%,#0000);pointer-events:none}
.bk-page{width:350px;min-height:600px;box-sizing:border-box;background:#fffdf5;position:relative}
.bk-page.l{border-radius:3px 0 0 3px}.bk-page.r{border-radius:0 3px 3px 0}
.bk-page .tt-sheet{box-shadow:none;background:transparent;width:100%;min-height:600px}
.bk-page .tt-col{display:block}
.bk-page .tt-note{margin:16px auto}
.bk-n{position:absolute;bottom:6px;left:0;right:0;text-align:center;font-size:11px;color:#777}
.bk-idx{padding:22px 24px;color:#111}
.bk-idx h3{margin:0 0 12px;font:700 20px Arial,sans-serif;text-align:center}
.bk-idx table{width:100%;border-collapse:collapse;font-size:13px}
.bk-idx td{padding:5px 3px;border-bottom:1px dotted #999;cursor:pointer}
.bk-idx td:last-child{text-align:right;width:40px}
.bk-idx tr:hover td{background:#f1ead2}
.bk-bar{display:flex;gap:8px;justify-content:center;align-items:center;color:#555;font-size:13px}
.bk-bar button{font:13px "Segoe UI",Arial,sans-serif;padding:6px 14px;border:1px solid #999;background:#f2efe0;border-radius:4px;cursor:pointer}
.bk-bar button:disabled{opacity:.4;cursor:default}
body.book-open main#app{left:786px}
@media (max-width:1000px){.bk{left:0;right:0;top:auto;bottom:0;transform:none;max-height:56vh}.bk-cover{overflow:auto}body.book-open main#app{left:0;bottom:56vh}}`;

function pages(on) {
  const out = [], idx = [], plans = on ? PLANS : {}; // slået fra: bogen er tom
  for (const [train, p] of Object.entries(plans)) {
    const sheets = paginate(p.stops);
    idx.push({ train, p, page: out.length + 2 }); // side 1 er indholdet
    sheets.forEach((rows, i) => out.push(sheetHtml(train, p, rows, i, sheets.length)));
  }
  const notes = Object.values(plans).flatMap((p) => p.noter ?? []);
  const indexPage = `<div class="bk-idx"><h3>Køreplaner</h3>${idx.length ? '' : '<p style="text-align:center;color:#777">Ingen køreplaner i bogen.</p>'}<table>${idx.map((x) => `<tr data-p="${x.page}"><td><b>${esc(x.p.produkt)} ${esc(x.train)}</b> &nbsp;${esc(x.p.rute)}</td><td>${x.page}</td></tr>`).join('')}</table></div>`;
  const all = [indexPage, ...out];
  if (notes.length) all.push(noteHtml({ noter: notes }));
  return all;
}

let el, spread = 0;
export function closeBook() { el?.remove(); el = null; document.body.classList.remove('book-open'); }
export const bookOpen = () => !!el;
export const refreshBook = (on) => el?.refresh?.(on);

export function openBook(on = false, fixed = false) {
  closeBook();
  if (!document.getElementById('bk-css')) { const s = document.createElement('style'); s.id = 'bk-css'; s.textContent = SHEET_CSS + CSS; document.head.append(s); }
  let pg = pages(on); if (pg.length < 2) pg.push('');
  el = document.createElement('div'); el.className = 'bk';
  el.innerHTML = `<div class="bk-cover"><div class="bk-spread"></div></div><div class="bk-bar"><button data-a="prev">‹ Forrige</button><span class="bk-pos"></span><button data-a="next">Næste ›</button>${fixed ? '' : '<button data-a="x">Luk</button>'}</div>`;
  const draw = () => {
    const l = pg[spread * 2], r = pg[spread * 2 + 1];
    el.querySelector('.bk-spread').innerHTML = `<div class="bk-page l">${l ?? ''}<div class="bk-n">${spread * 2 + 1}</div></div><div class="bk-page r">${r ?? ''}${r != null ? `<div class="bk-n">${spread * 2 + 2}</div>` : ''}</div>`;
    el.querySelector('.bk-pos').textContent = `Side ${spread * 2 + 1}${r != null ? '–' + (spread * 2 + 2) : ''} af ${pg.length}`;
    el.querySelector('[data-a=prev]').disabled = spread === 0;
    el.querySelector('[data-a=next]').disabled = (spread + 1) * 2 >= pg.length;
  };
  el.addEventListener('click', (e) => {
    const a = e.target.closest('button')?.dataset.a, row = e.target.closest('tr[data-p]');
    if (a === 'x') return closeBook();
    if (a === 'prev' && spread > 0) spread--; else if (a === 'next' && (spread + 1) * 2 < pg.length) spread++; else if (row) spread = Math.floor((+row.dataset.p - 1) / 2); else return;
    draw();
  });
  el.refresh = (now) => { if (now === on) return; on = now; pg = pages(on); if (pg.length < 2) pg.push(''); spread = 0; draw(); };
  spread = 0; draw();
  document.body.append(el); document.body.classList.add('book-open');
}
