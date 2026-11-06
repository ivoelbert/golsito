/* parts.js — everything you can bolt into the car, where to buy it, and how much noise the result makes.
   Cabin parts (head unit, door speakers, rear deck, bass tube, roof horns) just add watts.
   The trunk is a grid (Diablo-style): subs, amps and batteries take up space, and the trunk only puts out
   the weakest of three things: what the subs can take, what the amps can push, what the electrics can feed.
   Opening the trunk (parked) doubles the trunk's output. */
import { fmtW } from './loud.js';

export const SHOPS = {
  woofer: { name: 'Woofer King', tag: 'Car audio · since 1998', color: '#6a84ff', hex: 0x6a84ff, // royal blue: cyan is the UI's own accent (a cyan shop didn't read as a hint) and orange sat too close to El Rayo's yellow
    hello: 'Head units, speakers, subs, amps. If it goes boom, we sell it.' },
  chapa: { name: 'Chapa y Bajo', tag: 'Trunk builds · exhausts', color: '#ff4fa3', hex: 0xff4fa3,
    hello: 'We cut, we weld, we carpet. Your back seat was holding you back anyway.' },
  rayo: { name: 'Baterías El Rayo', tag: 'Auto electric', color: '#ffd23a', hex: 0xffd23a,
    hello: 'Your amps are thirsty. We sell the juice.' },
  pirata: { name: 'Sonido Pirata', tag: 'Don\'t ask where it came from', color: '#9bff6a', hex: 0x9bff6a,
    hello: 'Psst. You want LOUD loud? Cash only. No refunds. No questions.' },
};

