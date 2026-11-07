/* hydro.js — arc 2 (Santa Llanta): the lowrider parts, the shops, what your car can do, and how good a crowd wants the show.
   You start broke ($300: the earthquake ate everything else) with just enough for a 2-pump kit.
     the kit says which moves you have:   2-pump ▲▼ · 4-pump ▲▼◀▶ · hopper ▲▼◀▶ + ● (Space)
     batteries and style multiply the score of every move you hit (FLOW ×N), and make the car jump higher.
   Each crowd kind belongs to a milestone of the ladder: its chart uses that milestone's moves, and it wants a score
   between what the milestone's gear does on its chart (difficulty decides where). The last part, the Pistón Cohete,
   opens the finale: La Gran Exhibición, where the car hops into space. */
import { niceMoney } from './loud.js';

export const START_CASH2 = 300;
export const SHOPS2 = {
  brinco: { name: 'Hidráulica El Brinco', tag: 'Pumps · kits · hoppers', color: '#ff5a4a', hex: 0xff5a4a,
    hello: 'Pumps, valves, coils. We make cars jump since your mom was in diapers.' },
  pilas: { name: 'Pilas El Toque', tag: 'Batteries · racks', color: '#ffd23a', hex: 0xffd23a,
    hello: 'More batteries, more volts, more air under the tires. That\'s the whole science.' },
  cromo: { name: 'Cromo y Candy', tag: 'Rims · paint · chrome', color: '#c070ff', hex: 0xc070ff,
    hello: 'The crowd claps with their eyes first. Thirty coats of candy, baby.' },
  orbita: { name: 'Talleres Órbita', tag: 'Aerospace surplus', color: '#7ad070', hex: 0x7ad070,
    hello: 'We don\'t ask where you\'re going. You don\'t ask where this came from.' },
};
// slot: kit (the moves) · bats (battery rack: FLOW) · rims / paint / chrome (style: FLOW) · cohete (the finale)
const P = (id, o) => ({ id, ...o });
export const PARTS2 = Object.fromEntries([
  P('kit2', { slot: 'kit', shop: 'brinco', price: 250, moves: 'UD', name: 'Kit de 2 bombas', short: '2-pump kit',
    blurb: 'One pump for the front, one for the back. Your car can finally nod. ▲ lifts the nose, ▼ the tail.' }),
  P('kit4', { slot: 'kit', shop: 'brinco', price: 900, moves: 'UDLR', name: 'Kit de 4 bombas', short: '4-pump kit',
    blurb: 'A pump for every corner: front, back and side to side. Adds ◀ ▶.' }),
  P('hopper', { slot: 'kit', shop: 'brinco', price: 2800, moves: 'UDLRH', name: 'Hopper kit', short: 'Hopper kit',
    blurb: 'Dump valves and reinforced coils: the whole car leaves the ground. Adds the hop (Space).' }),
  P('bats4', { slot: 'bats', shop: 'pilas', price: 450, n: 4, flow: 1.5, name: '4-battery rack', short: '4 batteries', blurb: 'Two more batteries in the trunk. Faster pumps, higher hits. FLOW ×1.5.' }),
  P('bats6', { slot: 'bats', shop: 'pilas', price: 1800, n: 6, flow: 2.25, name: '6-battery rack', short: '6 batteries', blurb: 'Chrome bars, braided cables. The trunk weighs more than the engine. FLOW ×2.25.' }),
  P('bats8', { slot: 'bats', shop: 'pilas', price: 2600, n: 8, flow: 3.5, name: '8-battery rack', short: '8 batteries', blurb: 'Your alternator has given up. You charge it at home overnight. FLOW ×3.5.' }),
  P('bats12', { slot: 'bats', shop: 'pilas', price: 5000, n: 12, flow: 6, name: 'Rack Sobrecarga (12)', short: '12 batteries', blurb: 'Twelve batteries, 144 volts. The car is technically a battery now. FLOW ×6.' }),
  P('rims', { slot: 'rims', shop: 'cromo', price: 1200, style: 1.25, name: 'Gold wire wheels', short: 'Gold wire wheels', blurb: 'Seventy-two spokes each, gold, with skinny whitewalls. FLOW ×1.25.' }),
  P('candy', { slot: 'paint', shop: 'cromo', price: 1800, style: 1.25, name: 'Candy paint (30 coats)', short: 'Candy paint', blurb: 'Thirty coats over a metal-flake base. You can see your soul in it. FLOW ×1.25.' }),
  P('chrome', { slot: 'chrome', shop: 'cromo', price: 4000, style: 1.4, name: 'Chrome undercarriage', short: 'Chrome undercarriage', blurb: 'Every bolt under the car, chromed. When the nose goes up, everyone sees it. FLOW ×1.4.' }),
  P('cohete', { slot: 'cohete', shop: 'orbita', price: 15000, style: 1.5, name: 'Pistón Cohete', short: 'Pistón Cohete', blurb: 'Surplus from a rocket program. Probably. One good hop and you\'re in orbit. FLOW ×1.5 · opens La Gran Exhibición.' }),
].map((p) => [p.id, p]));
export const SLOTS2 = ['kit', 'bats', 'rims', 'paint', 'chrome', 'cohete'];
const KIT_RANK = { kit2: 1, kit4: 2, hopper: 3 }, BAT_RANK = { bats4: 1, bats6: 2, bats8: 3, bats12: 4 };

