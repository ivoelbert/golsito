/* city2.js — arc 2's world: SANTA LLANTA in the afternoon sun. Same machinery as city.js
   (terrain → ground → streets → landmarks → buildings → street life), a daylight palette and its own landmarks:
   the pier with its Ferris wheel, the Río Seco's culverts, the giant letters on El Cerro, the observatory, the pumpjacks. */
import * as THREE from 'three';
import { PS1 } from '../engine/ps1.js';
import { ASSETS } from '../engine/assets.js';
import { mergeStatic } from '../engine/merge.js';
import { makeDaySky } from './sky.js';
import { buildTerrain, roads, nodes, roadPoint, roadAt, heightAt, slopeAt, districtAt } from './terrain.js';
import { PIER, RIVER, CHANNEL, riverDist, coastX, SIGN, OBSERVATORY, SUMMIT, LOT, BOUNDS, hideGround, baseHeight } from './plan2.js';
import { buildGround } from './ground.js';
import { buildRoads } from './roads.js';
import { makeProps } from './props.js';
import { Collider } from './city.js';
import { buildBuildings2 } from './buildings2.js';
import { buildShops, shopFrames, SITES2 } from './shops.js';
import { SHOPS2 } from '../game/hydro.js';
import { makeStreakBatch } from '../engine/streaks.js';

const T = THREE;
const SUN = [-0.45, 0.78, 0.42];
const at = (m, x, y, z) => { m.position.set(x, y, z); return m; };

