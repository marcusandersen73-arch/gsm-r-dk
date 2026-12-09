// Supervisor: opkaldslog og zoneoversigt (med navne) i en rude ved siden af radioen/telefonen.
import { numberOf, padZone } from './numbers.js';

const pad = (n) => String(n).padStart(2, '0');
const hm = (t) => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
const dur = (a, b) => { const s = Math.max(0, Math.round(((b ?? Date.now()) - a) / 1000)); return s >= 60 ? `${Math.floor(s / 60)} min ${pad(s % 60)} s` : `${s} s`; };
const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Zoner med de der er online (LKF og DFL). Supervisorer står uden for zonerne.
export function zoneRows(net, listen) {
  const calling = new Set(listen.callList().map((c) => c.src));
  const zones = new Map();
  for (const p of net.list()) {
    if (p.role === 'SUP') continue;
    const z = padZone(p.zone);
    if (!zones.has(z)) zones.set(z, []);
    zones.get(z).push({ role: p.role, name: p.name || p.role, number: numberOf(p) || '', train: p.role === 'LKF' && p.registered && p.train ? p.train : '', calling: calling.has(p.id) });
  }
  return [...zones.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([zone, people]) => ({ zone, people: people.sort((a, b) => a.role.localeCompare(b.role) || a.name.localeCompare(b.name)) }));
}

export const zoneText = (net, listen) => {
  const rows = zoneRows(net, listen);
  return `Zoneoversigt ${new Date().toLocaleString('da-DK')}\n\n` + (rows.length ? rows.map((z) => `Zone ${z.zone}\n` + z.people.map((p) => `  ${p.role}  ${p.name}${p.train ? '  tog ' + p.train : ''}${p.number ? '  nr ' + p.number : ''}${p.calling ? '  (i opkald)' : ''}`).join('\n')).join('\n\n') : 'Ingen online.');
};

export const logCsv = (listen) => '﻿Start;Slut;Varighed;Zone;Type;Fra;Til\n' + listen.log.map((e) =>
  [new Date(e.t0).toLocaleString('da-DK'), e.t1 ? hm(e.t1) : 'i gang', dur(e.t0, e.t1), padZone(e.zone), e.kind, e.a, e.b].map((x) => `"${String(x ?? '').replace(/"/g, '""')}"`).join(';')).join('\n');

const CSS = `
.sp{position:fixed;left:16px;top:56px;bottom:16px;width:372px;background:#16181b;color:#e8e8e8;border:1px solid #444;border-radius:8px;z-index:60;display:flex;flex-direction:column;font:13px/1.35 system-ui,Segoe UI,Arial,sans-serif;box-shadow:0 8px 24px #000a}
.sp-h{display:flex;gap:6px;padding:8px;border-bottom:1px solid #333;align-items:center}
.sp-h button{background:#2a2d31;color:#eee;border:1px solid #555;border-radius:4px;padding:5px 10px;cursor:pointer}
.sp-h button.on{background:#3b6;border-color:#3b6;color:#041}
.sp-h .x{margin-left:auto}
.sp-b{overflow:auto;padding:8px 10px;flex:1}
.sp table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
.sp td,.sp th{padding:3px 4px;text-align:left;border-bottom:1px solid #2c2f33;vertical-align:top}
.sp th{color:#9aa;font-weight:400;font-size:11px}
.sp .nod{color:#f66;font-weight:700}
.sp .live{color:#6e6}
.sp h4{margin:10px 0 4px;font-size:13px;color:#9cf}
.sp h4:first-child{margin-top:0}
.sp .muted{color:#999}
body.sp-open main#app{left:404px}
@media (max-width:1000px){.sp{left:0;right:0;top:auto;width:auto;height:46vh;bottom:0;border-radius:8px 8px 0 0}body.sp-open main#app{left:0;bottom:46vh}}`;

export function mountSupPanel({ net, listen }) {
  let el, tab = 'log', timer;
  const draw = () => {
    if (!el) return;
    const body = el.querySelector('.sp-b');
    if (tab === 'log') {
      const rows = [...listen.log].reverse();
      body.innerHTML = rows.length ? `<table><tr><th>Tid</th><th>Zone</th><th>Opkald</th><th>Varighed</th></tr>${rows.map((e) =>
        `<tr><td>${hm(e.t0)}</td><td>${esc(padZone(e.zone))}</td><td class="${e.kind === 'nød' ? 'nod' : ''}">${e.kind === 'nød' ? 'NØD ' : ''}${esc(e.a)} → ${esc(e.b)}</td><td class="${e.t1 ? '' : 'live'}">${e.t1 ? dur(e.t0, e.t1) : '● ' + dur(e.t0)}</td></tr>`).join('')}</table>` : '<span class="muted">Ingen opkald endnu i denne session.</span>';
    } else {
      const zs = zoneRows(net, listen);
      body.innerHTML = zs.length ? zs.map((z) => `<h4>Zone ${esc(z.zone)} · ${z.people.length} online</h4><table>${z.people.map((p) =>
        `<tr><td>${esc(p.role)}</td><td>${esc(p.name)}</td><td>${p.train ? 'Tog ' + esc(p.train) : ''}</td><td class="muted">${esc(p.number)}</td><td class="live">${p.calling ? '📞' : ''}</td></tr>`).join('')}</table>`).join('') : '<span class="muted">Ingen LKF eller DFL online.</span>';
    }
    el.querySelectorAll('.sp-h [data-t]').forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
  };
  const close = () => { el?.remove(); el = null; clearInterval(timer); document.body.classList.remove('sp-open'); listen.removeEventListener('change', draw); net.removeEventListener('peers', draw); };
  const open = (t) => {
    if (el && tab === t) return close();
    tab = t;
    if (!el) {
      if (!document.getElementById('sp-css')) { const s = document.createElement('style'); s.id = 'sp-css'; s.textContent = CSS; document.head.append(s); }
      el = document.createElement('div'); el.className = 'sp';
      el.innerHTML = '<div class="sp-h"><button data-t="log">Opkaldslog</button><button data-t="zones">Zoner</button><button class="x" data-t="x">✕</button></div><div class="sp-b"></div>';
      el.querySelector('.sp-h').onclick = (e) => { const v = e.target.dataset?.t; if (v === 'x') close(); else if (v) { tab = v; draw(); } };
      document.body.append(el); document.body.classList.add('sp-open');
      listen.addEventListener('change', draw); net.addEventListener('peers', draw);
      timer = setInterval(draw, 1000);
    }
    draw();
  };
  return { open, close };
}
