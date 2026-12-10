// Køreplansmappe til DFL: en sort demomappe med spiralryg og klare lommer. Hvert ark sidder i sin egen lomme, én lomme ad gangen.
// Lomme 1 er indholdsfortegnelsen, derefter ét ark pr. lomme.
import { PLANS, paginate, sheetHtml, noteHtml, CSS as SHEET_CSS } from './timetable.js';

const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CSS = `
.bk{position:fixed;left:16px;top:50%;transform:translateY(-50%) scale(var(--bks,1));transform-origin:left center;z-index:55;display:flex;flex-direction:column;gap:10px;font-family:"Segoe UI",Arial,sans-serif;width:452px}
.bk-binder{position:relative;background:linear-gradient(100deg,#303338,#24262a 40%,#2b2e32);border-radius:5px 9px 9px 5px;padding:16px 16px 16px 52px;box-shadow:0 12px 30px #000a,4px 4px 0 -1px #3b3e43,8px 8px 0 -2px #34373b,inset 0 0 0 1px #4a4d52}
.bk-rings{position:absolute;left:0;top:0;bottom:0;width:62px;pointer-events:none;
  background:repeating-linear-gradient(to bottom,transparent 0 9px,#111 9px 11px,#9a9a9a 11px 13px,#e9e9e9 13px 14px,#8a8a8a 14px 16px,#111 16px 18px,transparent 18px 24px);
  -webkit-mask:linear-gradient(90deg,#0000 0 6px,#000 6px 56px,#0000 56px);mask:linear-gradient(90deg,#0000 0 6px,#000 6px 56px,#0000 56px)}
.bk-pocket{perspective:1600px;position:relative;border:1px solid #ffffff3a;border-radius:2px;background:#ffffff0d;padding:12px 8px 8px}
.bk-pocket::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(115deg,#ffffff2e 0,#ffffff08 28%,#0000 45%,#ffffff12 70%,#ffffff05 100%)}
.bk-notch{position:absolute;top:-1px;left:50%;margin-left:-26px;width:52px;height:26px;background:#2a2c30;border-radius:0 0 26px 26px;border:1px solid #ffffff3a;border-top:0;z-index:2}
.bk-paper{background:#fffdf5;height:660px;overflow:hidden;box-shadow:0 1px 6px #0007;position:relative}
.bk-cur{position:absolute;inset:0;overflow:auto;background:#fffdf5}
.bk-turn{position:absolute;transform-origin:left center;transform-style:preserve-3d;z-index:6}
.bk-turn.behind{z-index:-1}
.bk-face{position:absolute;inset:0;overflow:hidden;background:#fffdf5;backface-visibility:hidden;-webkit-backface-visibility:hidden}
.bk-face.f{box-shadow:4px 0 14px #0005}
.bk-face.k{transform:rotateY(180deg);background:linear-gradient(90deg,#e9e5d6,#fffdf5 30%,#f4f0e2)}
.bk-edge{position:absolute;top:0;bottom:0;width:15%;z-index:4}
.bk-edge.l{left:0;cursor:w-resize}.bk-edge.r{right:0;cursor:e-resize}
.bk-edge.r:hover{background:linear-gradient(90deg,#0000,#0001)}.bk-edge.l:hover{background:linear-gradient(270deg,#0000,#0001)}
.bk-cur .tt-sheet{box-shadow:none;background:transparent;width:100%;min-height:560px}
.bk-cur .tt-col{display:block}
.bk-cur .tt-note{margin:16px auto}
.bk-idx{padding:22px 24px;color:#111}
.bk-front{text-align:center;font:700 24px Arial,sans-serif;padding:14px 0 18px;border-bottom:2px solid #111;margin-bottom:14px}
.bk-idx h3{margin:0 0 10px;font:700 15px Arial,sans-serif;text-align:center}
.bk-th th{font:400 11px Arial,sans-serif;text-align:left;color:#666;border-bottom:1px solid #111;padding:3px}
.bk-th th:last-child{text-align:right}
.bk-idx table{width:100%;border-collapse:collapse;font-size:13px}
.bk-idx td{padding:5px 3px;border-bottom:1px dotted #999}
.bk-n{position:absolute;bottom:6px;left:0;right:0;text-align:center;font-size:12px;color:#666}
.bk-idx td:last-child{text-align:right;width:46px}
.bk-bar{display:flex;gap:8px;justify-content:center;align-items:center;color:#555;font-size:13px}
.bk-bar button{font:13px "Segoe UI",Arial,sans-serif;padding:6px 14px;border:1px solid #999;background:#f2efe0;border-radius:4px;cursor:pointer}
.bk-bar button:disabled{opacity:.4;cursor:default}
@media (max-width:700px) and (orientation:portrait){.bk{left:0;right:0;top:auto;bottom:0;transform:none;width:auto;max-height:56vh}.bk-binder{overflow:auto;max-height:calc(56vh - 50px)}.bk-paper{height:auto;min-height:300px}body.book-open main#app{bottom:56vh}}`;

function pages(on) {
  const out = [], idx = [], plans = on ? PLANS : {}; // slået fra: mappen er tom
  for (const [train, p] of Object.entries(plans)) {
    const sheets = paginate(p.stops);
    idx.push({ train, p, page: out.length + 2 }); // lomme 1 er indholdet
    sheets.forEach((rows, i) => out.push(sheetHtml(train, p, rows, i, sheets.length)));
  }
  const notes = Object.values(plans).flatMap((p) => p.noter ?? []);
  const rows = idx.map((x) => `<tr><td><b>${esc(x.p.produkt)} ${esc(x.train)}</b></td><td>${esc(x.p.rute)}</td><td>${x.page}</td></tr>`).join('');
  const blank = idx.length ? '' : '<tr><td>&nbsp;</td><td></td><td></td></tr>'.repeat(6); // tom indholdsfortegnelse når køreplaner er slået fra
  const indexPage = `<div class="bk-idx"><div class="bk-front">Tjenestekøreplaner</div><h3>Indholdsfortegnelse</h3><table><tr class="bk-th"><th>Tog</th><th>Strækning</th><th>Side</th></tr>${rows}${blank}</table></div>`;
  const all = [indexPage, ...out];
  if (!out.length) all.push(''); // ingen køreplaner: en tom side efter forsiden
  if (notes.length) all.push(noteHtml({ noter: notes }));
  return all;
}

