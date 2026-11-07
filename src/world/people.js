/* people.js — little crowds around the city. Everyone here loves loud, saturated bass:
   park next to a group with your music loud enough and they dance, cheer and pay. Each group has a minimum loudness;
   the louder they want it, the more they pay. All people are drawn with 5 instanced meshes (one per body part). */
import * as THREE from 'three';
import { PS1 } from '../engine/ps1.js';
import { ASSETS } from '../engine/assets.js';
import { heightAt, roadAt, slopeAt, districtAt, roads } from './terrain.js';
import { PLAZA, MIRADOR, FARO, STRIP, ALTO, coastX, ARC } from './plan.js';
import { atDistance, fmtW, niceMoney } from '../game/loud.js';
import { MILESTONE_W } from '../game/parts.js';
import { KINDS2, chartFor, needFor2, rewardFor2 } from '../game/hydro.js';
import { PIER, SUMMIT, LOT, OBSERVATORY } from './plan2.js';

const T = THREE;
// Who wants what. The first three kinds hang out at stock-stereo levels (range = their band, in watts). The rest are
// tied to a milestone: tier k sits between what milestone k-1 and milestone k can do (MILESTONE_W in parts.js),
// so each upgrade opens up the next kind of crowd. Where in that band each group lands depends on the difficulty.
export const GROUP_KINDS = {
  surfers: { name: 'Surfers', range: [5, 20], roles: ['Surfer', 'Lifeguard', 'Beach kid'], color: '#2de2e6',
    shirts: ['#2de2e6', '#ffd23a', '#ff8a3a', '#f4f0ea'], pants: ['#2e86de', '#e84393', '#27ae60'], hair: ['#3a2418', '#d8b060', '#1a1418'] },
  turistas: { name: 'Tourists', range: [13, 50], roles: ['Tourist', 'Tourist', 'Photographer'], color: '#ffd23a',
    shirts: ['#ff9ad5', '#a8e6cf', '#ffd2b0', '#f6f1e7'], pants: ['#d8c8a0', '#5a6a8a'], hair: ['#d8b060', '#8a5a3a', '#1a1418'] },
  abuelas: { name: 'Abuelas', range: [32, 125], roles: ['Grandma', 'Grandpa', 'Neighbor'], color: '#c89af0', old: true,
    shirts: ['#b07ae8', '#c8242c', '#6a8a5a', '#e8c8d8'], pants: ['#4a4458', '#2a2236'], hair: ['#d8d8e0', '#b8b8c4'] },
  kiosco: { name: 'Kiosk crew', tier: 1, roles: ['Kiosk girl', 'Delivery guy', 'Student'], color: '#9bff6a',
    shirts: ['#27ae60', '#f2c12e', '#e8452c', '#2e86de'], pants: ['#2a2236', '#3a4a6a', '#5a4a3a'], hair: ['#1a1418', '#3a2418', '#8a3a2a'] },
  cumbia: { name: 'Cumbia kids', tier: 2, roles: ['Cumbia fan', 'Dancer', 'Hype man'], color: '#ff8a3a',
    shirts: ['#6ab8ff', '#f4f0ea', '#e8452c', '#ffd23a'], pants: ['#1a1a22', '#2a2236'], hair: ['#1a1418', '#2a1810'] },
  bailanta: { name: 'Bailanta crew', tier: 3, roles: ['Bouncer', 'Dancer', 'Promoter'], color: '#ff4fa3',
    shirts: ['#18161c', '#ff4fa3', '#b070ff', '#2de2e6'], pants: ['#18161c', '#2a2236'], hair: ['#1a1418', '#d8b060', '#ff4fa3'] },
  mirador: { name: 'Car meet', tier: 4, roles: ['Car meet guy', 'Tuner', 'Couple'], color: '#b070ff',
    shirts: ['#18161c', '#c8242c', '#f4f0ea', '#2a2a3a'], pants: ['#3a4a6a', '#18161c'], hair: ['#1a1418', '#3a2418'] },
  puerto: { name: 'Port workers', tier: 5, roles: ['Port worker', 'Crane operator', 'Forklift guy'], color: '#ffa53a',
    shirts: ['#ff8a1a', '#f2e21a', '#ff8a1a'], pants: ['#2a3a5a', '#3a3a44'], hair: ['#1a1418', '#5a5a64', '#3a2418'] },
  murga: { name: 'Murga Los Sordos', tier: 6, roles: ['Bombo player', 'Murguero', 'Dancer'], color: '#ffd23a',
    shirts: ['#b070ff', '#ffd23a', '#2ecc71', '#ff4fa3'], pants: ['#18161c', '#6a3a8a'], hair: ['#1a1418', '#ffd23a', '#3a2418'] },
  // the finale: they don't pay. They only play the loudest car in the city, once every crowd has danced for it (game/finale.js)
  antena: { name: 'FM Bolinha crew', special: true, roles: ['DJ', 'Radio host', 'Sound tech'], color: '#ff4fa3',
    shirts: ['#18161c', '#ff4fa3', '#18161c'], pants: ['#18161c'], hair: ['#1a1418', '#ff4fa3', '#2de2e6'] },
};
const SKIN = ['#f1c8a8', '#e0b090', '#c8906a', '#a86a48', '#7a4a32'];