// slot: where it goes. Grid parts have a shape (w × h cells) and can be rotated.
const P = (id, o) => ({ id, ...o });
export const PARTS = Object.fromEntries([
  // head units (the stereo under the car)
  P('cd2000', { slot: 'head', shop: 'woofer', price: 0, watts: 200, name: 'Woofer King CD-2000', short: 'CD-2000', cleanVol: 30, maxVol: 40, eqs: ['FLAT', 'POP', 'ROCK', 'MEGA BASS'],
    face: 'cd', pmpo: '5000W PMPO', badge: 'MEGA BASS', blurb: 'The stock unit. "4×50 W". The box says 5000 W. The box lies.' }),
  P('mp3', { slot: 'head', shop: 'woofer', price: 550, watts: 500, name: 'Woofer King MP3-9000', short: 'MP3-9000', cleanVol: 32, maxVol: 50, eqs: ['FLAT', 'POP', 'ROCK', 'MEGA BASS', 'BAILANTA'],
    face: 'mp3', pmpo: '12000W PMPO', badge: 'USB', blurb: 'Red LCD, USB port, "BAILANTA" EQ. 4×125 W and a knob that goes to 50.' }),
  P('dsp', { slot: 'head', shop: 'pirata', price: 3000, watts: 900, name: 'Saturador DSP-666', short: 'DSP-666', cleanVol: 30, maxVol: 60, eqs: ['FLAT', 'MEGA BASS', 'BAILANTA', 'DESTRUCCIÓN'],
    face: 'dsp', pmpo: '99999W PMPO', badge: 'SATURADOR', blurb: 'Green LCD. No clean setting. The "DESTRUCCIÓN" EQ voids every warranty you have.' }),
  // cabin speakers
  P('doors', { slot: 'doors', shop: 'woofer', price: 200, watts: 150, rattle: 0.15, name: 'Turbo-Sound 6.5" door speakers', short: 'Door speakers', blurb: 'A pair of coaxials. Your door panels will start buzzing. That\'s the sound of progress.' }),
  P('deck', { slot: 'deck', shop: 'woofer', price: 400, watts: 350, rattle: 0.2, name: 'Bajo Profundo 6×9 rear deck', short: '6×9 rear deck', blurb: 'Two ovals on the parcel shelf, facing the rear window. Classic.' }),
  P('tube', { slot: 'tube', shop: 'woofer', price: 900, watts: 1500, rattle: 0.35, boom: 0.3, name: 'Tubo Loco 10" bass tube', short: 'Bass tube', blurb: 'A powered sub in a tube. Lives on the back seat. Wears the seatbelt.' }),
  // the trunk build (the grid): one size, the big one (smaller builds were just money you'd throw away later)
  P('hatch', { slot: 'trunk', shop: 'chapa', price: 2000, gw: 8, gh: 5, wall: 2, name: 'Full hatch build', short: 'Full hatch 8×5', blurb: 'The back seat goes in a dumpster and everything behind the front seats is speaker now. 8×5 slots. Open it (parked) for 2× trunk power.' }),
  // the exhaust: no watts, but cortes bang harder and crowds tip more for them (people.js)
  P('pipe', { slot: 'exhaust', shop: 'chapa', price: 1200, tipMul: 1.5, name: 'Escape Directo straight pipe', short: 'Straight pipe', blurb: 'Muffler delete and a fat chrome tip. Your cortes bang harder, spit bigger flames, and crowds tip 50% more for them.' }),
  // subs (grid)
  P('sub12', { slot: 'grid', kind: 'sub', shop: 'woofer', price: 800, subs: 2000, w: 2, h: 2, rattle: 0.3, boom: 0.4, name: 'Mr. Woofer 12"', short: '12" sub', blurb: 'Takes 2 kW. Needs an amp to push it and a battery to feed the amp.' }),
  P('sub15', { slot: 'grid', kind: 'sub', shop: 'woofer', price: 2000, subs: 6000, w: 3, h: 3, rattle: 0.25, boom: 0.7, name: 'Mr. Woofer 15"', short: '15" sub', blurb: 'Takes 6 kW. Your mirrors will never be adjusted correctly again.' }),
  P('sub18', { slot: 'grid', kind: 'sub', shop: 'woofer', price: 3000, subs: 20000, w: 4, h: 4, boom: 1, name: 'Mr. Woofer 18"', short: '18" sub', blurb: 'Takes 20 kW. A cone the size of a manhole cover.' }),
  P('sub21', { slot: 'grid', kind: 'sub', shop: 'pirata', price: 6000, subs: 40000, w: 4, h: 4, boom: 1.3, name: 'Terremoto 21"', short: '21" Terremoto', blurb: 'Takes 40 kW. Fell off a truck. The truck is still shaking.' }),
  // amps (grid)
  P('amp2k', { slot: 'grid', kind: 'amp', shop: 'woofer', price: 600, amps: 2000, w: 2, h: 1, name: 'Rayo 2000.1 amp', short: '2 kW amp', blurb: 'Pushes 2 kW into your subs. Gets hot enough to fry an egg.' }),
  P('amp5k', { slot: 'grid', kind: 'amp', shop: 'woofer', price: 1200, amps: 5000, w: 3, h: 1, name: 'Rayo 5000.1 amp', short: '5 kW amp', blurb: 'Pushes 5 kW. Blue LED included, as required by law.' }),
  P('amp20k', { slot: 'grid', kind: 'amp', shop: 'woofer', price: 2000, amps: 20000, w: 4, h: 1, name: 'Rayo 20K.1 amp', short: '20 kW amp', blurb: 'Pushes 20 kW. The fan sounds like a jet. You won\'t hear it.' }),
  P('amp40k', { slot: 'grid', kind: 'amp', shop: 'pirata', price: 5000, amps: 40000, w: 4, h: 1, name: 'Monstruo 40K.1 amp', short: '40 kW Monstruo', blurb: 'Pushes 40 kW. Hand-wound in a garage. Smells like burning.' }),
  // electrics (grid, except the alternator and the generator)
  P('cap', { slot: 'grid', kind: 'cap', shop: 'rayo', price: 250, elec: 1000, w: 1, h: 1, name: '1 Farad capacitor', short: 'Capacitor', blurb: '+1 kW of electrics in one slot. Has a little voltmeter on top.' }),
  P('bat100', { slot: 'grid', kind: 'bat', shop: 'rayo', price: 400, elec: 2000, w: 1, h: 2, name: 'El Rayo 100Ah battery', short: '100Ah battery', blurb: '+2 kW of electrics. Your amps need to eat.' }),
  P('agm', { slot: 'grid', kind: 'bat', shop: 'rayo', price: 800, elec: 5000, w: 1, h: 2, name: 'Red-top AGM battery', short: 'AGM battery', blurb: '+5 kW of electrics in the same space. Red, so it\'s faster.' }),
  P('lith', { slot: 'grid', kind: 'lith', shop: 'rayo', price: 1500, elec: 25000, w: 2, h: 2, name: 'Lithium bank', short: 'Lithium bank', blurb: '+25 kW of electrics. Do not puncture. Do not ask.' }),
  P('alt', { slot: 'alt', shop: 'rayo', price: 1200, elec: 4000, name: 'High-output alternator', short: 'HO alternator', blurb: '+4 kW of electrics. Lives under the hood, takes no trunk space.' }),
  P('gen', { slot: 'seat', shop: 'pirata', price: 5000, elec: 80000, name: 'Diesel generator', short: 'Generator', hum: 1, blurb: '+80 kW of electrics. Rides shotgun. Exhaust out the passenger window. Sell your batteries, fill the trunk with amps.' }),
  // the roof
  P('horns', { slot: 'roof', shop: 'pirata', price: 8000, watts: 50000, honk: 1, name: 'Roof PA horns', short: 'Roof horns', blurb: '+50 kW of stadium horns bolted to the roof. Self-powered. Heard from the next city.' }),
].map((p) => [p.id, p]));

