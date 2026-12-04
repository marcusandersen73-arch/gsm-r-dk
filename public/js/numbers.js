// EIRENE numbers (EIRENE SRS 16.1.0 §9; BR 101 manual p.209–211).
//   LKF: 2 + train number (5–8 digits) + function code (01 = Tf1)   e.g. 2 00373 01
//   DFL: 7 + location number (5 digits, here: the zone) + 02 (secondary controller)
//   1300: short code "route to most appropriate secondary controller" -> DFL of the caller's zone.

export const pad5 = (n) => String(n).replace(/\D/g, '').padStart(5, '0');
// Zones are 2 digits (user's choice); as EIRENE location number they are padded to 5 digits.
export const padZone = (n) => String(n).replace(/\D/g, '').slice(-2).padStart(2, '0');

// LKF: the 3-digit radio number they chose; with a registered train also 2 + train number + FC.
export function lkfNumber(p) {
  if (!p.registered || !p.train) return p.num ?? null;
  return '2' + p.train + p.fc;
}

export function dflNumber(p) { return '7' + pad5(padZone(p.zone)) + '02'; }

export function numberOf(p) { return p.role === 'DFL' ? dflNumber(p) : lkfNumber(p); }

// Resolve a dialled number to a peer. `me` is the caller (its zone is used for short codes).
export function resolve(dial, me, peers) {
  const d = String(dial).replace(/\D/g, '');
  if (/^13\d\d$/.test(d)) return peers.find((p) => p.role === 'DFL' && padZone(p.zone) === padZone(me.zone)) ?? null;
  const exact = peers.find((p) => numberOf(p) === d || (p.role === 'LKF' && p.num === d));
  if (exact) return exact;
  // Zone (2 cifre) + tognummer, fx 0123 = zone 01, tog 23 – virker på tværs af zoner
  if (d.length >= 3) {
    const tn = d.slice(2).replace(/^0+/, '');
    const hit = tn && peers.find((p) => p.role === 'LKF' && p.train && padZone(p.zone) === d.slice(0, 2) && String(p.train).replace(/^0+/, '') === tn);
    if (hit) return hit;
  }
  // Man kan også taste bare tognummeret (fx 23, uanset foranstillede nuller)
  const t = d.replace(/^0+/, '');
  return t ? peers.find((p) => p.role === 'LKF' && p.train && String(p.train).replace(/^0+/, '') === t) ?? null : null;
}