export const LINES = {
  accept: ['¡Eso! Now THAT is a sound system!', 'Dale, dale, dale! Turn it up even more!', 'My ribs are vibrating, che! I love it!', '¡Qué temazo! Here, take some money!',
    'Mamá mía, the windows are shaking!', 'OK, you can park here. Forever.', 'This is the loudest car in the barrio!', '¡Ahí está! THAT is how bass should feel!'],
  reject: ['Is the radio even on? We party at {T}, minimum.', "My grandma's kitchen radio is louder than that.", 'Eh... come back when it hurts, amigo. {T}.',
    'That\'s it? I can still hear my own thoughts. Gross.', "Turn it up! We don't get up for less than {T}.", 'Cute. Now make it {T} and we talk.'],
  stop: ['Hey! Who killed the party?', 'Noooo, put it back!', "Why'd you stop?! It was perfect!", 'Ehh, the bass! Where did the bass go?'],
  static: ["That's just static, che. Tune a real station.", 'Is that... noise? We love noise, but not THAT noise.', 'Static? Really? Find a station, loco.'],
  again: ['You again! Still sounds amazing.', 'We already paid you, but keep it coming!', 'Free show! Love it.'],
  fan: ['You again! Here, a little something for the show.', 'Our favorite car is back! Have a tip.', 'Back for more? Take this, crack.', 'We know this car! Here, for the bass.'],
  leave: ['Hey! Come back, we were just getting into it!', 'Where are you going?! The party is HERE!', "Noooo, don't leave us!"],
  // arc 2 (Santa Llanta): rhythm shows
  dare2: ['Ey! Does that little car dance? Show us!', 'Nice ride. Bet it can\'t do nothing.', 'Hit the switches, compa. We\'re watching.', 'Let\'s see what that thing\'s got!'],
  win2: ['¡Eso! That little car DANCES!', '¡Qué bárbaro! Take it, take it!', 'I\'ve never seen a Gol do THAT!', 'Okay okay, respect. Here.'],
  boo2: ['Booo! My abuela hits switches better than that!', 'That\'s it? Again, again!', 'Nah. Practice, then come back.', 'The car is willing. The driver, not so much.'],
  locked2: ['That car can\'t even lift its nose, mijo.', 'Come back when it can do the moves.', 'Cute car. Can it dance? No? Then bye.'],
  again2: ['You again! Still got it.', 'We already paid you, but dance anyway!', 'Free show! ¡Dale!'],
  fan2: ['Our favorite little car! Here, for the show.', 'Back for more? Take this.', 'We know this car! ¡Eso!'],
  cancel2: ['Aw, come on! Finish it!', 'Hey, where\'s the rest?'],
  dare: ['Now tirá unos cortes, dale! Make it pop!', 'Does this thing do cortes? Show us!', 'Come on, rev it! Cortes, cortes, cortes!', 'Bet you can\'t make it bang. Tirá cortes!'],
  cortes: ['¡ESOOO! What cortes! Take this!', 'BOOM! My heart stopped! Here, for the cortes!', '¡Qué cortes, loco! Have a tip!', 'The whole block heard that! Take it, take it!'],
};
const pick = (r, a) => a[Math.floor(r() * a.length)];
// money grows a bit faster than the square root of the watts a crowd wants: 5 W → $30, 800 W → $630, 20 kW → $4,300, 100 kW → $11,000
export const rewardFor = (w) => niceMoney(30 * (w / 5) ** 0.6);