export const SLOTS = ['head', 'doors', 'deck', 'tube', 'roof', 'seat', 'alt', 'exhaust', 'trunk'];
export const STOCK_ALT = 1000; // the stock alternator feeds 1 kW to the trunk
export const SELL_BACK = 0.5;

export function newBuild() { return { head: 'cd2000', doors: null, deck: null, tube: null, roof: null, seat: null, alt: null, exhaust: null, trunk: null, grid: [], bag: [], got: ['cd2000'] }; }
export function cleanBuild(b) {
  const n = { ...newBuild(), ...(b || {}) };
  n.grid = (n.grid || []).filter((it) => PARTS[it.id]); n.bag = (n.bag || []).filter((id) => PARTS[id]);
  if (!PARTS[n.head]) n.head = 'cd2000';
  if (n.trunk && !PARTS[n.trunk]) { n.trunk = 'hatch'; refit(n); } // old saves with the smaller trunk builds: on the house
  n.got = [...new Set([...(n.got || []), n.head, ...(n.trunk ? [n.trunk] : [])])].filter((id) => PARTS[id]);
  return n;
}

/* ---------- the trunk grid ---------- */
export const trunkSize = (b) => (b.trunk ? { w: PARTS[b.trunk].gw, h: PARTS[b.trunk].gh } : { w: 0, h: 0 });
export const shapeOf = (id, r) => { const p = PARTS[id]; return r ? { w: p.h, h: p.w } : { w: p.w, h: p.h }; };
export function fits(b, id, x, y, r, skip = -1) {
  const S = trunkSize(b), s = shapeOf(id, r);
  if (x < 0 || y < 0 || x + s.w > S.w || y + s.h > S.h) return false;
  return b.grid.every((it, i) => {
    if (i === skip) return true; const o = shapeOf(it.id, it.r);
    return x + s.w <= it.x || it.x + o.w <= x || y + s.h <= it.y || it.y + o.h <= y;
  });
}
// first free spot (top-left first), trying both rotations
export function findSlot(b, id) {
  const S = trunkSize(b);
  for (const r of PARTS[id].w === PARTS[id].h ? [0] : [0, 1]) for (let y = 0; y < S.h; y++) for (let x = 0; x < S.w; x++) if (fits(b, id, x, y, r)) return { x, y, r };
  return null;
}
export function autoPlace(b, id) { const s = findSlot(b, id); if (!s) return false; b.grid.push({ id, ...s }); return true; }
// no room? try re-packing everything biggest-first; only applied if it all fits
export function repack(b, extra) {
  const ids = [...b.grid.map((it) => it.id), extra].sort((x, y) => PARTS[y].w * PARTS[y].h - PARTS[x].w * PARTS[x].h), old = b.grid;
  b.grid = []; for (const id of ids) if (!autoPlace(b, id)) { b.grid = old; return false; }
  return true;
}
// after the trunk changes size: keep what still fits where it was, re-pack the rest, leftovers go to the bag
export function refit(b) {
  const old = b.grid; b.grid = [];
  for (const it of old) if (fits(b, it.id, it.x, it.y, it.r)) b.grid.push(it); else b.bag.push(it.id);
  const bag = b.bag.slice().sort((a, c) => PARTS[c].w * PARTS[c].h - PARTS[a].w * PARTS[a].h); b.bag = [];
  for (const id of bag) if (!autoPlace(b, id)) b.bag.push(id);
}

