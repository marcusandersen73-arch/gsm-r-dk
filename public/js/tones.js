// Simple generated tones (no sound files). Not taken from a source recording.
let ac;
const ctx = () => (ac ??= new AudioContext());

// Hovedlydstyrke for alle toner og tastelyde (0..1). Radioens ▲▼ sætter den.
let master = 1;
const loops = new Set();
export const setMasterVolume = (v) => { master = v; for (const a of loops) a.volume = Math.min(1, master / 1.5); };

export function unlockAudio() { ctx().resume?.(); }
// Efter en automatisk genindlæsning (opdatering) er lyden låst af browseren, til man rører skærmen: lås op ved første tryk/tast.
if (typeof window !== 'undefined') for (const ev of ['pointerdown', 'touchstart', 'keydown', 'click']) window.addEventListener(ev, () => { try { unlockAudio(); } catch {} }, { capture: true, passive: true });

export function beep(freq = 880, ms = 120, vol = 0.15, at = 0) {
  if (ac && ac.state === 'closed') ac = undefined;
  const a = ctx();
  if (a.state !== 'running') a.resume?.().catch?.(() => {});
  const o = a.createOscillator(); const g = a.createGain();
  o.frequency.value = freq;
  const v = vol * master * 2.5, t = a.currentTime + at / 1000, d = ms / 1000, r = Math.min(0.012, d / 3);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.setValueAtTime(v, t + d - r); g.gain.linearRampToValueAtTime(0, t + d); // ingen klik
  o.connect(g).connect(a.destination);
  o.start(t); o.stop(t + d + 0.01);
}

export const keyClick = () => beep(1200, 25, 0.06);
export const warnTone = () => { beep(400, 150, 0.15); beep(300, 200, 0.15, 170); };

// Repeating tone pattern until stopped. Returns a stop function.
export function repeat(fn, every) {
  fn();
  const t = setInterval(fn, every);
  return () => clearInterval(t);
}


// Gentagne ringetoner afspilles som en færdig lydfil (WAV i hukommelsen) i et almindeligt lydelement – uafhængigt af WebAudio-konteksten.
// segs: [[Hz, startMs, længdeMs, styrke]], period: hele mønsterets længde i ms (stilhed til sidst). Returnerer en stop-funktion.
const wavCache = new Map();
function patternUrl(key, segs, period) {
  if (wavCache.has(key)) return wavCache.get(key);
  const sr = 8000, n = Math.round(period * sr / 1000), pcm = new Int16Array(n);
  for (const [f, st, len, vol] of segs) {
    const s0 = Math.round(st * sr / 1000), s1 = Math.min(n, s0 + Math.round(len * sr / 1000)), fade = Math.round(0.008 * sr);
    for (let i = s0; i < s1; i++) {
      const env = Math.min(1, (i - s0) / fade, (s1 - i) / fade);
      pcm[i] += Math.round(Math.sin(2 * Math.PI * f * (i - s0) / sr) * env * Math.min(1, vol * 2.5 * 1.5) * 32767);
    }
  }
  const b = new ArrayBuffer(44 + n * 2), v = new DataView(b), w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  new Int16Array(b, 44).set(pcm);
  const url = URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
  wavCache.set(key, url); return url;
}
function loopPattern(key, segs, period) {
  const a = new Audio(patternUrl(key, segs, period));
  a.loop = true; a.volume = Math.min(1, master / 1.5); loops.add(a);
  // Hvis browseren afviser afspilning (ingen berøring siden siden blev indlæst), prøv igen hele tiden og ved første tryk/tast.
  const go = () => { if (loops.has(a) && a.paused) a.play().catch(() => {}); };
  go();
  const retry = setInterval(go, 400);
  const evs = ['pointerdown', 'touchstart', 'keydown', 'click'];
  for (const ev of evs) window.addEventListener(ev, go, { capture: true, passive: true });
  return () => { clearInterval(retry); for (const ev of evs) window.removeEventListener(ev, go, { capture: true }); loops.delete(a); a.pause(); a.removeAttribute('src'); a.load?.(); };
}

// Ringback while dialling: heard every 5 s (BR 101 manual p.205).
export const ringback = () => loopPattern('rb', [[425, 0, 1000, 0.1]], 5000);

// Ringetone når man ringer op (målt på brugerens video): tre stigende toner 1297, 1633 og 1943 Hz,
// ca. 0,9 s i alt, derefter ca. 3 s stilhed – gentages til man lægger på. Returnerer en stop-funktion.
export const ringbackCall = () => loopPattern('rbc', [[1297, 0, 300, 0.1], [1633, 310, 285, 0.04], [1943, 600, 300, 0.062]], 3900);

// LKF calling DFL: the user's own recording (sounds/ringback-lkf.wav), looped until answered.
// Path is relative to the page, so it works both locally and on the website.
export function ringbackLkf(volume = 1) {
  const a = new Audio('sounds/ringback-lkf.wav');
  a.loop = true;
  a.volume = volume;
  a.play().catch(() => {});
  return () => { a.pause(); a.src = ''; };
}
// Incoming ring.
export const ringing = () => loopPattern('ring', [0, 1, 2, 3, 4, 5].map((i) => [i % 2 ? 1000 : 800, i * 100, 90, 0.15]), 2000);