/* ---------- difficulty: where each group's need sits in its band (no dice: the same city every time) ----------
   u = 0 is the top of the band (what the unlocking milestone does maxed out), u = 1 is the previous milestone.
   A kind's groups are spread evenly between the difficulty's [a, b]. Easy goes past 1 (some groups of each kind are
   already reachable one upgrade early), Hard sits right under the top (everything maxed, trunk open, parked close).
   Rewards always come from the Normal need, so the money is the same on every difficulty. */
export const DIFFICULTY = {
  easy: { name: 'Easy', u: [0.55, 1.35], blurb: 'Crowds are easy to please. A decent volume does it, some dance one upgrade early.' },
  normal: { name: 'Normal', u: [0.15, 0.8], blurb: 'Each upgrade wins over the next crowds. The pickiest want it maxed out.' },
  hard: { name: 'Hard', u: [0.03, 0.35], blurb: 'Every crowd wants it maxed: knob all the way, trunk open, parked right next to them.' },
};
const floorNice = (x) => { const p = 10 ** (Math.floor(Math.log10(x)) - 1); return Math.floor(x / p) * p; };
const band = (K) => (K.range ? [K.range[1], K.range[0]] : [MILESTONE_W[K.tier], MILESTONE_W[K.tier - 1]]); // [top, bottom]
export function needFor(K, j, n, diff = 'normal') {
  const [a, b] = (DIFFICULTY[diff] || DIFFICULTY.normal).u, [top, bot] = band(K), u = b - (b - a) * (n > 1 ? j / (n - 1) : 0.5);
  return Math.max(1, floorNice(Math.min(top * (bot / top) ** u, top * 0.97)));
}
export const REVISIT = 0.25; // fans you've already won over tip 25% when you come back (after the cooldown)
export const CORTES = 5, CORTES_TIP = 0.3; // after the first payout they dare you: 5 cortes next to them → a tip of 30% of the reward (× the exhaust's tipMul)