export function newHyd() { return { kit: null, bats: null, rims: null, paint: null, chrome: null, cohete: null, got: [] }; }
export function cleanHyd(h) { const n = { ...newHyd(), ...(h || {}) }; for (const s of SLOTS2) if (n[s] && !PARTS2[n[s]]) n[s] = null; n.got = (n.got || []).filter((id) => PARTS2[id]); return n; }

/* ---------- what the car can do ---------- */
export const MOVES = { U: '▲', D: '▼', L: '◀', R: '▶', H: '●' };
export const movesOf = (h) => (h.kit ? PARTS2[h.kit].moves : '');
export const batteries = (h) => (h.bats ? PARTS2[h.bats].n : 2);
export function flow(h) {
  let f = h.bats ? PARTS2[h.bats].flow : 1;
  for (const s of ['rims', 'paint', 'chrome', 'cohete']) if (h[s]) f *= PARTS2[h[s]].style;
  return Math.round(f * 100) / 100;
}
// how hard the pumps hit (the car's moves get bigger with more batteries) and how high it hops, in inches (for the HUD)
export const punch = (h) => 1 + (batteries(h) - 2) * 0.12;
export const hopInches = (h) => (movesOf(h).includes('H') ? Math.round(18 + (batteries(h) - 2) * 6 + (h.cohete ? 80 : 0)) : 0);

/* ---------- buying ---------- */
export const sellPrice2 = (id) => Math.round((PARTS2[id].price * 0.5) / 5) * 5;
export function canBuy2(h, id, cash) {
  const p = PARTS2[id];
  if (p.slot === 'kit' && h.kit && KIT_RANK[h.kit] >= KIT_RANK[id]) return { ok: false, why: h.kit === id ? 'Installed' : 'You have a better one' };
  if (p.slot === 'bats' && h.bats && BAT_RANK[h.bats] >= BAT_RANK[id]) return { ok: false, why: h.bats === id ? 'Installed' : 'You have more' };
  if (p.slot !== 'kit' && p.slot !== 'bats' && h[p.slot] === id) return { ok: false, why: 'Installed' };
  if (p.slot === 'cohete' && !(h.kit === 'hopper')) return { ok: false, why: 'Needs the hopper kit first' };
  const tradeIn = h[p.slot] && h[p.slot] !== id ? sellPrice2(h[p.slot]) : 0;
  if (cash + tradeIn < p.price) return { ok: false, why: `Need $${(p.price - tradeIn - cash).toLocaleString('en-US')} more`, short: true, tradeIn };
  return { ok: true, tradeIn };
}
export function buy2(h, id) {
  const p = PARTS2[id]; let cost = p.price;
  if (h[p.slot] && h[p.slot] !== id) cost -= sellPrice2(h[p.slot]);
  h[p.slot] = id; if (!h.got.includes(id)) h.got.push(id);
  return { cost, msg: `${p.short} installed` + (p.moves ? ` · moves ${[...p.moves].map((m) => MOVES[m]).join('')}` : '') };
}
export const owned2 = (h, id) => (h[PARTS2[id].slot] === id ? 1 : 0);
export const statLine2 = (p) => p.moves ? `moves ${[...p.moves].map((m) => MOVES[m]).join(' ')}` : p.n ? `${p.n} batteries · FLOW ×${p.flow}` : p.slot === 'cohete' ? `FLOW ×${p.style} · the finale` : `style · FLOW ×${p.style}`;