export function buildCity2() {
  buildTerrain();
  const A = ASSETS, rnd = A.rng(2027);
  const e = PS1.env({ ambient: 0x161414, sky: 0x46566a, ground: 0x302820, fogColor: 0xc4d6e2, fogNear: 160, fogFar: 760, sunColor: 0x9a8c78, sunDir: SUN });
  const scene = new T.Scene(), col = new Collider(), streaks = [], updaters = [];
  const sky = makeDaySky(e, { seaY: 0, sunDir: SUN }); scene.add(sky.far);
  const cm = (k, o) => A.cm(e, k, o);

  const chunks = new Map(), bchunks = new Map();
  const chunk = (x, z) => { const k = Math.floor((x + 1000) / 250) + ':' + Math.floor((z + 1000) / 250); if (!chunks.has(k)) chunks.set(k, { g: new T.Group(), halos: [], red: [] }); return chunks.get(k); };
  const bchunk = (x, z) => { const k = Math.floor((x + 1000) / 250) + ':' + Math.floor((z + 1000) / 250); if (!bchunks.has(k)) bchunks.set(k, { g: new T.Group() }); return bchunks.get(k); };
  // street lamps: a cobra head on a gray pole (off in the daytime)
  const lampMat = cm('l2pole', { color: 0x8e8c88 }), headMat = cm('l2head', { color: 0xd8d6d0 });
  const poleGeo = new T.CylinderGeometry(0.09, 0.14, 8.4, 5), armGeo = new T.BoxGeometry(2.6, 0.1, 0.1), headGeo = new T.BoxGeometry(0.9, 0.2, 0.42);
  function lamp(parent, x, z, rotY) {
    const g = new T.Group(); g.position.set(x, heightAt(x, z), z); g.rotation.y = rotY;
    const p = new T.Mesh(poleGeo, lampMat); p.position.y = 4.2; g.add(p);
    const a = new T.Mesh(armGeo, lampMat); a.position.set(-1.25, 8.3, 0); a.rotation.z = -0.08; g.add(a);
    const h = new T.Mesh(headGeo, headMat); h.position.set(-2.5, 8.15, 0); g.add(h);
    (parent || chunk(x, z).g).add(g); col.circle(x, z, 0.25);
  }
  const ctx = { e, A, col, streaks, chunk, bchunk, addBuilding: () => {}, lamp, PS1, day: true, hasLot: (x, z) => Math.hypot(x - SUMMIT.x, z - SUMMIT.z) < SUMMIT.r + 8 }; // (the hill road ends in the summit roundabout: no turnaround circle)
  const P = makeProps(ctx);

  /* ---------- ground: lawns, sand, sidewalks, the concrete channel, dry golden hills ---------- */
  const PAVE = 0, LAWN = 1, SAND = 2, ROCK = 3, DRY = 4, CONCRETE = 5;
  ctx.ground = {
    pave: PS1.tex(A.cv(32, 32, (g) => { g.fillStyle = '#bab4aa'; g.fillRect(0, 0, 32, 32); for (let i = 0; i < 260; i++) { const v = 168 + ((rnd() * 36) | 0); g.fillStyle = `rgb(${v},${v - 4},${v - 10})`; g.fillRect((rnd() * 32) | 0, (rnd() * 32) | 0, 1, 1); } g.fillStyle = '#a8a298'; g.fillRect(0, 0, 32, 1); g.fillRect(0, 0, 1, 32); })),
    tints: [null, '#8cc864', '#f6e2b0', '#b8a088', '#e2c47e', '#dcd8d0'],
    hide: hideGround,
    zone(x, z, h) {
      const d = districtAt(x, z);
      if (d === 'sea' || d === 'beach' || d === 'pier' || h < 0.3) return SAND;
      if (d === 'rio') return riverDist(x, z) < CHANNEL.floor + CHANNEL.bank + 0.5 ? CONCRETE : PAVE;
      const ra = roadAt(x, z);
      if (ra.edge < 3.6 && ra.road && !['dirt', 'hill', 'pier', 'coast'].includes(ra.road.kind)) return PAVE; // sidewalks
      if (d === 'cerro' || d === 'oil') return slopeAt(x, z) > 0.55 ? ROCK : DRY;
      if (d === 'bulevar' || d === 'downtown' || d === 'industrial') return PAVE;
      return LAWN;
    },
  };
  scene.add(buildGround(ctx));
  const R = buildRoads(ctx);

  /* ---------- the pier: pilings, fascia, railings, the arch, the platform and the Ferris wheel ---------- */
  const wood = cm('p2wood', { color: 0x6a4e36 }), white = cm('p2white', { color: 0xf2f0ea }), deckMat = cm('p2deck', { map: PS1.tex(A.cv(32, 32, (g) => { g.fillStyle = '#8a6a4a'; g.fillRect(0, 0, 32, 32); g.fillStyle = '#4a3828'; for (let x = 0; x < 32; x += 4) g.fillRect(x, 0, 1, 32); })), rx: 1 / 3, ry: 1 / 3, po: 2 });
  const D = PIER.deck, pier = new T.Group(), pl = PIER.plat;
  const pile = (x, z) => { const m = new T.Mesh(new T.CylinderGeometry(0.28, 0.32, D + 6, 6), wood); m.position.set(x, D - (D + 6) / 2, z); pier.add(m); };
  for (let x = PIER.x0 + 1; x < PIER.x1; x += 7) for (const z of [-PIER.half + 0.6, 0, PIER.half - 0.6]) pile(x, z);
  for (let x = pl.x0 + 2; x < pl.x1; x += 8) for (let z = pl.z0 + 4; z < pl.z1; z += 8) pile(x, z);
  const beam = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), m = new T.Mesh(new T.BoxGeometry(L, 0.7, 0.3), wood); m.position.set((x0 + x1) / 2, D - 0.35, (z0 + z1) / 2); m.rotation.y = -Math.atan2(z1 - z0, x1 - x0); pier.add(m); };
  beam(PIER.x0, -PIER.half, PIER.x1, -PIER.half); beam(pl.x1, PIER.half, PIER.x1, PIER.half); beam(PIER.x0, -PIER.half, PIER.x0, PIER.half);
  beam(pl.x0, pl.z1, pl.x1, pl.z1); beam(pl.x0, pl.z0, pl.x0, pl.z1); beam(pl.x1, pl.z0, pl.x1, pl.z1);
  const deck = new T.Mesh(A.plane(pl.x1 - pl.x0, pl.z1 - pl.z0 + 1, 1, 1, 3, 3), deckMat); deck.position.set((pl.x0 + pl.x1) / 2, D + 0.02, (pl.z0 + pl.z1) / 2 - 0.5); pier.add(deck);
  // white wooden railings (solid: you can't fall off)
  const rail = (x0, z0, x1, z1) => {
    const L = Math.hypot(x1 - x0, z1 - z0), ry = -Math.atan2(z1 - z0, x1 - x0);
    for (const y of [0.55, 1.05]) { const m = new T.Mesh(new T.BoxGeometry(L, 0.1, 0.1), white); m.position.set((x0 + x1) / 2, D + y, (z0 + z1) / 2); m.rotation.y = ry; pier.add(m); }
    for (let t = 0; t <= L; t += 2.5) { const m = new T.Mesh(new T.BoxGeometry(0.14, 1.15, 0.14), white); m.position.set(x0 + ((x1 - x0) * t) / L, D + 0.57, z0 + ((z1 - z0) * t) / L); pier.add(m); }
    col.seg(x0, z0, x1, z1, 0.25);
  };
  rail(PIER.x0, -PIER.half, PIER.x1 - 1, -PIER.half); rail(pl.x1, PIER.half, PIER.x1 - 1, PIER.half); rail(PIER.x0, -PIER.half, PIER.x0, PIER.half);
  rail(pl.x0, PIER.half, pl.x0, pl.z1); rail(pl.x0, pl.z1, pl.x1, pl.z1); rail(pl.x1, pl.z1, pl.x1, PIER.half);
  // the arch over the entrance
  { const ax = PIER.x1 - 4, y0 = heightAt(ax, 0), m = new T.Group();
    for (const z of [-PIER.half - 0.6, PIER.half + 0.6]) { const p = new T.Mesh(new T.BoxGeometry(0.8, 8, 0.8), white); p.position.set(ax, y0 + 4, z); m.add(p); col.circle(ax, z, 0.5); }
    const sg = new T.Mesh(new T.PlaneGeometry(14, 2.2), cm('p2arch', { map: PS1.tex(A.cv(256, 40, (g) => { g.fillStyle = '#1a3a6a'; g.fillRect(0, 0, 256, 40); g.fillStyle = '#ffd84a'; g.font = 'bold 22px "Russo One", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('MUELLE DE SANTA LLANTA', 128, 21); }), { clamp: true }), side: T.DoubleSide }));
    sg.position.set(ax, y0 + 7.4, 0); sg.rotation.y = Math.PI / 2; m.add(sg);
    const top = new T.Mesh(new T.BoxGeometry(0.6, 0.5, 15), white); top.position.set(ax, y0 + 8.6, 0); m.add(top); pier.add(m); }
  scene.add(mergeStatic(pier));
  // the Ferris wheel: axis east-west, so you see it face-on from the boulevard
  const wheel = new T.Group(), WR = 13.5, hubY = D + 16, wx = (pl.x0 + pl.x1) / 2, wz = (pl.z0 + pl.z1) / 2 + 4;
  { const frame = new T.Group();
    for (const sx of [-2.2, 2.2]) for (const sz of [-1, 1]) { const L = Math.hypot(hubY - D, 7), m = new T.Mesh(new T.BoxGeometry(0.5, L, 0.5), white); m.position.set(wx + sx, D + (hubY - D) / 2, wz + sz * 3.5); m.rotation.x = -sz * Math.atan2(7, hubY - D); frame.add(m); }
    const hub = new T.Mesh(new T.CylinderGeometry(0.8, 0.8, 5, 8).rotateZ(Math.PI / 2), white); hub.position.set(wx, hubY, wz); frame.add(hub);
    scene.add(mergeStatic(frame)); col.circle(wx, wz, 4); }
  const rim = new T.Group(); rim.position.set(wx, hubY, wz); scene.add(rim);
  const NG = 14, gondolas = [];
  { const red = cm('p2red', { color: 0xe8322a }), parts = new T.Group();
    for (const sx of [-1.2, 1.2]) for (let k = 0; k < 28; k++) { const a = (k / 28) * Math.PI * 2, L = 2 * WR * Math.sin(Math.PI / 28), m = new T.Mesh(new T.BoxGeometry(0.3, 0.3, L + 0.1), red); m.position.set(sx, Math.cos(a + Math.PI / 28) * WR * Math.cos(Math.PI / 28), Math.sin(a + Math.PI / 28) * WR * Math.cos(Math.PI / 28)); m.rotation.x = a + Math.PI / 28; parts.add(m); }
    for (let k = 0; k < NG; k++) { const a = (k / NG) * Math.PI * 2, m = new T.Mesh(new T.BoxGeometry(0.18, WR, 0.18), white); m.position.set(0, (Math.cos(a) * WR) / 2, (Math.sin(a) * WR) / 2); m.rotation.x = a; parts.add(m); }
    rim.add(mergeStatic(parts));
    const GC = ['#ffd84a', '#3ac8c0', '#f25a8a', '#5aa8f0', '#7ad070', '#ff8a2a', '#b07ae0'];
    for (let k = 0; k < NG; k++) { const g = new T.Mesh(A.tint(new T.BoxGeometry(2.2, 1.7, 2), GC[k % GC.length]), cm('p2gond', { vertexColors: true })); scene.add(g); gondolas.push(g); } }
  updaters.push((t) => { const r0 = t * 0.12; rim.rotation.x = r0; gondolas.forEach((g, k) => { const a = (k / NG) * Math.PI * 2 + r0; g.position.set(wx, hubY + Math.cos(a) * WR - 1.3, wz + Math.sin(a) * WR); }); });

  /* ---------- the Río Seco: concrete headwalls with culverts where streets cross ---------- */
  const conc = cm('r2conc', { color: 0xc8c4bc }), hole = cm('r2hole', { color: 0x141210 });
  const segX = (a, b, c, d) => { const den = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]); if (Math.abs(den) < 1e-9) return null;
    const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / den, u = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / den;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { t, u } : null; };
  for (const r of roads) for (let i = 0; i < r.pts.length - 1; i++) for (let k = 0; k < RIVER.length - 1; k++) {
    const a = [r.pts[i].x, r.pts[i].z], b = [r.pts[i + 1].x, r.pts[i + 1].z], hit = segX(a, b, RIVER[k], RIVER[k + 1]); if (!hit) continue;
    const cx = a[0] + (b[0] - a[0]) * hit.t, cz = a[1] + (b[1] - a[1]) * hit.t, rp = r.pts[i], tx = rp.tx, tz = rp.tz;
    let ux = RIVER[k + 1][0] - RIVER[k][0], uz = RIVER[k + 1][1] - RIVER[k][1]; const ul = Math.hypot(ux, uz); ux /= ul; uz /= ul;
    const sn = Math.max(0.35, Math.abs(tx * uz - tz * ux)), off = (r.half + 1.5) / sn, roadY = rp.h, span = (2 * (CHANNEL.floor + CHANNEL.bank) + 6) / sn;
    for (const sd of [1, -1]) {
      const px = cx + ux * off * sd, pz = cz + uz * off * sd, fy = baseHeight(px + ux * 4 * sd, pz + uz * 4 * sd), H = roadY + 1 - fy, g = new T.Group();
      const w = new T.Mesh(new T.BoxGeometry(span, H, 1.2), conc); w.position.set(0, fy + H / 2, 0); g.add(w);
      for (const q of [-9, 0, 9]) { const o = new T.Mesh(new T.BoxGeometry(6, 3.6, 0.2), hole); o.position.set(q, fy + 1.8, sd * 0.68 * Math.sign(ux * -tz + uz * tx || 1)); g.add(o); }
      g.position.set(px, 0, pz); g.rotation.y = -Math.atan2(tz, tx); chunk(px, pz).g.add(g);
      col.seg(px - tx * span / 2, pz - tz * span / 2, px + tx * span / 2, pz + tz * span / 2, 0.8);
    }
  }

  /* ---------- the giant letters on El Cerro ---------- */
  const FONT = { S: [' ####', '#    ', '#    ', ' ### ', '    #', '    #', '#### '], A: [' ### ', '#   #', '#   #', '#####', '#   #', '#   #', '#   #'],
    N: ['#   #', '##  #', '# # #', '#  ##', '#   #', '#   #', '#   #'], T: ['#####', '  #  ', '  #  ', '  #  ', '  #  ', '  #  ', '  #  '], L: ['#    ', '#    ', '#    ', '#    ', '#    ', '#    ', '#####'] };
  { const cell = 2.2, step = 13.6, g = new T.Group(), txt = SIGN.text, letter = cm('s2white', { color: 0xffffff, fog: 0.35, boost: 1.1 }), post = cm('s2post', { color: 0x6a6460 });
    for (let i = 0; i < txt.length; i++) {
      const ch = FONT[txt[i]]; if (!ch) continue;
      const lx = SIGN.x + (i - (txt.length - 1) / 2) * step, base = Math.min(heightAt(lx - 5, SIGN.z), heightAt(lx + 5, SIGN.z)) + 1.8;
      for (let row = 0; row < 7; row++) for (let c = 0; c < 5; c++) if (ch[row][c] === '#') { const m = new T.Mesh(new T.BoxGeometry(cell, cell, 0.6), letter); m.position.set(lx + (c - 2) * cell, base + (6 - row) * cell + cell / 2, SIGN.z); g.add(m); }
      for (const px of [lx - 3.5, lx + 3.5]) { const m = new T.Mesh(new T.BoxGeometry(0.3, 9, 0.3), post); m.position.set(px, base + 2, SIGN.z - 1.4); g.add(m); }
      col.box(lx - 5.5, SIGN.z - 1.8, lx + 5.5, SIGN.z + 0.6);
    }
    scene.add(mergeStatic(g)); }

  /* ---------- the observatory on top of El Cerro ---------- */
  { const ox = OBSERVATORY.x, oz = OBSERVATORY.z, y = heightAt(ox, oz) - 0.3, g = new T.Group(), dome = cm('o2dome', { color: 0x6a7480, spec: 0.5 });
    const body = new T.Mesh(new T.BoxGeometry(30, 8, 12), white); body.position.set(ox, y + 4, oz); g.add(body);
    for (const [dx, r] of [[0, 6.2], [-13, 3.4], [13, 3.4]]) { const b = new T.Mesh(new T.CylinderGeometry(r, r, 3, 16), white); b.position.set(ox + dx, y + 9.5, oz); g.add(b); const d = new T.Mesh(new T.SphereGeometry(r, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), dome); d.position.set(ox + dx, y + 11, oz); g.add(d); }
    scene.add(mergeStatic(g)); col.box(ox - 15, oz - 6, ox + 15, oz + 6); }

  /* ---------- the summit: a roundabout around La Llanta de Oro, lowriders parked all around it ---------- */
  { const S = SUMMIT, y = heightAt(S.x, S.z), g = new T.Group();
    // the paved ring + the island (grass, a curb, palms)
    const ringTex = PS1.tex(A.cv(64, 64, (q) => { q.fillStyle = '#5c5a60'; q.fillRect(0, 0, 64, 64); for (let i = 0; i < 500; i++) { q.fillStyle = A.pick(rnd, ['#525056', '#68666c', '#5e5c62']); q.fillRect((rnd() * 64) | 0, (rnd() * 64) | 0, 1, 1); } }));
    const disc = new T.Mesh(new T.CircleGeometry(S.r, 48).rotateX(-Math.PI / 2), cm('sm_ring', { map: ringTex, rx: 1 / 4, ry: 1 / 4, po: 3 })); disc.position.set(S.x, y + 0.1, S.z); g.add(disc); // (above the hill road's end, which runs onto it)
    const island = new T.Mesh(new T.CylinderGeometry(S.island, S.island, 0.35, 32), cm('sm_grass', { color: 0x6aa84a })); island.position.set(S.x, y + 0.17, S.z); g.add(island);
    const curb = new T.Mesh(new T.CylinderGeometry(S.island + 0.3, S.island + 0.3, 0.3, 32, 1, true), cm('sm_curb', { color: 0xe8e4dc, side: T.DoubleSide })); curb.position.set(S.x, y + 0.15, S.z); g.add(curb);
    const ped = new T.Mesh(new T.BoxGeometry(3.2, 2, 2.4), cm('sm_ped', { color: 0xd8d0c0 })); ped.position.set(S.x, y + 1.2, S.z); g.add(ped);
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.6, pl = A.palm(e, 9 + rnd() * 3, 900 + k); pl.position.set(S.x + Math.cos(a) * (S.island - 2.5), y + 0.3, S.z + Math.sin(a) * (S.island - 2.5)); g.add(pl); }
    // papel picado: strings of little flags from a pole in the middle out to posts around the edge
    const pole = new T.Mesh(new T.CylinderGeometry(0.12, 0.15, 13, 6), lampMat); pole.position.set(S.x + 3.5, y + 6.5, S.z); g.add(pole);
    const flagM = cm('sm_flag', { vertexColors: true, side: T.DoubleSide }), FC = ['#ff4fa3', '#ffd84a', '#3ac8c0', '#7ad070', '#ff8a2a', '#b07ae0', '#e84a4a'];
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + 0.2, ex = S.x + Math.cos(a) * (S.r + 1), ez = S.z + Math.sin(a) * (S.r + 1);
      const post = new T.Mesh(new T.CylinderGeometry(0.1, 0.12, 6, 5), lampMat); post.position.set(ex, y + 3, ez); g.add(post); col.circle(ex, ez, 0.3);
      const ax = S.x + 3.5, az = S.z, ay = y + 12.8;
      for (let i = 1; i < 16; i++) {
        const t = i / 16, fx = ax + (ex - ax) * t, fz = az + (ez - az) * t, fy = ay + (y + 5.8 - ay) * t - Math.sin(t * Math.PI) * 1.6;
        const f = new T.Mesh(A.tint(new T.PlaneGeometry(0.7, 0.55), FC[(i + k) % FC.length]), flagM); f.position.set(fx, fy - 0.3, fz); f.rotation.y = -a + Math.PI / 2; g.add(f);
      }
    }
    scene.add(mergeStatic(g)); col.circle(S.x, S.z, S.island + 0.4);
    // La Llanta de Oro: a giant golden wire wheel on the pedestal, turning slowly
    const gold = cm('sm_gold', { color: 0xf2c440, emap: A.TX.gloss, emBoost: 0.5, spec: 0.9 }), chrome = cm('sm_chrome', { color: 0xdcdce4, emap: A.TX.gloss, emBoost: 0.6, spec: 1 });
    const wheel = new T.Group(); wheel.position.set(S.x, y + 7.2, S.z);
    { const w = new T.Group(), R = 4.6;
      w.add(new T.Mesh(new T.TorusGeometry(R, 0.42, 6, 32), gold));
      w.add(new T.Mesh(new T.TorusGeometry(R - 0.5, 0.18, 4, 32), chrome));
      w.add(new T.Mesh(new T.CylinderGeometry(0.9, 1.1, 1.2, 12).rotateX(Math.PI / 2), chrome));
      for (let k = 0; k < 36; k++) { const a = (k / 36) * Math.PI * 2, sp = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, R - 0.8, 3), gold); sp.position.set(Math.cos(a) * (R - 0.4) / 2, Math.sin(a) * (R - 0.4) / 2, (k % 2 ? 0.25 : -0.25)); sp.rotation.z = a - Math.PI / 2; sp.rotation.x = k % 2 ? 0.08 : -0.08; w.add(sp); }
      for (let k = 0; k < 3; k++) { const ear = new T.Mesh(new T.BoxGeometry(0.35, 1.6, 0.3), gold); ear.rotation.z = (k / 3) * Math.PI * 2; ear.position.z = 0.7; ear.translateY(0.9); w.add(ear); }
      wheel.add(mergeStatic(w)); }
    scene.add(wheel); updaters.push((t) => { wheel.rotation.z = t * 0.25; });
    // the lowriders: long, low, candy paint, whitewalls and gold wire rims; some showing off (front up, one on three wheels)
    const CANDY2 = [0x8a0a2a, 0x0a6a8a, 0x5a1a8a, 0xd8a020, 0x1a7a3a, 0xe8e8f0, 0x101018, 0xc84a1a, 0x2a3aa8];
    const wall = cm('lr_wall', { color: 0xf4f2ec }), tireM = cm('lr_tire', { color: 0x141216 }), glassM = cm('lr_glass', { color: 0x10141c, emap: A.TX.gloss, emBoost: 0.6 });
    const lowrider = (color) => {
      const c = new T.Group(), paint = cm('lr' + color, { color, emap: A.TX.gloss, emBoost: 0.55, spec: 0.8 });
      const body = new T.Mesh(new T.BoxGeometry(2.05, 0.62, 5.9), paint); body.position.y = 0.6; c.add(body);
      const cab = new T.Mesh(new T.BoxGeometry(1.8, 0.55, 2.4), glassM); cab.position.set(0, 1.18, 0.35); c.add(cab);
      const roof = new T.Mesh(new T.BoxGeometry(1.84, 0.08, 2.1), rnd() < 0.4 ? wall : paint); roof.position.set(0, 1.48, 0.4); c.add(roof);
      for (const z of [-2.98, 2.98]) { const b = new T.Mesh(new T.BoxGeometry(2.1, 0.22, 0.12), chrome); b.position.set(0, 0.42, z); c.add(b); }
      for (const [x, z] of [[-0.98, 1.85], [0.98, 1.85], [-0.98, -1.85], [0.98, -1.85]]) {
        const t = new T.Mesh(new T.CylinderGeometry(0.34, 0.34, 0.22, 10).rotateZ(Math.PI / 2), tireM); t.position.set(x, 0.34, z); c.add(t);
        const ww = new T.Mesh(new T.CylinderGeometry(0.27, 0.27, 0.23, 10).rotateZ(Math.PI / 2), wall); ww.position.set(x, 0.34, z); c.add(ww);
        const rim = new T.Mesh(new T.CylinderGeometry(0.19, 0.19, 0.25, 8).rotateZ(Math.PI / 2), gold); rim.position.set(x, 0.34, z); c.add(rim);
      }
      return c;
    };
    const entry = Math.atan2(-501 - S.z, 14 - S.x); // where the hill road comes in: keep it clear
    for (let k = 0; k < 14; k++) {
      const a = entry + 0.5 + (k / 14) * (Math.PI * 2 - 1.0), cx = S.x + Math.cos(a) * (S.r - 4), cz = S.z + Math.sin(a) * (S.r - 4);
      const car = lowrider(CANDY2[k % CANDY2.length]), lot = new T.Group(); lot.position.set(cx, y + 0.05, cz); lot.rotation.y = Math.atan2(S.x - cx, S.z - cz) + Math.PI; // nose to the island
      const pose = k % 4; if (pose === 1) { car.rotation.x = 0.16; car.position.y = 0.5; } else if (pose === 3) { car.rotation.x = 0.12; car.rotation.z = 0.12; car.position.y = 0.45; }
      lot.add(car); scene.add(mergeStatic(lot)); col.circle(cx, cz, 1.6);
    } }

  /* ---------- Los Pozos: pumpjacks (they rock) and tanks ---------- */
  const pumps = [];
  { const yel = cm('pj_yel', { color: 0xf2c23a }), gray = cm('pj_gray', { color: 0x6a6660 }), padM = cm('pj_pad', { color: 0xb8b2a8 }), spots = [];
    for (const name of ['Camino de los Pozos', 'Camino del Bombeo']) { const r = roads.find((q) => q.name === name); if (!r) continue;
      for (let s = 30, k = 0; s < r.len - 20; s += 48 + rnd() * 20, k++) { const p = roadPoint(r, s), sd = k % 2 ? 1 : -1; spots.push([p.x - p.tz * 14 * sd, p.z + p.tx * 14 * sd]); } }
    for (let i = 0; i < 40 && spots.length < 22; i++) { const x = 400 + rnd() * 280, z = -480 + rnd() * 520; if (districtAt(x, z) === 'oil' && roadAt(x, z).edge > 10) spots.push([x, z]); }
    for (const [x, z] of spots) {
      if (roadAt(x, z).edge < 4 || spots.some(([qx, qz]) => qx !== x && Math.hypot(qx - x, qz - z) < 14 && qx < x)) continue;
      const y = heightAt(x, z), ry = rnd() * Math.PI * 2, base = new T.Group(); base.position.set(x, y, z); base.rotation.y = ry;
      base.add(at(new T.Mesh(new T.BoxGeometry(9, 0.4, 3), padM), 0, 0.2, 0));
      for (const sz of [-1, 1]) { const leg = new T.Mesh(new T.BoxGeometry(0.3, 5.4, 0.3), gray); leg.position.set(0, 2.7, sz * 0.9); leg.rotation.x = sz * 0.16; base.add(leg); }
      const motor = new T.Mesh(new T.BoxGeometry(1.4, 1.2, 1.2), gray); motor.position.set(-4, 0.9, 0); base.add(motor);
      const rod = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 4, 4), gray); rod.position.set(4.3, 2, 0); base.add(rod);
      chunk(x, z).g.add(base); col.circle(x, z, 3);
      const beamG = new T.Group(); beamG.position.set(x, y + 5.4, z); beamG.rotation.y = ry;
      const bm = new T.Mesh(new T.BoxGeometry(8, 0.5, 0.45), yel); bm.position.x = 0.6; beamG.add(bm);
      const head = new T.Mesh(new T.BoxGeometry(0.7, 2.4, 0.6), yel); head.position.set(4.6, -0.6, 0); beamG.add(head);
      const cw = new T.Mesh(new T.BoxGeometry(1.2, 1.6, 0.8), gray); cw.position.set(-3.2, -0.8, 0); beamG.add(cw);
      scene.add(beamG); pumps.push({ g: beamG, ph: rnd() * 6, w: 0.9 + rnd() * 0.4 });
    }
    for (const [x, z] of [[600, -420], [620, -440], [640, -415]]) { const y = heightAt(x, z), t = new T.Mesh(new T.CylinderGeometry(7, 7, 9, 16), white); t.position.set(x, y + 4.5, z); chunk(x, z).g.add(t); col.circle(x, z, 7); } }
  updaters.push((t) => { for (const p of pumps) p.g.rotation.z = Math.sin(t * p.w + p.ph) * 0.3; });

  /* ---------- the beach: lifeguard towers, umbrellas ---------- */
  { const UMB = ['#e84a4a', '#ffd84a', '#3ac8c0', '#f25a8a', '#5aa8f0', '#ffffff'], um = cm('b2umb', { vertexColors: true });
    for (let z = -560; z < 470; z += 150) {
      if (Math.abs(z) < 40) continue; const x = coastX(z) + 34, y = heightAt(x, z), g = new T.Group(); g.position.set(x, y, z);
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const p = new T.Mesh(new T.BoxGeometry(0.15, 2.6, 0.15), white); p.position.set(a * 1.2, 1.3, b * 1.2); g.add(p); }
      g.add(at(new T.Mesh(A.tint(new T.BoxGeometry(3, 2.2, 3), rnd() < 0.5 ? '#7ac8e8' : '#ffd84a'), um), 0, 3.7, 0));
      g.add(at(new T.Mesh(new T.BoxGeometry(3.6, 0.2, 3.6), white), 0, 4.9, 0));
      chunk(x, z).g.add(g); col.circle(x, z, 1.8);
    }
    for (let i = 0; i < 70; i++) { const z = -520 + rnd() * 960, x = coastX(z) + 14 + rnd() * 50; if (Math.abs(z) < 16 || heightAt(x, z) < 0.3) continue;
      const g = new T.Group(); g.position.set(x, heightAt(x, z), z); g.add(at(new T.Mesh(new T.CylinderGeometry(0.04, 0.04, 2.2, 4), white), 0, 1.1, 0));
      const c = new T.Mesh(A.tint(new T.ConeGeometry(1.4, 0.6, 8), UMB[i % UMB.length]), um); c.position.y = 2.2; g.add(c); chunk(x, z).g.add(g); } }

  /* ---------- the car-show lot ---------- */
  { const y = heightAt(LOT.x, LOT.z) + 0.06, m = new T.Mesh(A.plane(LOT.w, LOT.d, 1, 1, 6, 6), cm('lot2', { map: PS1.tex(A.cv(64, 64, (g) => { g.fillStyle = '#5a585e'; g.fillRect(0, 0, 64, 64); for (let i = 0; i < 400; i++) { g.fillStyle = A.pick(rnd, ['#504e54', '#666468']); g.fillRect((rnd() * 64) | 0, (rnd() * 64) | 0, 1, 1); } g.fillStyle = '#f0f0e8'; g.fillRect(0, 0, 2, 40); })), po: 2 }));
    m.position.set(LOT.x, y, LOT.z); chunk(LOT.x, LOT.z).g.add(m);
    const ban = new T.Mesh(new T.PlaneGeometry(26, 3.4), cm('lot2ban', { map: PS1.tex(A.cv(256, 34, (g) => { g.fillStyle = '#e8322a'; g.fillRect(0, 0, 256, 34); g.fillStyle = '#ffffff'; g.font = 'bold 20px "Russo One", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('EXHIBICIÓN DE LOWRIDERS', 128, 18); }), { clamp: true }), side: T.DoubleSide }));
    ban.position.set(LOT.x, y + 6, LOT.z - LOT.d / 2 - 1); chunk(LOT.x, LOT.z).g.add(ban);
    for (const sx of [-13, 13]) { const p = new T.Mesh(new T.BoxGeometry(0.4, 7.7, 0.4), white); p.position.set(LOT.x + sx, y + 3.85, LOT.z - LOT.d / 2 - 1); chunk(LOT.x, LOT.z).g.add(p); col.circle(LOT.x + sx, LOT.z - LOT.d / 2 - 1, 0.4); } }

  /* ---------- the shops (their lots are kept free of buildings) ---------- */
  const shopF = shopFrames(SITES2, SHOPS2); ctx.reserved = shopF.map((f) => f.lot);
  const shops = buildShops(ctx, shopF); updaters.push((t) => shops.update(t));

  /* ---------- buildings ---------- */
  buildBuildings2(ctx, P);

  /* ---------- street life: palms, parked cars, trees in the park ---------- */
  for (const L of R.lightPos) P.trafficLights(L.x, L.z, L.wNS, L.wEW);
  const nearNode = (r, s, pad) => nodes.some((n) => n.members.some((m) => m.r === r && Math.abs(m.s - s) < m.clear + pad));
  const nearShop = (x, z, r = 13) => shopF.some((f) => Math.hypot(x - f.ex, z - f.ez) < r || Math.hypot(x - f.px, z - f.pz) < r);
  const palm = (x, z, h) => { if (roadAt(x, z).edge < 0.8 || nearShop(x, z, 10)) return; const pl = A.palm(e, h, (rnd() * 1e5) | 0); pl.position.set(x, heightAt(x, z), z); chunk(x, z).g.add(pl); col.circle(x, z, 0.35); };
  const CANDY = [0x7a1a2a, 0x1a6a7a, 0xc8a040, 0xf0f0f0, 0x18161c, 0x6aa8d8, 0x3a2a6a, 0x2a6a3a, 0xd85a2a];
  for (const r of roads) {
    if (r.kind === 'boulevard') for (let s = 10; s < r.len - 6; s += 16) { if (nearNode(r, s, 3)) continue; const p = roadPoint(r, s); for (const sd of [1, -1]) palm(p.x - p.tz * (r.half + 2.2) * sd, p.z + p.tx * (r.half + 2.2) * sd, 19 + rnd() * 7); }
    if (r.kind === 'coast') for (let s = 10; s < r.len - 6; s += 20) { if (nearNode(r, s, 3)) continue; const p = roadPoint(r, s), sd = p.tz > 0 ? 1 : -1; palm(p.x + p.tz * (r.half + 2.4) * sd, p.z - p.tx * (r.half + 2.4) * sd, 14 + rnd() * 7); }
    if (r.kind === 'avenue4') for (let s = 14; s < r.len - 8; s += 26) { if (nearNode(r, s, 3)) continue; const p = roadPoint(r, s), d = districtAt(p.x, p.z); if (d === 'industrial' || d === 'oil') continue; for (const sd of [1, -1]) palm(p.x - p.tz * (r.half + 2) * sd, p.z + p.tx * (r.half + 2) * sd, 11 + rnd() * 5); }
    if (r.kind === 'street') for (const side of [1, -1]) for (let s = 12; s < r.len - 10; s += 6.4 + rnd() * 3) {
      if (nearNode(r, s, 6) || rnd() < 0.45) continue;
      const p = roadPoint(r, s), x = p.x - p.tz * (r.half - 1.3) * side, z = p.z + p.tx * (r.half - 1.3) * side;
      if (nearShop(x, z)) continue;
      P.parked(x, z, Math.atan2(-p.tx * side, -p.tz * side), CANDY[Math.floor(rnd() * CANDY.length)]);
    }
  }
  { const leaf = cm('t2leaf', { vertexColors: true }), trunk = cm('t2trunk', { color: 0x5a4030 });
    for (let i = 0; i < 260; i++) { const x = -360 + rnd() * 460, z = 262 + rnd() * 220; if (districtAt(x, z) !== 'parque' || roadAt(x, z).edge < 5) continue;
      if (rnd() < 0.4) { palm(x, z, 9 + rnd() * 6); continue; }
      const g = new T.Group(); g.position.set(x, heightAt(x, z), z); g.add(at(new T.Mesh(new T.BoxGeometry(0.4, 3, 0.4), trunk), 0, 1.5, 0));
      for (let k = 0; k < 3; k++) { const b = new T.Mesh(A.tint(new T.IcosahedronGeometry(2 + rnd(), 0), A.pick(rnd, ['#4a7a34', '#5a8a3a', '#3e6a30'])), leaf); b.position.set((rnd() - 0.5) * 2, 4 + rnd() * 1.4, (rnd() - 0.5) * 2); g.add(b); }
      chunk(x, z).g.add(g); col.circle(x, z, 0.4); } }
  updaters.push(P.finish(scene));

  /* ---------- merge static geometry per area ---------- */
  for (const { g } of chunks.values()) { mergeStatic(g); scene.add(g); }
  for (const { g } of bchunks.values()) { mergeStatic(g); scene.add(g); }

  /* ---------- edges: the sea (open where the pier goes out) and the map bounds ---------- */
  for (let z = BOUNDS.z0; z < BOUNDS.z1; z += 8) { // (the pier's own railings close the gap where it crosses the line)
    const a = z, b = z + 8, h = PIER.half;
    if (b <= -h || a >= h) col.seg(coastX(a) - 5, a, coastX(b) - 5, b, 1);
    else { if (a < -h) col.seg(coastX(a) - 5, a, coastX(-h) - 5, -h, 1); if (b > h) col.seg(coastX(h) - 5, h, coastX(b) - 5, b, 1); }
  }
  col.box(-2000, -2000, BOUNDS.x0, 2000); col.box(BOUNDS.x1, -2000, 2000, 2000); col.box(-2000, -2000, 2000, BOUNDS.z0); col.box(-2000, BOUNDS.z1, 2000, 2000);

  scene.updateMatrixWorld(true);
  const batch = makeStreakBatch(e, A.TX.streak, []); scene.add(batch.mesh);
  return {
    scene, env: e, col, streaks, lights: R.lightPos, lightState: P.lightState, sky, buildings: [], kept: [], glowMats: [],
    shops,
    day: true, bloomThreshold: 0.97, lift: 0x000000,
    update(t, dt, camera) { sky.update(camera, t); for (const u of updaters) u(t, dt); batch.update(camera); },
  };
}