export function buildCrowds(scene, env, col, hooks, avoid = [], diff = 'normal') {
  const A = ASSETS, rnd = A.rng(4321), groups = [], people = [], KINDS = ARC === 2 ? KINDS2 : GROUP_KINDS;

  /* ---------- where they hang out (each spot is nudged to the nearest clear sidewalk) ---------- */
  const shore = (z, off) => [coastX(z) + off, z];
  const antennaRoad = roads.find((r) => r.name === 'Subida Barrio Alto'), aEnd = antennaRoad?.pts[antennaRoad.pts.length - 1];
  // arc 2: Santa Llanta. A 4th entry { force } places the group exactly there (on a deck or a plaza, where the sidewalk search can't)
  const plat = { x: PIER.x0 + 14, z: PIER.half + 10 }, ring = (a, r = SUMMIT.r + 1.5) => [SUMMIT.x + Math.cos(a) * r, SUMMIT.z + Math.sin(a) * r];
  const SPOTS2 = [
    ['abuelitos', -200, 330], ['abuelitos', -100, 150], ['abuelitos', -215, -130],
    ['paleteros', ...shore(40, 60)], ['paleteros', -60, 300], ['paleteros', -300, 120],
    ['surfistas', ...shore(-160, 42)], ['surfistas', ...shore(170, 42)], ['surfistas', plat.x, plat.z, { force: true }],
    ['skaters', 226, -120], ['skaters', 121, 250], ['skaters', 100, -60],
    ['quince', -200, 210], ['quince', 110, -140], ['quince', -130, -210],
    ['mariachis', -60, 24], ['mariachis', 130, -24], ['mariachis', -318, -40],
    ['bajitos', 380, 150], ['bajitos', 470, 70], ['bajitos', 580, 30],
    ['llanta', ...ring(0.05), { force: true }], ['llanta', ...ring(Math.PI * 0.62), { force: true }], ['llanta', 600, -250],
    ['jueces', LOT.x, LOT.z - LOT.d / 2 + 9, { force: true }],
  ];
  void OBSERVATORY;
  const SPOTS = ARC === 2 ? SPOTS2 : [
    ['surfers', ...shore(-230, 16)], ['surfers', ...shore(-20, 18)], ['surfers', ...shore(150, 16)],
    ['turistas', ...shore(-150, 31)], ['turistas', ...shore(90, 31)], ['turistas', FARO.x + 14, FARO.z + 12],
    ['abuelas', -150, -240], ['abuelas', -64, -314], ['abuelas', ...shore(-60, 31)],
    ['kiosco', 40, -130], ['kiosco', 80, 30], ['kiosco', -190, 120], ['kiosco', STRIP.x + 18, STRIP.z0 - 10],
    ['cumbia', 30, -240], ['cumbia', -100, -300], ['cumbia', -160, -278], ['cumbia', 22, -295],
    ['bailanta', PLAZA.x - 34, PLAZA.z + 20], ['bailanta', PLAZA.x - 34, PLAZA.z - 20], ['bailanta', STRIP.x - 18, STRIP.z1 - 14], ['bailanta', -60, 138],
    ['mirador', MIRADOR.x - 8, MIRADOR.z + 10], ['mirador', MIRADOR.x + 6, MIRADOR.z - 12], ['mirador', 100, 228],
    ['puerto', -334, -384], ['puerto', -334, -420], ['puerto', -120, -400],
    ['murga', ...shore(15, 31)], ['murga', 150, -200], ['murga', FARO.x + 40, FARO.z - 46],
    ['antena', aEnd.x + (ALTO.x - aEnd.x) * 0.4 + 8, aEnd.z + (ALTO.z - aEnd.z) * 0.4 + 6],
  ];
  const clearOf = (x, z, rad) => {
    for (const s of col.query(x, z, rad + 2)) {
      if (s.type === 'box') { const px = Math.max(s.x0, Math.min(x, s.x1)), pz = Math.max(s.z0, Math.min(z, s.z1)); if (Math.hypot(x - px, z - pz) < rad + 0.6) return false; }
      else if (s.type === 'circle') { if (Math.hypot(x - s.x, z - s.z) < rad + s.r + 0.4) return false; }
      else { const sx = s.x2 - s.x1, sz = s.z2 - s.z1, L2 = sx * sx + sz * sz || 1, t = Math.max(0, Math.min(1, ((x - s.x1) * sx + (z - s.z1) * sz) / L2)); if (Math.hypot(x - s.x1 - sx * t, z - s.z1 - sz * t) < rad + s.r + 0.4) return false; }
    }
    return true;
  };
  const ok = (x, z, rad) => roadAt(x, z).edge > rad + 1.2 && heightAt(x, z) > 0.35 && districtAt(x, z) !== 'sea' && slopeAt(x, z) < 0.18 && clearOf(x, z, rad)
    && groups.every((g) => Math.hypot(g.x - x, g.z - z) > 26) // groups don't share a block of sidewalk
    && avoid.every(([ax, az, ar]) => Math.hypot(ax - x, az - z) > ar + rad); // nor a shop's forecourt
  const findSpot = (x, z, rad) => {
    for (let r = 0; r <= 40; r += 2) {
      const n = r ? Math.max(12, Math.round(r * 1.5)) : 1;
      for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (ok(px, pz, rad)) return [px, pz]; }
    }
    console.warn('crowd spot not found near', Math.round(x), Math.round(z)); return null;
  };

  for (const [id, [kind, x0, z0, opt]] of SPOTS.entries()) {
    const K = KINDS[kind], n = (K.special ? 5 : 3) + Math.floor(rnd() * 4), ring = 1.5 + n * 0.18, spot = opt?.force ? [x0, z0] : findSpot(x0, z0, ring + 0.6);
    if (!spot) continue;
    const [x, z] = spot;
    const g = { id, kind, K, x, z, y: heightAt(x, z), ring, need: 0, reward: 0, special: !!K.special, heard: 0, dist: 1e9, inRange: false, engaged: false, away: 0, hype: 0, done: false, members: [], state: 'idle', hold: 0, low: 0, saidLow: false,
      paidUntil: 0, dare: false, cortes: 0, cheer: 0, meh: 0, lastLine: '' };
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.4, px = x + Math.cos(a) * ring, pz = z + Math.sin(a) * ring;
      const p = { g, x: px, z: pz, y: heightAt(px, pz), yaw: Math.atan2(x - px, z - pz), ph: rnd() * 10, style: Math.floor(rnd() * 3), role: pick(rnd, K.roles), scale: K.old ? 0.94 : 0.92 + rnd() * 0.14,
        voice: { pitch: K.old ? 120 + rnd() * 60 : 150 + rnd() * 140, bright: 0.85 + rnd() * 0.4 },
        cols: { shirt: pick(rnd, K.shirts), pants: pick(rnd, K.pants), skin: pick(rnd, SKIN), hair: pick(rnd, K.hair), sleeve: rnd() < 0.5 } };
      g.members.push(p); people.push(p);
    }
    col.circle(x, z, ring + 0.5);
    groups.push(g);
  }

  // each group's place within its kind (spot order), then its need for this difficulty; the reward is fixed (Normal need)
  for (const kind of Object.keys(KINDS)) { const gs = groups.filter((g) => g.kind === kind); gs.forEach((g, j) => { g.j = j; g.n = gs.length; }); }
  // arc 2: every crowd has its own fixed chart (the moves of its milestone), a score it wants, and what it pays
  if (ARC === 2) for (const g of groups) g.chart = chartFor(g.K.tier, g.id + 1);
  const setDifficulty = ARC === 2
    ? (d) => { for (const g of groups) { g.need = needFor2(g.K, g.j, g.n, g.chart, g.special ? 'normal' : d); g.reward = g.special ? 0 : rewardFor2(g.K, g.j); } }
    : (d) => { for (const g of groups) if (!g.special) { g.need = needFor(g.K, g.j, g.n, d); g.reward = rewardFor(needFor(g.K, g.j, g.n, 'normal')); } };
  setDifficulty(diff);

  /* ---------- the bodies: one instanced mesh per part ---------- */
  const N = people.length, mat = PS1.mat(env, { color: 0xffffff });
  const part = (geo, count) => { const m = new T.InstancedMesh(geo, mat, count); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.frustumCulled = false; scene.add(m); return m; };
  const legs = part(new T.BoxGeometry(0.17, 0.86, 0.2).translate(0, -0.43, 0), N * 2), arms = part(new T.BoxGeometry(0.12, 0.62, 0.14).translate(0, -0.31, 0), N * 2);
  const torsos = part(new T.BoxGeometry(0.48, 0.62, 0.26).translate(0, 0.31, 0), N), heads = part(new T.BoxGeometry(0.28, 0.3, 0.28).translate(0, 0.15, 0), N);
  const hairs = part(new T.BoxGeometry(0.31, 0.11, 0.31).translate(0, 0.32, -0.01), N);
  const c = new T.Color();
  people.forEach((p, i) => {
    const cl = p.cols;
    torsos.setColorAt(i, c.set(cl.shirt)); heads.setColorAt(i, c.set(cl.skin)); hairs.setColorAt(i, c.set(cl.hair));
    for (const s of [0, 1]) { legs.setColorAt(i * 2 + s, c.set(cl.pants)); arms.setColorAt(i * 2 + s, c.set(cl.sleeve ? cl.shirt : cl.skin)); }
  });
  [legs, arms, torsos, heads, hairs].forEach((m) => { if (m.instanceColor) m.instanceColor.needsUpdate = true; }); // (none in a city with no crowds yet)

  // pose → matrices
  const M = new T.Matrix4(), B = new T.Matrix4(), TO = new T.Matrix4(), H = new T.Matrix4(), tmp = new T.Matrix4(), q = new T.Quaternion(), e3 = new T.Euler(), v = new T.Vector3(), one = new T.Vector3(1, 1, 1), sc = new T.Vector3();
  const local = (out, x, y, z, rx, ry, rz, order = 'XYZ') => { e3.set(rx, ry, rz, order); q.setFromEuler(e3); return out.compose(v.set(x, y, z), q, one); };
  function pose(i, p, o) {
    e3.set(0, o.yaw, o.sway, 'YXZ'); q.setFromEuler(e3); B.compose(v.set(p.x, p.y + o.bounce, p.z), q, sc.set(p.scale, p.scale, p.scale));
    TO.multiplyMatrices(B, local(tmp, 0, 0.86, 0, o.lean, o.twist, 0));
    torsos.setMatrixAt(i, TO);
    H.multiplyMatrices(TO, local(tmp, 0, 0.62, 0, o.headX, o.headY, 0)); heads.setMatrixAt(i, H); hairs.setMatrixAt(i, H);
    for (const s of [0, 1]) {
      const sd = s ? 1 : -1;
      M.multiplyMatrices(TO, local(tmp, sd * 0.31, 0.58, 0, s ? o.armR : o.armL, 0, sd * (s ? o.outR : o.outL))); arms.setMatrixAt(i * 2 + s, M);
      M.multiplyMatrices(B, local(tmp, sd * 0.1, 0.86, 0, s ? o.legR : o.legL, 0, 0)); legs.setMatrixAt(i * 2 + s, M);
    }
  }
  const O = { yaw: 0, sway: 0, bounce: 0, lean: 0, twist: 0, headX: 0, headY: 0, armL: 0, armR: 0, outL: 0.08, outR: 0.08, legL: 0, legR: 0 };
  const face = (p, tx, tz, k) => { const want = Math.atan2(tx - p.x, tz - p.z); let d = want - p.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); p.yaw += d * k; };

  function animate(p, i, t, dt, carX, carZ, beat) {
    const g = p.g, ph = p.ph; Object.assign(O, { sway: 0, bounce: 0, lean: 0, twist: 0, headX: 0, headY: 0, armL: 0, armR: 0, outL: 0.08, outR: 0.08, legL: 0, legR: 0 });
    if (g.cheer > 0 && g.state !== 'dance') {                                                                                                  // a corte: everybody jumps
      face(p, carX, carZ, Math.min(1, dt * 4));
      O.bounce = Math.abs(Math.sin(t * 9 + ph)) * 0.3; O.armL = O.armR = -2.8; O.outL = O.outR = 0.35; O.headX = -0.25;
    } else if (g.state === 'dance') {
      face(p, carX, carZ, Math.min(1, dt * 2));
      const b = beat * Math.PI + ph, hop = Math.abs(Math.sin(b));
      O.bounce = hop * (g.cheer > 0 ? 0.32 : 0.12); O.sway = Math.sin(b) * 0.12; O.twist = Math.sin(b * 0.5) * 0.35; O.headX = -0.15 + hop * 0.2;
      if (p.style === 0 || g.cheer > 0) { O.armL = -2.7 + Math.sin(b) * 0.35; O.armR = -2.7 - Math.sin(b) * 0.35; O.outL = O.outR = 0.3; }     // raise the roof
      else if (p.style === 1) { O.armL = -1.1 + Math.sin(b) * 0.5; O.armR = -1.1 - Math.sin(b) * 0.5; O.outL = O.outR = 0.25; }               // cumbia arms
      else { O.armR = -2.6 + Math.sin(b * 2) * 0.3; O.outR = 0.2; O.armL = -0.4; }                                                              // point at the sky
      O.legL = Math.sin(b) * 0.35; O.legR = -Math.sin(b) * 0.35;
    } else if (g.dare && g.inRange) {                                                                                                         // daring you: fist pumps
      face(p, carX, carZ, Math.min(1, dt * 2.5));
      O.armR = -2.3 + Math.sin(t * 7 + ph) * 0.55; O.outR = 0.25; O.armL = -0.5; O.headX = -0.1; O.bounce = Math.abs(Math.sin(t * 3.5 + ph)) * 0.05;
    } else if (g.state === 'listen') {
      face(p, carX, carZ, Math.min(1, dt * 2.5));
      O.armL = O.armR = -1.05; O.outL = O.outR = -0.55; O.headX = Math.sin(t * 2.2 + ph) * 0.05;                                                // arms crossed, judging
      if (g.meh > 0) O.headY = Math.sin(t * 14 + ph) * 0.35;                                                                                    // shaking their head
    } else {
      face(p, g.x, g.z, Math.min(1, dt * 1.5));
      O.sway = Math.sin(t * 1.3 + ph) * 0.03; O.headY = Math.sin(t * 0.7 + ph) * 0.4;
      const talk = Math.sin(t * 0.9 + ph * 3) > 0.6; if (talk) { O.armR = -0.6 - Math.sin(t * 7 + ph) * 0.25; O.outR = 0.2; }
    }
    O.yaw = p.yaw; pose(i, p, O);
  }
  people.forEach((p, i) => { Object.assign(O, { yaw: 0 }); pose(i, p, { ...O, yaw: p.yaw }); });

  /* ---------- the rules ----------
     Within HEAR m they hear you (and turn to look), but they only deal with you when you're engaged: stopped (under STILL m/s)
     and close (CLOSE m; the FM crew keeps HEAR). Engaged and loud enough for START s → they start dancing (silently).
     Keep it up for HYPE s (the bar on their tag) → they cheer, talk and pay, then dare you to tirar cortes: CORTES of them in range → a tip.
     Too quiet → after a few seconds they tell you off. Cut the music or drive off mid-dance → they complain, the hype drains. */
  const HEAR = 16, CLOSE = 10, STILL = 1.5, START = 1, HYPE = 6, COOLDOWN = 240;
  const say = (g, type, valid) => { // valid(): checked again if the line has to wait in the queue (a stale dare shouldn't play after the tip)
    const pool = LINES[type]; let line = pick(Math.random, pool); if (pool.length > 1) while (line === g.lastLine) line = pick(Math.random, pool);
    g.lastLine = line; const p = pick(Math.random, g.members);
    hooks.say({ who: `${p.role} · ${g.K.name}`, color: g.K.color, text: line.replace('{T}', fmtW(g.need)), voice: p.voice, valid });
  };
  // first time: the full reward, they become fans and dare you to do cortes (api.corte). Fans tip 25% when you come back after the cooldown.
  const payout = (g, t) => {
    g.done = true; g.cheer = 1.4;
    if (t <= g.paidUntil) { say(g, 'again'); return; }
    g.paidUntil = t + COOLDOWN;
    if (!hooks.isFan(g.id)) { hooks.fan(g.id); g.dare = true; g.cortes = 0; hooks.pay(g, g.reward, 'reward'); say(g, 'accept'); say(g, 'dare', () => g.dare); }
    else { g.dare = false; hooks.pay(g, niceMoney(g.reward * REVISIT), 'fan'); say(g, 'fan'); }
  };
  const stopDancing = (g, line) => { g.state = g.inRange ? 'listen' : 'idle'; g.done = false; g.meh = 1.2; g.saidLow = true; if (line) say(g, line); };
  const api = {
    groups, HEAR, CLOSE, HYPE, setDifficulty,
    everyone: false, // the finale: the whole city dances, wherever they are
    tipMul: 1, // the straight pipe makes the cortes tip bigger (main.js sets it from the build)
    tipFor: (g) => niceMoney(g.reward * CORTES_TIP * api.tipMul),
    // a line from someone in the group (used by the finale for the FM crew)
    talk(g, text) { const p = pick(Math.random, g.members); hooks.say({ who: `${p.role} · ${g.K.name}`, color: g.K.color, text, voice: p.voice }); },
    // a corte went off at x, z: everyone in earshot jumps, and a group that dared you counts it (CORTES of them → the tip)
    corte(x, z, t) {
      for (const g of groups) {
        if (g.special || Math.hypot(x - g.x, z - g.z) >= HEAR) continue;
        g.cheer = Math.max(g.cheer, 0.7);
        if (!g.dare || t >= g.paidUntil) continue;
        if (++g.cortes >= CORTES) { g.dare = false; g.cheer = 1.6; hooks.pay(g, api.tipFor(g), 'tip'); say(g, 'cortes'); }
      }
    },
    /* ---------- arc 2: shows (game/rhythm.js runs them, these keep the crowd in the loop) ---------- */
    show: null, // the group whose show is running
    showStart(g) { api.show = g; g.state = 'dance'; g.done = false; g.cheer = 0.8; say(g, 'dare2'); },
    showHit(g, q) { if (q === 'perfect') g.cheer = Math.max(g.cheer, 0.35); else if (q === 'miss') g.meh = Math.max(g.meh, 0.25); },
    // pass → paid the first time (and they're fans), 25% when you come back after the cooldown; fail → booed (try again)
    showEnd(g, pass, t, cancelled) {
      api.show = null; g.state = g.inRange ? 'listen' : 'idle';
      if (cancelled) { g.meh = 1; say(g, 'cancel2'); return; }
      if (!pass) { g.meh = 2.2; say(g, 'boo2'); return; }
      g.cheer = 2.2; g.done = true;
      if (g.special) return;
      if (t <= g.paidUntil) { say(g, 'again2'); return; }
      g.paidUntil = t + COOLDOWN;
      if (!hooks.isFan(g.id)) { hooks.fan(g.id); hooks.pay(g, g.reward, 'reward'); say(g, 'win2'); }
      else { hooks.pay(g, niceMoney(g.reward * REVISIT), 'fan'); say(g, 'fan2'); }
    },
    locked(g) { g.meh = 1.2; say(g, 'locked2'); },
    // rating: { db, watts, kind: 'music' | 'static' | 'mute' | 'silent' }
    update(t, dt, player, rating, bpm, camera) {
      if (ARC === 2) return update2(t, dt, player, bpm, camera);
      const beat = (t * (bpm || 100)) / 60, cx = camera.position.x, cz = camera.position.z, speed = player ? Math.hypot(player.vx || 0, player.vz || 0) : 0;
      for (const g of groups) {
        const d = player ? Math.hypot(player.x - g.x, player.z - g.z) : 1e9, inRange = d < HEAR;
        const heard = inRange ? atDistance(rating.watts || 0, d) : 0; // watts reaching this group (nothing from blocks away)
        const loudEnough = rating.kind === 'music' && heard >= g.need;
        // engaged: parked next to them (a little slack once engaged, so it doesn't flicker as you settle)
        const close = g.special ? HEAR : CLOSE, engaged = !!player && d < (g.engaged ? close + 1.5 : close) && speed < (g.engaged ? 2.5 : STILL);
        g.engaged = engaged; g.heard = heard; g.dist = d; g.inRange = inRange; g.cheer = Math.max(0, g.cheer - dt); g.meh = Math.max(0, g.meh - dt);
        if (api.everyone) { g.state = 'dance'; g.cheer = 1; continue; }
        if (g.special) continue; // the FM crew: driven by game/finale.js
        if (g.dare && t >= g.paidUntil) g.dare = false; // the dare runs out with the cooldown
        const good = engaged && loudEnough; // driving by doesn't count, and they only tell you off when you've stopped next to them
        if (good) { g.hold += dt; g.low = 0; } else { g.hold = 0; g.low = engaged && !loudEnough && rating.kind !== 'silent' ? g.low + dt : 0; }
        g.away = inRange ? 0 : g.away + dt;

        if (g.state === 'dance') {
          if (good) {
            if (!g.done) { g.hype += dt; if (g.hype >= HYPE) payout(g, t); }
          } else {
            g.hype = Math.max(0, g.hype - dt * 0.5);
            if (!inRange && g.away > 1) stopDancing(g, !g.done && g.hype > 1.5 ? 'leave' : null);
            else if (engaged && g.low > 1.5) stopDancing(g, g.dare ? null : 'stop'); // (cutting the music to do cortes is fine; creeping along just drains the bar)
          }
        } else {
          g.hype = Math.max(0, g.hype - dt * 0.5);
          if (engaged && g.hold > START) { g.state = 'dance'; g.done = false; }                                      // they're in (no talking yet)
          else if (engaged && g.low > 3 && !g.saidLow) { g.state = 'listen'; g.meh = 1.2; g.saidLow = true; say(g, rating.kind === 'static' ? 'static' : 'reject'); }
          else if (inRange && g.state === 'idle' && rating.watts > 0) g.state = 'listen';
          else if (!inRange && d > 34) { g.state = 'idle'; if (d > 45) { g.saidLow = false; g.hype = 0; } }
        }
      }
      // animate whoever is near the camera
      people.forEach((p, i) => { if ((p.x - cx) ** 2 + (p.z - cz) ** 2 < 170 * 170) animate(p, i, t, dt, player ? player.x : p.g.x, player ? player.z : p.g.z, beat); });
      [legs, arms, torsos, heads, hairs].forEach((m) => (m.instanceMatrix.needsUpdate = true));
    },
  };
  // arc 2: no loudness. They watch you when you're around, dance while your show runs (rhythm.js), cheer or boo at the end
  function update2(t, dt, player, bpm, camera) {
    const beat = (t * (bpm || 100)) / 60, cx = camera.position.x, cz = camera.position.z, speed = player ? Math.hypot(player.vx || 0, player.vz || 0) : 0;
    for (const g of groups) {
      const d = player ? Math.hypot(player.x - g.x, player.z - g.z) : 1e9, inRange = d < HEAR;
      const engaged = !!player && d < (g.engaged ? CLOSE + 1.5 : CLOSE) && speed < (g.engaged ? 2.5 : STILL);
      g.engaged = engaged; g.dist = d; g.inRange = inRange; g.cheer = Math.max(0, g.cheer - dt); g.meh = Math.max(0, g.meh - dt);
      if (api.everyone) { g.state = 'dance'; g.cheer = 1; continue; }
      if (api.show === g) { g.state = 'dance'; continue; }
      g.state = inRange && player ? 'listen' : 'idle';
      if (!inRange && d > 45) g.done = false;
    }
    people.forEach((p, i) => { if ((p.x - cx) ** 2 + (p.z - cz) ** 2 < 170 * 170) animate(p, i, t, dt, player ? player.x : p.g.x, player ? player.z : p.g.z, beat); });
    [legs, arms, torsos, heads, hairs].forEach((m) => (m.instanceMatrix.needsUpdate = true));
  }
  return api;
}
