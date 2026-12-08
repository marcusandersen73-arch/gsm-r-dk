// Simple generated tones (no sound files). Not taken from a source recording.
let ac;
const ctx = () => (ac ??= new AudioContext());

// Hovedlydstyrke for alle toner og tastelyde (0..1). Radioens ▲▼ sætter den.
let master = 1;
export const setMasterVolume = (v) => { master = v; };

export function unlockAudio() { ctx().resume?.(); }
// Efter en automatisk genindlæsning (opdatering) er lyden låst af browseren, til man rører skærmen: lås op ved første tryk/tast.
if (typeof window !== 'undefined') for (const ev of ['pointerdown', 'touchstart', 'keydown', 'click']) window.addEventListener(ev, () => { try { unlockAudio(); } catch {} }, { capture: true, passive: true });

export function beep(freq = 880, ms = 120, vol = 0.15, at = 0) {
  const a = ctx();
  const play = () => {
    const o = a.createOscillator(); const g = a.createGain();
    o.frequency.value = freq;
    const v = vol * master * 2.5, t = a.currentTime + at / 1000, d = ms / 1000, r = Math.min(0.012, d / 3);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.setValueAtTime(v, t + d - r); g.gain.linearRampToValueAtTime(0, t + d); // ingen klik
    o.connect(g).connect(a.destination);
    o.start(t); o.stop(t + d + 0.01);
  };
  // Lyd-konteksten kan være 'suspended' eller 'interrupted' (iOS, efter opkald/mikrofon): vent til den kører, ellers hører man intet.
  if (a.state !== 'running') { try { Promise.resolve(a.resume()).then(play, play); } catch { play(); } } else play();
}

export const keyClick = () => beep(1200, 25, 0.06);
export const warnTone = () => { beep(400, 150, 0.15); beep(300, 200, 0.15, 170); };

// Repeating tone pattern until stopped. Returns a stop function.
export function repeat(fn, every) {
  fn();
  const t = setInterval(fn, every);
  return () => clearInterval(t);
}

// Ringback while dialling: heard every 5 s (BR 101 manual p.205).
export const ringback = () => repeat(() => beep(425, 1000, 0.1), 5000);

// Ringetone når man ringer op (målt på brugerens video): tre stigende toner 1297, 1633 og 1943 Hz,
// ca. 0,9 s i alt, derefter ca. 3 s stilhed – gentages til man lægger på. Returnerer en stop-funktion.
export const ringbackCall = () => repeat(() => {
  beep(1297, 300, 0.1, 0);
  beep(1633, 285, 0.04, 310);
  beep(1943, 300, 0.062, 600);
}, 3900);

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
export const ringing = () => repeat(() => { for (let i = 0; i < 6; i++) beep(i % 2 ? 1000 : 800, 90, 0.15, i * 100); }, 2000);