/* ---------- the ladder (the NEXT line) and the milestones crowds are built around ---------- */
export const LADDER2 = ['kit2', 'bats4', 'kit4', 'rims', 'bats6', 'hopper', 'bats8', 'candy', 'bats12', 'chrome', 'cohete'];
// MILESTONES2[k] = the gear right after milestone k (k = 1..8 crowd tiers, 9 = the finale)
const STEPS = [[], ['kit2'], ['bats4'], ['kit4'], ['rims'], ['bats6'], ['hopper'], ['bats8', 'candy'], ['bats12', 'chrome'], ['cohete']];
export const MILESTONES2 = STEPS.map((_, k) => { const h = newHyd(); for (let i = 1; i <= k; i++) for (const id of STEPS[i]) buy2(h, id); return h; });
export function nextGoal2(h) {
  for (const id of LADDER2) {
    const p = PARTS2[id];
    if (h.got.includes(id) || h[p.slot] === id) continue;
    if (p.slot === 'kit' && h.kit && KIT_RANK[h.kit] >= KIT_RANK[id]) continue;
    if (p.slot === 'bats' && h.bats && BAT_RANK[h.bats] >= BAT_RANK[id]) continue;
    return { id, p, shop: SHOPS2[p.shop] };
  }
  return null; // everything
}
export const isMaxed2 = (h) => !!h.cohete && h.kit === 'hopper';

/* ---------- the crowds of Santa Llanta ---------- */
// tier = the milestone they belong to (its moves + its FLOW). pay = what each group pays the first time.
export const KINDS2 = {
  abuelitos: { name: 'Abuelitos del parque', tier: 1, pay: 240, roles: ['Abuelo', 'Abuela', 'Neighbor'], color: '#c89af0', old: true,
    shirts: ['#b07ae8', '#c8242c', '#6a8a5a', '#e8c8d8', '#f2e2c4'], pants: ['#4a4458', '#2a2236', '#8a7a68'], hair: ['#d8d8e0', '#b8b8c4'] },
  paleteros: { name: 'Paleteros', tier: 2, pay: 450, roles: ['Paletero', 'Kid', 'Mom'], color: '#ffd23a',
    shirts: ['#f4f0ea', '#ff9ad5', '#7ac8e8', '#ffd23a'], pants: ['#3a4a6a', '#d8c8a0', '#2a2236'], hair: ['#1a1418', '#3a2418'] },
  surfistas: { name: 'Surfistas', tier: 3, pay: 600, roles: ['Surfer', 'Lifeguard', 'Beach kid'], color: '#3ad8d0',
    shirts: ['#3ad8d0', '#ffd23a', '#ff8a3a', '#f4f0ea'], pants: ['#2e86de', '#e84393', '#27ae60'], hair: ['#3a2418', '#d8b060', '#1a1418'] },
  skaters: { name: 'Skaters del río', tier: 4, pay: 900, roles: ['Skater', 'Filmer', 'Skater'], color: '#9bff6a',
    shirts: ['#18161c', '#e8452c', '#f4f0ea', '#5aa8f0'], pants: ['#3a4a6a', '#18161c', '#8a7a68'], hair: ['#1a1418', '#d8b060', '#3a2418'] },
  quince: { name: 'Quinceañera', tier: 5, pay: 1500, roles: ['Quinceañera', 'Chambelán', 'Tía', 'Primo'], color: '#ff9ad5',
    shirts: ['#ff9ad5', '#f4f0ea', '#18161c', '#b07ae8'], pants: ['#ff9ad5', '#18161c', '#2a2236'], hair: ['#1a1418', '#3a2418'] },
  mariachis: { name: 'Mariachis', tier: 6, pay: 2200, roles: ['Trumpet', 'Guitarrón', 'Violin', 'Singer'], color: '#ff8a3a',
    shirts: ['#18161c', '#18161c', '#f4f0ea'], pants: ['#18161c'], hair: ['#1a1418', '#2a1810'] },
  bajitos: { name: 'Car club Los Bajitos', tier: 7, pay: 3200, roles: ['Club member', 'Painter', 'Mechanic'], color: '#ff4f6a',
    shirts: ['#f4f0ea', '#18161c', '#3a5aa8', '#8a0a2a'], pants: ['#18161c', '#3a4a6a', '#a8a8b0'], hair: ['#1a1418', '#2a1810'] },
  llanta: { name: 'Club Llanta de Oro', tier: 8, pay: 7800, roles: ['Club president', 'Veteran', 'Car show queen'], color: '#f2c440',
    shirts: ['#f2c440', '#18161c', '#f4f0ea', '#8a0a2a'], pants: ['#18161c', '#f4f0ea'], hair: ['#1a1418', '#d8d8e0', '#2a1810'] },
  // the finale: they don't pay. They judge La Gran Exhibición once the whole town is cheering for you (game/finale2.js)
  jueces: { name: 'La Gran Exhibición', tier: 9, special: true, roles: ['Judge', 'Announcer', 'Judge'], color: '#ffffff',
    shirts: ['#f4f0ea', '#18161c', '#f2c440'], pants: ['#18161c'], hair: ['#d8d8e0', '#1a1418'] },
};
export const TIER_MOVES = (tier) => movesOf(MILESTONES2[Math.min(9, tier)]);
export const tierFlow = (tier) => flow(MILESTONES2[Math.min(9, tier)]);