/* ---------- how loud is it ---------- */
export function power(b) {
  const head = PARTS[b.head] || PARTS.cd2000;
  let cabin = head.watts; for (const s of ['doors', 'deck', 'tube', 'roof']) if (b[s]) cabin += PARTS[b[s]].watts || 0;
  let subs = 0, amps = 0, elec = STOCK_ALT + (b.alt ? PARTS[b.alt].elec : 0) + (b.seat ? PARTS[b.seat].elec : 0);
  if (b.trunk) for (const it of b.grid) { const p = PARTS[it.id]; subs += p.subs || 0; amps += p.amps || 0; elec += p.elec || 0; }
  const trunk = b.trunk ? Math.min(subs, amps, elec) : 0;
  const limit = !b.trunk ? null : trunk === subs ? 'subs' : trunk === amps ? 'amps' : 'elec';
  return { head, cabin, subs, amps, elec, trunk, limit, overdraw: b.trunk && amps > elec, closed: cabin + trunk, open: cabin + trunk * 2, hasTrunk: !!b.trunk };
}

// what all that gear does to the sound (it never gets cleaner)
export function grime(b, pw = power(b)) {
  const tier = Math.log10(Math.max(200, pw.open) / 200); // 0 stock … ~3 at 200 kW
  let rattle = 0, boom = 0;
  for (const s of ['doors', 'deck', 'tube']) if (b[s]) { rattle += PARTS[b[s]].rattle || 0; boom += PARTS[b[s]].boom || 0; }
  if (b.trunk) for (const it of b.grid) { rattle += PARTS[it.id].rattle || 0; boom += PARTS[it.id].boom || 0; }
  return { tier, drive: tier * 2.6, clipK: 1.6 + tier * 0.8, rattle: Math.min(1, rattle * 0.6), boom: Math.min(1, boom * 0.35), honk: b.roof ? 1 : 0, hum: b.seat ? 1 : 0, pipe: b.exhaust ? 1 : 0, face: pw.head.face };
}

/* ---------- buying and selling ---------- */
const owned = (b, id) => { const p = PARTS[id]; return p.slot === 'grid' ? b.grid.filter((it) => it.id === id).length + b.bag.filter((x) => x === id).length : b[p.slot] === id ? 1 : 0; };
export { owned };
export const sellPrice = (id) => Math.round((PARTS[id].price * SELL_BACK) / 5) * 5;
const HEAD_RANK = { cd2000: 0, mp3: 1, dsp: 2 };
// can you buy it right now? → { ok, why, tradeIn }
export function canBuy(b, id, cash) {
  const p = PARTS[id];
  if (p.slot === 'grid' && !b.trunk) return { ok: false, why: 'Needs a trunk first' };
  if (p.slot === 'trunk' && b.trunk) return { ok: false, why: 'Installed' };
  if (p.slot === 'head' && HEAD_RANK[b.head] >= HEAD_RANK[id]) return { ok: false, why: b.head === id ? 'Installed' : 'You have a better one' };
  if (p.slot !== 'grid' && p.slot !== 'trunk' && p.slot !== 'head' && b[p.slot] === id) return { ok: false, why: 'Installed' };
  const tradeIn = p.slot === 'trunk' || p.slot === 'grid' ? 0 : b[p.slot] && b[p.slot] !== id ? sellPrice(b[p.slot]) : 0;
  if (cash + tradeIn < p.price) return { ok: false, why: `Need ${'$' + (p.price - tradeIn - cash).toLocaleString('en-US')} more`, short: true, tradeIn };
  return { ok: true, tradeIn };
}
// returns { cost, msg }
// place: auto-place grid parts (only the dev presets do; players get them in the bag and fit them in themselves)
export function buy(b, id, { place = false } = {}) {
  const p = PARTS[id]; let cost = p.price, msg = `${p.short} installed`;
  if (!b.got.includes(id)) b.got.push(id);
  if (p.slot === 'grid') {
    if (place && (autoPlace(b, id) || repack(b, id))) msg = `${p.short} placed in the trunk`;
    else { b.bag.unshift(id); msg = `${p.short} is in your bag: drag it into the trunk`; }
  }
  else if (p.slot === 'trunk') { b.trunk = id; refit(b); msg = `${p.short}: ${p.gw}×${p.gh} trunk ready`; }
  else { if (b[p.slot] && b[p.slot] !== 'cd2000') cost -= sellPrice(b[p.slot]); b[p.slot] = id; }
  return { cost, msg };
}
// sell a grid part from the bag (index) or the grid (index)
export function sell(b, where, i) {
  const id = where === 'bag' ? b.bag.splice(i, 1)[0] : b.grid.splice(i, 1)[0].id;
  return sellPrice(id);
}