let el, cur = 0;
const NATURAL_H = 790; // mappens højde i fuld størrelse
const place = () => { // telefonen beholder sin normale størrelse yderst til højre; mappen får pladsen til venstre for den
  const ph = 725 * Math.min((innerWidth - 8) / 725, (innerHeight - 8) / 780);
  document.documentElement.style.setProperty('--bks', String(Math.max(0.3, Math.min(1, (innerHeight - 12) / NATURAL_H, (innerWidth - ph - 40) / 452))));
};
export function closeBook() { el?.remove(); el = null; document.body.classList.remove('book-open'); removeEventListener('resize', place); }
export const bookOpen = () => !!el;
let sender = null;
export const setNoteSender = (fn) => { sender = fn; }; // DFL: sender en ændring til et togs køreplan
function noteDialog() {
  if (document.getElementById('bk-dlg')) return;
  const d = document.createElement('div'); d.id = 'bk-dlg';
  d.style.cssText = 'position:fixed;inset:0;background:#0009;z-index:200;display:flex;align-items:center;justify-content:center';
  d.innerHTML = `<form style="background:#f2efe0;color:#111;padding:18px 20px;border-radius:6px;width:300px;font:14px Arial,sans-serif;display:grid;gap:8px"><b style="font-size:16px">Ændring til køreplan</b>
    <label>Tognummer<input name="t" inputmode="numeric" style="width:100%;box-sizing:border-box;padding:6px"></label>
    <label>Hastighed (km/t)<input name="v" inputmode="numeric" style="width:100%;box-sizing:border-box;padding:6px"></label>
    <label>Ved / strækning<input name="s" placeholder="fx Valby" style="width:100%;box-sizing:border-box;padding:6px"></label>
    <label>Årsag (valgfri)<input name="a" placeholder="fx sporarbejde" style="width:100%;box-sizing:border-box;padding:6px"></label>
    <div class="e" style="color:#b00;min-height:18px"></div>
    <div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" data-x style="padding:6px 12px">Annuller</button><button style="padding:6px 12px">Send</button></div></form>`;
  const f = d.querySelector('form'), err = d.querySelector('.e');
  d.addEventListener('keydown', (e) => e.stopPropagation());
  d.querySelector('[data-x]').onclick = () => d.remove();
  f.onsubmit = async (e) => {
    e.preventDefault();
    const g = (n) => f.elements[n].value.trim();
    if (!g('t') || !g('v') || !g('s')) { err.textContent = 'Udfyld tog, hastighed og sted'; return; }
    const text = `Hastighedsnedsættelse ${g('v')} km/t ved ${g('s')}${g('a') ? ` (${g('a')})` : ''}`;
    const msg = await sender?.(g('t'), text);
    if (msg) err.textContent = msg; else d.remove();
  };
  document.body.append(d); f.elements.t.focus();
}
export const refreshBook = (on) => el?.refresh?.(on);

export function openBook(on = false, fixed = false) {
  closeBook();
  if (!document.getElementById('bk-css')) { const s = document.createElement('style'); s.id = 'bk-css'; s.textContent = SHEET_CSS + CSS; document.head.append(s); }
  let pg = pages(on);
  el = document.createElement('div'); el.className = 'bk';
  el.innerHTML = `<div class="bk-binder"><div class="bk-rings"></div><div class="bk-pocket"><div class="bk-notch"></div><div class="bk-paper"><div class="bk-cur"></div><div class="bk-edge l" data-a="prev"></div><div class="bk-edge r" data-a="next"></div></div></div></div><div class="bk-bar"><span class="bk-pos"></span>${fixed ? '<button data-a="note">Ændring til tog</button>' : '<button data-a="x">Luk</button>'}</div>`;
  const html = (i) => (pg[i] ?? '') + `<div class="bk-n">Side ${i + 1}</div>`;
  const paper = () => el.querySelector('.bk-paper'), curEl = () => el.querySelector('.bk-cur');
  const labels = () => {
    el.querySelector('.bk-pos').textContent = `Side ${cur + 1} af ${pg.length}`;
  };
  let busy = false;
  const draw = () => { curEl().innerHTML = html(cur); labels(); };
  // bladring: arket vendes som et papir om ryggen (til venstre) og går om bag mappen
  const turn = (dir) => {
    const to = cur + dir; if (to < 0 || to >= pg.length) return;
    cur = to; labels(); curEl().innerHTML = html(to);
  };
  el.addEventListener('click', (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'x') return closeBook();
    if (a === 'note') return noteDialog();
    if (a === 'prev') turn(-1); else if (a === 'next') turn(1); // man bladrer: knapper eller kanten af papiret
  });
  el.refresh = (now) => { if (now === on) return; on = now; pg = pages(on); cur = 0; draw(); };
  cur = 0; draw();
  document.body.append(el); document.body.classList.add('book-open');
  place(); addEventListener('resize', place); dispatchEvent(new Event('resize')); // mappen skaleres ned på lave skærme (fx telefon på langs); telefonen følger med
}