/* ---------- the charts (a show): fixed per crowd, so you can learn it ---------- */
// a note = { b: beat (from the first bar), k: 'U' | 'D' | 'L' | 'R' | 'H' }. bars: 8 for a crowd, 16 for the finale.
const rng = (seed) => { let s = seed % 2147483647; if (s <= 0) s += 2147483646; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
export function chartFor(tier, seed) {
  const r = rng(seed * 7919 + tier * 104729), moves = TIER_MOVES(tier), pick = (a) => a[Math.floor(r() * a.length)];
  const bars = tier >= 9 ? 16 : 8, out = [];
  const hasSide = moves.includes('L'), hasHop = moves.includes('H');
  // per-bar rhythms (beats inside the bar), from sparse to busy; later bars get busier
  const sparse = [[0, 2], [0, 1, 2], [0, 2, 3], [0, 1, 3]], mid = [[0, 1, 2, 3], [0, 1, 2, 2.5, 3], [0, 1.5, 2, 3], [0, 0.5, 1, 2, 3]], busy = [[0, 0.5, 1, 2, 2.5, 3], [0, 1, 1.5, 2, 3, 3.5], [0, 0.5, 1, 1.5, 2, 3]];
  for (let bar = 0; bar < bars; bar++) {
    const f = bar / (bars - 1), lvl = tier <= 2 ? (f < 0.5 ? sparse : mid) : tier <= 5 ? (f < 0.35 ? sparse : f < 0.8 ? mid : busy) : (f < 0.25 ? mid : busy);
    const beats = pick(lvl);
    // a figure for the bar: alternating, pairs, or a run
    const pool = hasSide ? ['U', 'D', 'L', 'R'] : ['U', 'D'];
    const figure = r() < 0.4 ? 'alt' : r() < 0.6 ? 'pairs' : 'free';
    let a = pick(pool), b = pick(pool.filter((k) => k !== a));
    beats.forEach((bt, i) => {
      let k = figure === 'alt' ? (i % 2 ? b : a) : figure === 'pairs' ? (Math.floor(i / 2) % 2 ? b : a) : pick(pool);
      if (hasHop && bt === 0 && (bar % 2 === 1 || tier >= 9)) k = 'H';              // hops land on the bar's downbeat
      out.push({ b: bar * 4 + bt, k });
    });
  }
  return { bars, notes: out };
}
export const PERFECT = 100, GOOD = 50, SLOPPY = 25;
export const maxBase = (chart) => chart.notes.length * PERFECT;

/* ---------- what each crowd wants ---------- */
// u = the fraction of a perfect show (with its milestone's gear) the crowd wants. Easy goes lower, Hard close to perfect.
export const DIFF2 = { easy: [0.35, 0.65], normal: [0.5, 0.82], hard: [0.68, 0.92] };
const nice = (x) => { const p = 10 ** (Math.floor(Math.log10(Math.max(1, x))) - 1); return Math.round(x / p) * p; };
export function needFor2(K, j, n, chart, diff = 'normal') {
  const [a, b] = DIFF2[diff] || DIFF2.normal, u = a + (b - a) * (n > 1 ? j / (n - 1) : 0.5);
  return nice(maxBase(chart) * tierFlow(K.tier) * u);
}
export const rewardFor2 = (K, j) => niceMoney(K.pay * (0.9 + 0.1 * j));
export const fmtPts = (n) => Math.round(n).toLocaleString('en-US');
