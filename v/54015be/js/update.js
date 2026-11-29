// Self-update for the online version: the published scripts live in v/<version>/js/,
// and version.json names the newest version. When a newer one appears, the page reloads
// itself (only when no call is going on) and starts again with the same settings.

const m = /\/v\/([^/]+)\/js\//.exec(import.meta.url);
// Not in v/<version>/ on the website = an old cached index.html: update straight away.
export const VERSION = m ? m[1] : location.hostname.endsWith('github.io') ? 'gammel' : 'dev';
const AUTOSTART = 'gsmr-autostart';

export function wantsAutostart() {
  try { const a = sessionStorage.getItem(AUTOSTART); sessionStorage.removeItem(AUTOSTART); return a === '1'; } catch { return false; }
}

// isBusy(): true while a call is ringing or active; running(): true when the radio/phone is shown
export function watchForUpdates(isBusy, running) {
  if (VERSION === 'dev') return; // local copy – nothing to update
  const check = async () => {
    try {
      const r = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
      const { v } = await r.json();
      if (!v || v === VERSION || isBusy()) return;
      try { if (running()) sessionStorage.setItem(AUTOSTART, '1'); } catch {}
      const q = new URLSearchParams(location.search);
      q.set('v', v); // new URL so no cached copy of index.html is used
      location.replace(`${location.pathname}?${q}`);
    } catch {}
  };
  setInterval(check, 60000);
  setTimeout(check, VERSION === 'gammel' ? 0 : 5000);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
}
