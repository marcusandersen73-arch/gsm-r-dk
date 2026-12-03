// Start screen: group code, role and zone. Then shows the LKF cab radio or the DFL phone.
import { Net } from './net.js';
import { Phone, getMic } from './calls.js';
import { CabRadio } from './radio.js';
import { DflPhone } from './phone.js';
import { Emergency } from './emergency.js';
import { numberOf, padZone } from './numbers.js';
import { unlockAudio } from './tones.js';
import { Archive } from './archive.js';
import { VERSION, watchForUpdates, wantsAutostart } from './update.js';

const $ = (s) => document.querySelector(s);
window.gsmrLoaded = true;
const params = new URLSearchParams(location.search);
const testTone = params.has('testtone');
const KEY = 'gsmr-setup';
const TRAIN_KEY = 'gsmr-train';
const autostart = wantsAutostart();
let phone = null;

function load() { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } }
function save(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {} }

const saved = load();
if (saved.evu === 'Sonstige') delete saved.evu; // old German default
for (const f of ['code', 'name', 'zone', 'evu']) if (saved[f]) $(`#${f}`).value = saved[f];
// LKF radio number: 3 digits, made once on this device and kept (not chosen by the user).
const NUM_KEY = 'gsmr-num';
const newNum = () => String(100 + Math.floor(Math.random() * 900));
function radioNumber() {
  let n; try { n = localStorage.getItem(NUM_KEY); } catch {}
  if (!/^\d{3}$/.test(n ?? '')) { n = newNum(); try { localStorage.setItem(NUM_KEY, n); } catch {} }
  return n;
}
if (saved.zone) $('#zone').value = padZone(saved.zone); // older versions stored 5 digits
if (saved.role) $(`input[name=role][value=${saved.role}]`).checked = true;
// URL can prefill (handy for testing several tabs): ?role=DFL&name=Ole&zone=1&code=abc
for (const f of ['code', 'name', 'zone']) if (params.get(f)) $(`#${f}`).value = params.get(f);
if (params.get('role')) $(`input[name=role][value=${params.get('role')}]`).checked = true;

// LKF choose their zone inside the radio (Menu > Zone); only DFL set it here.
const showRole = () => {
  const lkf = $('input[name=role]:checked').value === 'LKF';
  $('#evu-row').hidden = !lkf;
  $('#zone-row').hidden = lkf;
  $('#zone').disabled = lkf; // a hidden invalid field would block Start without any message
};
document.querySelectorAll('input[name=role]').forEach((r) => r.addEventListener('change', showRole));
showRole();

if (!window.isSecureContext) {
  $('#warn').hidden = false;
  $('#warn').textContent = 'Denne side er ikke åbnet sikkert (https eller localhost) – browseren giver ikke adgang til mikrofonen. Åbn http://localhost:8090/ på PC\'en.';
}

