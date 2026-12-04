// Supervisor-kode. Bemærk: siden kører i brugerens egen browser, så koden holder kun almindelige brugere ude –
// den er ikke sikker mod en der kan læse og ændre programmet. Kun et fingeraftryk (hash) af koden ligger i koden.
const HASH = 'd190a46ffe29552f20b72468b01a5427b000722daa992d2571e74fba274518ac';

export async function checkSupCode(input) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('gsmr-sup/v1:' + String(input).trim()));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('') === HASH;
}
