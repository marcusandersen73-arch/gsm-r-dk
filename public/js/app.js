// Start screen: group code, role and zone. Then shows the LKF cab radio or the DFL phone.
import { DEFAULT_SCRIPT } from './config.js';
import { Net } from './net.js';
import { Phone, getMic } from './calls.js';
import { CabRadio } from './radio.js';
import { DeskPhone } from './deskphone.js';
import { Emergency } from './emergency.js';
import { numberOf, padZone } from './numbers.js';
import { unlockAudio } from './tones.js';
import { Archive } from './archive.js';
import { Listen } from './listen.js';
import { openBook, refreshBook } from './book.js';
import { mountPad } from './pad.js';
import { loadPlans } from './timetable.js';
import { mountDflPanel } from './dflpanel.js';
import { mountSupPanel, zoneText, logCsv } from './suppanel.js';
import { VERSION, watchForUpdates, wantsAutostart } from './update.js';

const $ = (s) => document.querySelector(s);
const plansLoaded = loadPlans(); // køreplaner fra data/*.csv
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
  const r = $('input[name=role]:checked').value;
  const lkf = r === 'LKF';
  $('#evu-row').hidden = !(lkf || r === 'SUP');
  $('#zone-row').hidden = lkf || r === 'SUP'; // LKF vælger zone i radioen, supervisor er ikke i nogen zone
  $('#zone').disabled = lkf || r === 'SUP'; // a hidden invalid field would block Start without any message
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
  const me = { id: crypto.randomUUID(), role, name: cfg.name || role, zone: role === 'SUP' ? null : cfg.zone, joined, rec: true, tt: role === 'SUP' && (() => { try { return localStorage.getItem('gsmr-tt') === '1'; } catch { return false; } })(), sup: role === 'SUP' && autostart && (() => { try { return sessionStorage.getItem('gsmr-sup-ok') === '1'; } catch { return false; } })(), canDir: typeof window.showDirectoryPicker === 'function', store: (() => { try { return localStorage.getItem('gsmr-store') || 'download'; } catch { return 'download'; } })(), gclient: (() => { try { return localStorage.getItem('gsmr-gclient') || ''; } catch { return ''; } })(), gscript: (() => { try { return localStorage.getItem('gsmr-gscript') || ''; } catch { return ''; } })() };
  if (role !== 'DFL') { // LKF og supervisor (som har radioen) har radionummer og togdata
    // Gem IKKE seneste tognummer: kun ved en automatisk opdatering af siden (samme fane) bevares togdata.
    let t = {}; try { localStorage.removeItem(TRAIN_KEY); if (autostart) t = JSON.parse(sessionStorage.getItem(TRAIN_KEY)) ?? {}; } catch {} // kun ved automatisk opdatering bevares tog; almindelig genindlæsning sletter
    Object.assign(me, { num: radioNumber(), train: t.train ?? '', fc: t.fc ?? '01', registered: autostart && !!t.registered, evu: cfg.evu });
  }
  const net = new Net(cfg.code, me);
  await net.start();
  phone = new Phone(net, () => ({ number: numberOf(me), role: me.role, name: me.name, train: me.train, zone: me.zone ?? undefined }), { testTone, forceRelay: params.has('forcerelay') });

  $('#setup').hidden = true;
  $('#app').hidden = false;
  // Full-screen app: the radio/phone fills the window; info behind the ☰ button.
  document.body.classList.add('running', role.toLowerCase());
  if (role === 'DFL') { // køreplansbogen er altid fremme for DFL, men tom når køreplaner er slået fra
    const ttOn = () => net.list().some((p) => p.role === 'SUP' && p.tt);
    openBook(ttOn(), true);
    plansLoaded.then(() => refreshBook(ttOn()));
    net.addEventListener('peers', () => refreshBook(ttOn()));
    mountDflPanel({ net, me, put: (n, t) => archive.putText(n, t) });
  }
  if (role === 'LKF') mountPad();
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
  const who = () => { $('#who').textContent = role === 'SUP' ? `${role} · ${me.name} · alle zoner` : `${role} · ${me.name} · zone ${me.zone}`; };
  who();
  const emergency = new Emergency(net, phone, me, { testTone, forceRelay: params.has('forcerelay') });
  const archive = new Archive(net, me);
  const listen = new Listen(net, me, phone, emergency);
  listen.addEventListener('supend', () => { try { ui?.flash ? ui.flash('Afbrudt af supervisor', 4000) : ui?.toast?.('Afbrudt af supervisor'); } catch {} });
  for (const x of [phone, emergency]) { x.recEnabled = () => archive.enabled; x.onRecording = (b, m, ext) => archive.submit(b, m, ext); }
  const esc = (t) => String(t).replace(/[<&>]/g, (c) => ({ '<': '&lt;', '&': '&amp;', '>': '&gt;' }[c]));
  // "Opkald optages" vises kun mens et opkald (eller nødopkald) er i gang og optagelse er tændt.
  const updBanner = () => { $('#rec-banner').hidden = !(archive.enabled && (phone.state === 'active' || phone.heldCall || emergency.active)); };
  phone.addEventListener('state', updBanner);
  emergency.addEventListener('state', updBanner);
  const connectGd = async () => {
    const id = ($('#rec-client')?.value || archive.target().gclient || archive.clientId || (() => { try { return localStorage.getItem('gsmr-gclient'); } catch { return ''; } })() || '').trim();
    if (!id) return alert('Skriv Google klient-ID først (☰ → Online drev).');
    try { await archive.connectDrive(id); archive.driveError = null; renderRec(); archive.flush(); } catch (err) { alert('Kunne ikke forbinde Google Drev: ' + (err.message ?? err)); }
  };
  $('#drive-banner').addEventListener('click', connectGd);
  setInterval(() => { $('#drive-banner').hidden = !archive.needsDrive; if (DEFAULT_SCRIPT && document.querySelector('.info.open') && document.activeElement?.id !== 'rec-test') renderRec(); }, 5000);
  let testMsg = '';
  const renderRec = () => {
    updBanner();
    $('#drive-banner').hidden = !archive.needsDrive;
    if (['rec-to', 'rec-script', 'rec-client'].includes(document.activeElement?.id)) return; // ikke tegn om mens man vælger/skriver
    const t = archive.target();
    const h = archive.host();
    const chief = h.id === me.id; // første i gruppen bestemmer
    const all = [me, ...net.list()];
    const m = archive.mode;
    const gurl = t.gscript || '';
    const gid = t.gclient || '';
    const names = { download: 'Downloads', folder: 'Mine filer (mappe på computer)', drive: 'Google Drev (Google-login)', script: 'Google Drev (script)' };
    let html = '';
    if (DEFAULT_SCRIPT) {
      const ls = archive.lastSent, hm = (t) => new Date(t).toLocaleTimeString('da-DK', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      $('#rec').innerHTML = 'Alle optagelser sendes automatisk til et fast Google Drev, hele tiden. Intet at vælge.'
        + `<br><b>Drev-status</b><br>Optagelser sendt: ${archive.saved}${archive.queue.length ? ` · ${archive.queue.length} venter` : ''}`
        + (archive.driveError ? `<br><b style="color:#c00">Fejl: ${esc(archive.driveError)}</b>` : '')
        + `<br>Seneste filupload: ${ls ? `${esc(ls.name)} kl. ${hm(ls.t)} – ${ls.ok ? 'afsendt' : 'FEJLEDE (' + esc(ls.err) + ')'}` : 'ingen endnu'}`
        + `<br><button id="rec-test" class="link">Send testfil til Drev</button><span id="rec-test-res">${testMsg}</span>`
        + `<br><small>Afsendt betyder, at siden har sendt filen. Drev svarer ikke tilbage, så tjek mappen for at se den.</small>`;
      $('#rec-test').onclick = async () => {
        const r = $('#rec-test-res'); testMsg = ' sender…'; r.textContent = testMsg;
        const name = 'test-' + new Date().toISOString().slice(11, 19).replace(/:/g, '') + '.txt';
        const ok = await archive.putText(name, 'Testfil fra GSM-R ' + new Date().toLocaleString('da-DK'));
        testMsg = ok ? ` ${esc(name)} er sendt. Kig i sessionens mappe på Drev om lidt.` : ' kunne ikke sendes – tjek internetforbindelsen.';
        r.innerHTML = testMsg;
      };
      return;
    }
    if (chief) {
      const opts = all.map((p) => `<option value="${esc(p.id)}" ${p.id === t.id ? 'selected' : ''}>${esc(p.name)} (${esc(p.role)})${p.id === me.id ? ' – dig' : ''}</option>`).join('');
      html += `<b>Du bestemmer optagelserne</b><br><label><input type="checkbox" id="rec-on" ${me.rec ? 'checked' : ''}> Optag opkald</label>`
        + `<br><label>Send lydfiler til<br><select id="rec-to">${opts}</select></label><br>`;
    } else {
      html += `Optagelser: ${archive.enabled ? 'tændt' : 'slukket'}. Sendes til <b>${archive.isTarget ? 'dig' : esc(t.name)}</b>, gemmes som <b>${names[m] ?? m}</b><br>`;
    }
    if (archive.isTarget) { // modtageren vælger selv hvor filerne gemmes
      const folderOk = !!archive.canPickDir;
      const radio = (v, label, off) => `<label><input type="radio" name="rec-store" value="${v}" ${m === v ? 'checked' : ''} ${off ? 'disabled' : ''}> ${label}</label><br>`;
      html += '<b>' + (chief ? 'Gem lydfiler som:' : 'Du modtager alle optagelser – gem dem som:') + '</b><br>'
        + radio('download', 'Downloads')
        + radio('folder', folderOk ? 'Mine filer – mappe på computeren' : 'Mine filer (browseren kan ikke – brug Chrome/Edge på pc)', !folderOk)
        + radio('drive', 'Online drev – Google Drev med Google-login (klient-ID)')
        + radio('script', 'Online drev – Google Drev via script (ingen login)')
        + (m === 'drive' ? `<label>Google klient-ID<br><input id="rec-client" value="${esc(gid)}" placeholder="…apps.googleusercontent.com"></label><br>` : '')
        + (m === 'script' ? `<label>Link til Drev-script<br><input id="rec-script" value="${esc(gurl)}" placeholder="https://script.google.com/macros/s/…/exec"></label> <button id="rec-test" class="link">Send testfil</button><br>` : '');
      if (m === 'folder') html += archive.canPickDir
        ? `<button id="rec-dir" class="link">${archive.dir ? 'Skift mappe' : 'Vælg mappe'}</button> ${archive.dir ? '✓' : '(indtil da gemmes som download)'}<br>`
        : 'Din browser kan ikke vælge mappe – gemmer som download.<br>';
      if (m === 'drive') {
        if (archive.driveOn) html += `Google Drev forbundet (mappen "GSM-R optagelser")${archive.driveError ? `<br><b>Fejl (${esc(archive.driveError)}) – gemmer som download.</b>` : ''}<br><button id="rec-gd" class="link">Forbind igen</button><br>`;
        else html += `<button id="rec-gd" class="link">Forbind Google Drev</button> (indtil da gemmes som download)<br>`;
      }
      if (m === 'script') html += (gurl ? 'Google Drev er sat op.' : 'Ingen link indsat endnu.') + (archive.driveError ? `<br><b>Fejl: ${esc(archive.driveError)}</b>` : '') + '<br>';
      html += `Gemt: ${archive.saved} fil(er)`;
    }
    if (archive.queue.length) html += `<br>${archive.queue.length} venter på at blive sendt – hold siden åben`;
    $('#rec').innerHTML = html;
    document.querySelectorAll('input[name=rec-store]').forEach((r) => r.addEventListener('change', () => {
      archive.setMode(r.value);
      if (r.value === 'folder' && archive.isTarget && archive.canPickDir && !archive.dir) archive.pickDir().catch(() => {});
    }));
    $('#rec-on')?.addEventListener('change', (e) => archive.setEnabled(e.target.checked));
    $('#rec-to')?.addEventListener('change', (e) => { archive.setRecipient(e.target.value); e.target.blur(); renderRec(); });
    $('#rec-client')?.addEventListener('change', (e) => {
      const v = e.target.value.trim();
      try { localStorage.setItem('gsmr-gclient', v); } catch {}
      net.setMe({ gclient: v });
    });
    $('#rec-gd')?.addEventListener('click', connectGd);
    $('#rec-script')?.addEventListener('change', (e) => {
      const v = e.target.value.trim();
      try { localStorage.setItem('gsmr-gscript', v); } catch {}
      net.setMe({ gscript: v });
    });
    $('#rec-test')?.addEventListener('click', async () => {
      if (!archive.scriptUrl) return alert('Indsæt linket til Drev-scriptet først.');
      try { await archive.postToDrive(new Blob(['Testfil fra GSM-R'], { type: 'text/plain' }), 'test-' + Date.now() + '.txt'); alert('Testfil sendt. Tjek mappen "GSM-R optagelser" i Google Drev.'); }
      catch (err) { alert('Kunne ikke sende: ' + (err.message ?? err)); }
    });
    $('#rec-dir')?.addEventListener('click', () => archive.pickDir().catch(() => {}));
  };
  archive.addEventListener('change', renderRec);
  net.addEventListener('peers', renderRec);
  renderRec();
  let ui;
  if (role === 'SUP') {
    // Supervisor: radio og telefon i hver sin rude; skifteknapper øverst. Kun den viste rude ringer og reagerer på taster.
    $('#device').innerHTML = '<div id="dev-radio" class="sup-pane"></div><div id="dev-phone" class="sup-pane" hidden></div>';
    ui = new CabRadio($('#dev-radio'), { net, phone, me, emergency, sup: listen });
    const dfl = new DeskPhone($('#dev-phone'), { net, phone, me, emergency, sup: listen });
    const bar = $('#sup-bar'); bar.hidden = false;
    const supPanel = mountSupPanel({ net, listen });
    // opkaldslog og zoneoversigt gemmes løbende på Drev (i sessionens mappe)
    let lastLog = '', lastZone = '';
    setInterval(() => { const z = zoneText(net, listen).split('\n').slice(2).join('\n'), c = logCsv(listen); if (c !== lastLog) { lastLog = c; archive.putText('opkaldslog.csv', c); } if (z !== lastZone) { lastZone = z; archive.putText('zoneoversigt.txt', zoneText(net, listen)); } }, 20000);
    let view = 'radio';
    const setView = (v) => {
      view = v;
      $('#dev-radio').hidden = view !== 'radio'; $('#dev-phone').hidden = view !== 'phone';
      document.body.classList.toggle('lkf', view === 'radio'); document.body.classList.toggle('dfl', view === 'phone');
      draw();
    };
    const draw = () => {
      const cur = listen.listening;
      bar.innerHTML = `<button data-v="radio" class="${view === 'radio' ? 'on' : ''}">GSM-R</button><button data-v="phone" class="${view === 'phone' ? 'on' : ''}">Telefon</button><button data-v="tt" class="${me.tt ? 'on' : ''}" title="Køreplaner til alle LKF og DFL">Køreplaner: ${me.tt ? 'til' : 'fra'}</button><button data-v="log">Opkaldslog</button><button data-v="zones">Zoner</button><button data-v="nod" class="${listen.autoNod ? 'on' : ''}" title="Tag nødopkald automatisk">Auto nød: ${listen.autoNod ? 'til' : 'fra'}</button>`
        + (cur ? `<span class="sup-chip ${cur.state === 'failed' ? 'bad' : ''}">🎧 ${cur.state === 'listening' ? 'Lytter med' : cur.state === 'failed' ? 'Kunne ikke forbinde' : 'Forbinder…'}: ${esc(cur.info.a)} → ${esc(cur.info.b)} ${cur.state === 'listening' && cur.mic ? `<button data-v="talk" class="${cur.talking ? 'on' : ''}">${cur.talking ? '🎤 Taler – stop' : '🎤 Bryd ind'}</button>` : ''}<button data-v="kill">✕ Afbryd opkald</button>${listen.pending() ? `<button data-v="next">▶ ${1 + (listen.pending().more ?? 0)} venter – tag næste</button>` : ''}<button data-v="stop">■ Stop</button></span>` : '');
      bar.querySelectorAll('button').forEach((b) => b.onclick = () => {
        if (b.dataset.v === 'tt') { net.setMe({ tt: !me.tt }); try { localStorage.setItem('gsmr-tt', me.tt ? '1' : '0'); } catch {} return draw(); }
        if (b.dataset.v === 'log' || b.dataset.v === 'zones') return supPanel.open(b.dataset.v);
        if (b.dataset.v === 'next') return listen.accept();
        if (b.dataset.v === 'nod') return listen.setAutoNod(!listen.autoNod);
        if (b.dataset.v === 'stop') return listen.stop();
        if (b.dataset.v === 'talk') return listen.talk();
        if (b.dataset.v === 'kill') return listen.endCall(listen.listening?.id);
        setView(b.dataset.v);
      });
    };
    document.body.classList.add('lkf');
    listen.addEventListener('change', draw);
    draw();
    // Nyt opkald et sted: besked i både radio og telefon (selve lyt-med-valget ligger under Zone-tasten og i fanen "Lyt med").
    listen.addEventListener('newcall', (e) => {
      const c = e.detail;
      // opkaldet ringer ind både på radioen og telefonen (den der vises)
    });
  } else {
    ui = role === 'LKF' ? new CabRadio($('#device'), { net, phone, me, emergency }) : new DeskPhone($('#device'), { net, phone, me, emergency });
  }
  listen.addEventListener('barge', (e) => { const t = e.detail ? 'Supervisor taler' : 'Supervisor stille'; ui.flash ? ui.flash(t, 3000) : ui.toast?.(t); });
  ui.onZone = () => { save({ ...load(), lkfZone: me.zone }); who(); };
  if (role !== 'DFL') {
    const setMe = net.setMe.bind(net);
    net.setMe = (patch) => { setMe(patch); try { sessionStorage.setItem(TRAIN_KEY, JSON.stringify({ train: me.train, fc: me.fc, registered: me.registered })); } catch {} };
  }

  net.addEventListener('message', (e) => { if (e.detail.type === 'force-dereg' && ui.forcedOff) ui.forcedOff(); });
  const peers = () => {
    const l = net.list();
    $('#peers').innerHTML = l.length ? l.map((p) => `<li>${p.role} ${p.name.replace(/</g, '&lt;')} ${p.role === 'SUP' ? '' : ' · zone ' + p.zone}${numberOf(p) ? ' · ' + numberOf(p) : ''}</li>`).join('') : '<li>Ingen andre online endnu</li>';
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
  window.gsmr = { net, phone, ui, emergency, archive, listen }; // for debugging in the console
});

watchForUpdates(() => !!phone && (phone.state !== 'idle' || !!window.gsmr?.archive?.queue.length), () => !!phone);
if (autostart) $('#setup').requestSubmit();