/* ---------- what to buy next (the HUD hint) ---------- */
export const LADDER = ['doors', 'deck', 'mp3', 'tube', 'hatch', 'sub12', 'amp2k', 'bat100', 'sub15', 'amp5k', 'agm', 'sub18', 'amp20k', 'lith', 'horns', 'gen', 'amp40k', 'sub21']; // (the straight pipe is optional)
export function nextGoal(b) {
  const goal = (id, again) => ({ id, p: PARTS[id], shop: SHOPS[PARTS[id].shop], again });
  for (const id of LADDER) {
    const p = PARTS[id];
    if (b.got.includes(id)) continue;
    if (p.slot === 'trunk' && b.trunk) continue;
    return goal(id);
  }
  // the last stretch: the loudest car in the city (DSP-666, two 21" subs, two 40 kW amps)
  if (isLoudest(b)) return null;
  if (b.head !== 'dsp') return goal('dsp');
  for (const id of ['sub21', 'amp40k']) { const n = owned(b, id); if (n < 2) return goal(id, n > 0); }
  return { fix: true }; // owns it all, but it isn't all wired in (parts in the bag, batteries in the way...)
}
export const statLine = (p) => {
  if (p.slot === 'trunk') return `${p.gw}×${p.gh} trunk grid`;
  if (p.tipMul) return `cortes tips +${Math.round((p.tipMul - 1) * 100)}% · bigger bangs`;
  if (p.slot === 'head') return `${fmtW(p.watts)} · knob to ${p.maxVol}`;
  if (p.subs) return `takes ${fmtW(p.subs)} · ${p.w}×${p.h}`;
  if (p.amps) return `pushes ${fmtW(p.amps)} · ${p.w}×${p.h}`;
  if (p.elec && p.slot === 'grid') return `electrics +${fmtW(p.elec)} · ${p.w}×${p.h}`;
  if (p.elec) return `electrics +${fmtW(p.elec)}`;
  return `+${fmtW(p.watts)}`;
};

// dev / test presets: the recommended build at each milestone (?build=m3)
export function presetBuild(m) {
  const b = newBuild(), add = (...ids) => ids.forEach((id) => buy(b, id, { place: true }));
  if (m >= 1) add('doors', 'deck');
  if (m >= 2) add('mp3', 'tube');
  if (m >= 3) add('hatch', 'sub12', 'amp2k', 'bat100');
  if (m >= 4) add('sub15', 'amp5k', 'agm');
  if (m >= 5) {
    b.grid = []; b.bag = [];
    b.grid.push({ id: 'sub18', x: 0, y: 0, r: 0 }, { id: 'amp20k', x: 0, y: 4, r: 0 }, { id: 'sub15', x: 4, y: 0, r: 0 }, { id: 'lith', x: 4, y: 3, r: 0 },
      { id: 'amp5k', x: 7, y: 0, r: 1 }, { id: 'agm', x: 6, y: 3, r: 0 }, { id: 'bat100', x: 7, y: 3, r: 0 });
    b.got.push('sub18', 'amp20k', 'lith');
  }
  if (m >= 6) add('horns', 'gen');
  if (m >= 7) { add('dsp'); b.grid = [{ id: 'sub21', x: 0, y: 0, r: 0 }, { id: 'sub21', x: 4, y: 0, r: 0 }, { id: 'amp40k', x: 0, y: 4, r: 0 }, { id: 'amp40k', x: 4, y: 4, r: 0 }]; b.bag = []; b.got.push('sub21', 'amp40k'); }
  return b;
}

/* ---------- the milestones, in watts (open trunk, knob maxed, parked within 7 m) ---------- */
// MILESTONE_W[k] = how loud the recommended build is after milestone k. Crowds' needs are placed between these.
export const MILESTONE_W = [0, 1, 2, 3, 4, 5, 6, 7].map((m) => power(presetBuild(m)).open);
export const MAX_W = MILESTONE_W[7];
// the loudest car in the city: nothing left to buy that makes it louder
export const isLoudest = (b) => power(b).open >= MAX_W - 1;
