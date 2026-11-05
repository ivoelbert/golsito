/* loud.js — players see loudness in WATTS (linear, so it grows absurdly); dB stays as the internal math.
   +3 dB = 2× the watts, +10 dB = 10× the watts. The stock CD-2000 maxed out (120 dB) is 200 W ("4×50 W"). */
export const REF_DB = 120, REF_W = 200;
export const toWatts = (db) => (db > 0 ? REF_W * 10 ** ((db - REF_DB) / 10) : 0);
export const toDb = (w) => (w > 0 ? REF_DB + 10 * Math.log10(w / REF_W) : 0);

// inverse square: what a listener d meters away gets (full power within 7 m). Twice as far = a quarter of the watts.
export const NEAR = 7;
export const atDistance = (w, d) => w * Math.min(1, (NEAR / Math.max(d, 0.01)) ** 2);

// 2 significant figures: 5, 13, 130, 1300, 13000
export const nice = (x) => { if (!(x > 0)) return 0; const p = 10 ** (Math.floor(Math.log10(x)) - 1); return Math.round(x / p) * p; };
// money: multiples of $5 below $100, then 2 significant figures
export const niceMoney = (x) => (x < 100 ? Math.max(5, Math.round(x / 5) * 5) : nice(x));
export const money = (n) => '$' + Math.round(n).toLocaleString('en-US');

// "5 W", "48 W", "1.3 kW", "35 kW", "4.5 MW" (sig = significant figures)
const UNITS = ['W', 'kW', 'MW', 'GW', 'TW', 'PW'];
export function fmtW(w, sig = 2) {
  if (!(w >= 0.05)) return '0 W';
  let i = 0; const top = 1000 - 0.5 * 10 ** (3 - sig);
  while (w >= top && i < UNITS.length - 1) { w /= 1000; i++; }
  const dec = w < 1 ? 1 : Math.max(0, sig - 1 - Math.floor(Math.log10(w)));
  let s = w.toFixed(dec); if (sig <= 2) s = s.replace(/\.0$/, '');
  return s + ' ' + UNITS[i];
}
