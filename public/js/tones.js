// Simple generated tones (no sound files). Not taken from a source recording.
let ac;
const ctx = () => (ac ??= new AudioContext());

export function unlockAudio() { ctx().resume?.(); }

export function beep(freq = 880, ms = 120, vol = 0.15, at = 0) {
  const a = ctx();
  const o = a.createOscillator(); const g = a.createGain();
  o.frequency.value = freq; g.gain.value = vol;
  o.connect(g).connect(a.destination);
  const t = a.currentTime + at / 1000;
  o.start(t); o.stop(t + ms / 1000);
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
// Incoming ring.
export const ringing = () => repeat(() => { for (let i = 0; i < 6; i++) beep(i % 2 ? 1000 : 800, 90, 0.15, i * 100); }, 2000);