$('#setup').addEventListener('submit', async (e) => {
  e.preventDefault();
  unlockAudio();
  const role = $('input[name=role]:checked').value;
  const prev = load();
  const cfg = { code: $('#code').value.trim(), name: $('#name').value.trim(), zone: padZone($('#zone').value), evu: $('#evu').value.trim() || 'Andet', role, lkfZone: prev.lkfZone };
  if (cfg.code.length < 4) { alert('Gruppekoden skal være mindst 4 tegn.'); return; }
  save(cfg);
  if (role === 'LKF') cfg.zone = padZone(params.get('zone') ?? cfg.lkfZone ?? '1');

  $('#status').textContent = 'Beder om adgang til mikrofonen…';
  try { await getMic({ testTone }); } catch (err) {
    $('#status').textContent = 'Ingen mikrofon: ' + (err.message ?? err) + '. Tillad mikrofonen i browseren og prøv igen.';
    return;
  }

  // "joined" afgør hvem der er vært for optagelserne (den første i gruppen); bevares over automatisk genindlæsning.
  let joined = Date.now();
  try { const j = Number(sessionStorage.getItem('gsmr-joined')); if (autostart && j) joined = j; sessionStorage.setItem('gsmr-joined', String(joined)); } catch {}
  const me = { id: crypto.randomUUID(), role, name: cfg.name || role, zone: cfg.zone, joined, rec: true };
  if (role === 'LKF') {
    // Keep the train number; keep the registration only across an automatic update reload.
    let t = {}; try { t = JSON.parse(localStorage.getItem(TRAIN_KEY)) ?? {}; } catch {}
    Object.assign(me, { num: radioNumber(), train: t.train ?? '', fc: t.fc ?? '01', registered: autostart && !!t.registered, evu: cfg.evu });
  }
  const net = new Net(cfg.code, me);
  await net.start();
  phone = new Phone(net, () => ({ number: numberOf(me), role: me.role, name: me.name, train: me.train, zone: me.zone }), { testTone, forceRelay: params.has('forcerelay') });

  $('#setup').hidden = true;
  $('#app').hidden = false;
  // Full-screen app: the radio/phone fills the window; info behind the ☰ button.
  document.body.classList.add('running', role.toLowerCase());
  $('#btn-info').onclick = () => $('.info').classList.toggle('open');
  $('#btn-full').onclick = () => {
    const d = document;
    if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
    else { const el = d.documentElement; (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el)?.catch?.(() => {}); }
  };
  if (!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen)) $('#btn-full').hidden = true; // iPhone: use Add to Home Screen
  // Keep the screen on while the radio is shown.
  let lock = null;
  const wake = async () => { try { if (document.visibilityState === 'visible' && 'wakeLock' in navigator) lock = await navigator.wakeLock.request('screen'); } catch {} };
  document.addEventListener('visibilitychange', wake);
  wake();
  const who = () => { $('#who').textContent = `${role} · ${me.name} · zone ${me.zone}`; };
  who();
  const emergency = new Emergency(net, phone, me, { testTone, forceRelay: params.has('forcerelay') });
  const archive = new Archive(net, me);
  for (const x of [phone, emergency]) { x.recEnabled = () => archive.enabled; x.onRecording = (b, m, ext) => archive.submit(b, m, ext); }
  const esc = (t) => String(t).replace(/[<&>]/g, (c) => ({ '<': '&lt;', '&': '&amp;', '>': '&gt;' }[c]));
  const renderRec = () => {
    $('#rec-banner').hidden = !archive.enabled;
    const h = archive.host();
    let html;
    if (archive.isHost) {
      html = `<b>Du er vært for optagelser</b><br><label><input type="checkbox" id="rec-on" ${me.rec ? 'checked' : ''}> Optag opkald</label>`
        + (archive.canPickDir ? `<br><button id="rec-dir" class="link">${archive.dir ? 'Skift mappe' : 'Vælg mappe til lydfiler'}</button>` : '')
        + `<br>Gemt: ${archive.saved} fil(er)${archive.dir ? '' : ' (som download)'}`;
    } else {
      html = `Optagelser: ${archive.enabled ? 'tændt' : 'slukket'}. Sendes til <b>${esc(h.name)}</b>` + (archive.queue.length ? `<br>${archive.queue.length} venter på at blive sendt – hold siden åben` : '');
    }
    $('#rec').innerHTML = html;
    $('#rec-on')?.addEventListener('change', (e) => archive.setEnabled(e.target.checked));
    $('#rec-dir')?.addEventListener('click', () => archive.pickDir().catch(() => {}));
  };
  archive.addEventListener('change', renderRec);
  net.addEventListener('peers', renderRec);
  renderRec();
  const ui = role === 'LKF' ? new CabRadio($('#device'), { net, phone, me, emergency }) : new DflPhone($('#device'), { net, phone, me, emergency });
  ui.onZone = () => { save({ ...load(), lkfZone: me.zone }); who(); };
  if (role === 'LKF') {
    const setMe = net.setMe.bind(net);
    net.setMe = (patch) => { setMe(patch); try { localStorage.setItem(TRAIN_KEY, JSON.stringify({ train: me.train, fc: me.fc, registered: me.registered })); } catch {} };
  }

  net.addEventListener('message', (e) => { if (e.detail.type === 'force-dereg' && ui.forcedOff) ui.forcedOff(); });
  const peers = () => {
    const l = net.list();
    $('#peers').innerHTML = l.length ? l.map((p) => `<li>${p.role} ${p.name.replace(/</g, '&lt;')} · zone ${p.zone}${numberOf(p) ? ' · ' + numberOf(p) : ''}</li>`).join('') : '<li>Ingen andre online endnu</li>';
  };
  const brokers = () => { const b = net.brokerCount(); $('#brokers').textContent = `Mødesteder: ${b.up} af ${b.total} forbundet · version ${VERSION}`; };
  net.addEventListener('peers', peers);
  // Two LKF with the same number (rare): the one with the larger id takes a new one.
  if (role === 'LKF') net.addEventListener('peers', () => {
    const clash = net.list().find((p) => p.role === 'LKF' && p.num === me.num && p.id < me.id);
    if (!clash) return;
    const taken = new Set(net.list().map((p) => p.num));
    let n; do { n = newNum(); } while (taken.has(n));
    try { localStorage.setItem(NUM_KEY, n); } catch {}
    net.setMe({ num: n });
  });
  net.addEventListener('brokers', brokers);
  peers(); brokers();
  window.addEventListener('beforeunload', () => net.stop());
  $('#leave').onclick = () => { net.stop(); setTimeout(() => location.reload(), 400); };
  window.gsmr = { net, phone, ui, emergency, archive }; // for debugging in the console
});

watchForUpdates(() => !!phone && (phone.state !== 'idle' || !!window.gsmr?.archive?.queue.length), () => !!phone);
if (autostart) $('#setup').requestSubmit();
