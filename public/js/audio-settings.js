// Lydindstillinger: valg af mikrofon (input) og højttaler (output) m.m. Gemmes i denne browser.
// Skal importeres FØR andre moduler opretter lyd, så alle afspilninger følger det valgte output.
const KEY = 'gsmr-audio';
const DEF = { mic: '', out: '', ec: true, ns: true, agc: true, keys: true };
export const prefs = () => { try { return { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...DEF }; } };
const save = (p) => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch {} };

// ---- Output: alle lydelementer og lydkontekster sendes til den valgte højttaler ----
const live = new Set();
const sink = (x) => { const id = prefs().out; if (x.setSinkId) { try { x.setSinkId(id || '').catch?.(() => {}); } catch {} } };
const track = (x) => { if (!live.has(x)) { live.add(x); if (prefs().out) sink(x); } };
const origPlay = HTMLMediaElement.prototype.play;
HTMLMediaElement.prototype.play = function (...a) { track(this); return origPlay.apply(this, a); };
const NativeAC = window.AudioContext;
if (NativeAC) {
  window.AudioContext = class extends NativeAC { constructor(...a) { super(...a); track(this); } };
}
export const canPickOutput = () => 'setSinkId' in HTMLMediaElement.prototype;
export function applyOutput() { for (const x of live) sink(x); }

// ---- Input: mikrofonen ----
export function micConstraints() {
  const p = prefs();
  return { audio: { ...(p.mic ? { deviceId: { exact: p.mic } } : {}), echoCancellation: p.ec, noiseSuppression: p.ns, autoGainControl: p.agc } };
}

// ---- Panel ----
export function mountAudioSettings(el, { getMic, resetMic, beep }) {
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let meter = null;
  const stopMeter = () => { meter?.stop(); meter = null; };
  async function render() {
    const p = prefs();
    let devs = []; try { devs = await navigator.mediaDevices.enumerateDevices(); } catch {}
    const labelled = devs.some((d) => d.label);
    const opts = (kind, cur) => `<option value="">Standard</option>` + devs.filter((d) => d.kind === kind && d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications')
      .map((d, i) => `<option value="${esc(d.deviceId)}" ${d.deviceId === cur ? 'selected' : ''}>${esc(d.label || (kind === 'audioinput' ? 'Mikrofon ' : 'Højttaler ') + (i + 1))}</option>`).join('');
    el.innerHTML = `<div class="aset"><b>Lyd</b>
      <label>Mikrofon (input)<select data-k="mic">${opts('audioinput', p.mic)}</select></label>
      <label>Højttaler (output)${canPickOutput() ? `<select data-k="out">${opts('audiooutput', p.out)}</select>` : '<small>Din browser kan ikke vælge højttaler – brug enhedens egen lydindstilling.</small>'}</label>
      ${labelled ? '' : '<button data-a="perm">Giv adgang til mikrofon (for at se enhedernes navne)</button>'}
      <div class="aset-btns"><button data-a="spk">Test højttaler</button><button data-a="mic">Test mikrofon</button></div>
      <div class="aset-meter"><i></i></div>
      <label class="chk"><input type="checkbox" data-k="ec" ${p.ec ? 'checked' : ''}> Ekkodæmpning</label>
      <label class="chk"><input type="checkbox" data-k="ns" ${p.ns ? 'checked' : ''}> Støjreduktion</label>
      <label class="chk"><input type="checkbox" data-k="agc" ${p.agc ? 'checked' : ''}> Automatisk mikrofonstyrke</label>
      <label class="chk"><input type="checkbox" data-k="keys" ${p.keys ? 'checked' : ''}> Tastelyde</label>
      <small>Ny mikrofon bruges fra næste opkald.</small></div>`;
    el.querySelectorAll('[data-k]').forEach((c) => c.onchange = () => {
      const np = prefs(); np[c.dataset.k] = c.type === 'checkbox' ? c.checked : c.value; save(np);
      if (['mic', 'ec', 'ns', 'agc'].includes(c.dataset.k)) { stopMeter(); resetMic(); }
      if (c.dataset.k === 'out') applyOutput();
    });
    el.querySelectorAll('[data-a]').forEach((b) => b.onclick = async () => {
      const a = b.dataset.a;
      if (a === 'perm') { try { await getMic(); } catch {} render(); }
      if (a === 'spk') { applyOutput(); beep(660, 250, 0.15); beep(880, 250, 0.15, 280); }
      if (a === 'mic') await toggleMeter(b);
    });
  }
  async function toggleMeter(btn) {
    if (meter) { stopMeter(); btn.textContent = 'Test mikrofon'; return; }
    let stream; try { stream = await getMic(); } catch { btn.textContent = 'Ingen adgang til mikrofon'; return; }
    const ac = new AudioContext(), src = ac.createMediaStreamSource(stream), an = ac.createAnalyser(); an.fftSize = 512; src.connect(an);
    const buf = new Float32Array(an.fftSize), bar = el.querySelector('.aset-meter i');
    const iv = setInterval(() => { an.getFloatTimeDomainData(buf); let pk = 0; for (const x of buf) pk = Math.max(pk, Math.abs(x)); if (bar) bar.style.width = Math.min(100, pk * 160) + '%'; }, 50);
    meter = { stop() { clearInterval(iv); ac.close().catch(() => {}); if (bar) bar.style.width = '0'; } };
    btn.textContent = 'Stop test';
  }
  navigator.mediaDevices?.addEventListener?.('devicechange', () => { if (!meter) render(); });
  render();
}
