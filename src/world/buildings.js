/* buildings.js — lots along the actual streets, styled by district:
   downtown mid-rises and towers, Rambla hotels, Barrio Color conventillos, port warehouses + containers,
   pitched-roof houses on the hills. An occupancy grid keeps buildings off streets and off each other. */
import * as THREE from 'three';
import { roads, roadPoint, roadAt, heightAt, districtAt } from './terrain.js';
import { MAP, PLAZA, STRIP, MIRADOR, FARO, ALTO } from './plan.js';

const T = THREE;
const WALLS = ['#f2b8d0', '#a8e6cf', '#e6dcf5', '#ffd2b0', '#c9b6f0', '#b8e4f0', '#f6e6a8'];
const NEON = [0x2de2e6, 0xff4fa3, 0xffa53a, 0xb070ff, 0x9bff6a];
const NEON_CSS = ['#2de2e6', '#ff4fa3', '#ffb347', '#b070ff', '#b8ff5a'];
const SIGNS = [['Kiosco 24hs', 0], ['Farmacia', 1], ['Pizzería', 0], ['Bar La Ola', 0], ['Motel Luna', 0], ['Parrilla', 0], ['GOMERÍA', 1],
  ['Lavadero', 0], ['Disco Nova', 0], ['Club Mar', 0], ['REMISES', 1], ['Heladería', 0], ['Rotisería', 0], ['VIDEOCLUB', 1], ['Cyber 2000', 1],
  ['Locutorio', 0], ['Tango Bar', 0], ['Hotel Sol', 0], ['Fernet & Co', 0], ['LUBRICENTRO', 1]];
const HOTELS = [['Hotel Coral', '#ff4fa3', '#f2b8d0', 0x2de2e6], ['Miramar', '#2de2e6', '#a8e6cf', 0xff4fa3], ['La Palma', '#ffb347', '#e6dcf5', 0xb070ff],
  ['Neptuno', '#2de2e6', '#c9b6f0', 0xffa53a], ['Flamingo', '#ff4fa3', '#ffd2b0', 0x2de2e6], ['Las Olas', '#b8ff5a', '#b8e4f0', 0xff4fa3], ['Gran Hotel Bahía', '#ffb347', '#f6e6a8', 0x2de2e6]];
const LA_BOCA = ['#e8452c', '#f2c12e', '#2e86de', '#27ae60', '#e84393', '#00cec9', '#fd9644', '#a55eea', '#f6f1e7'];
const ROOFS = ['#9a3a2a', '#b0503a', '#6a3a3a', '#5a5a6a', '#8a4a3a'];
const BOX_COLORS = ['#c8242c', '#2e86de', '#27ae60', '#f2c12e', '#e8662c', '#6a3a8a', '#8a8a96', '#1a6a7a'];

export function buildBuildings(ctx, P) {
  const { e, A, col, chunk } = ctx, TX = A.TX, cm = (k, o) => A.cm(e, k, o), rnd = A.rng(2027);
  const OC = 2, ONX = Math.ceil((MAP.x1 - MAP.x0) / OC), ONZ = Math.ceil((MAP.z1 - MAP.z0) / OC), occ = new Uint8Array(ONX * ONZ);
  const roof = cm('roof', { color: 0x2a2236 }), plain = A.plainMat(e);
  let nBoards = 0, count = 0;

  // ---- footprints: oriented rects (center, size, yaw so that local +Z faces the street) ----
  const corners = (f) => {
    const c = Math.cos(f.rot), s = Math.sin(f.rot), out = [];
    for (const [lx, lz] of [[-f.w / 2, -f.d / 2], [f.w / 2, -f.d / 2], [f.w / 2, f.d / 2], [-f.w / 2, f.d / 2]]) out.push([f.cx + lx * c + lz * s, f.cz - lx * s + lz * c]);
    return out;
  };
  const cellsOf = (f, pad = 0) => {
    const cs = corners({ ...f, w: f.w + pad * 2, d: f.d + pad * 2 }), xs = cs.map((p) => p[0]), zs = cs.map((p) => p[1]), out = [];
    const c = Math.cos(f.rot), s = Math.sin(f.rot);
    for (let i = Math.floor((Math.min(...xs) - MAP.x0) / OC); i <= Math.ceil((Math.max(...xs) - MAP.x0) / OC); i++)
      for (let j = Math.floor((Math.min(...zs) - MAP.z0) / OC); j <= Math.ceil((Math.max(...zs) - MAP.z0) / OC); j++) {
        if (i < 0 || j < 0 || i >= ONX || j >= ONZ) return null;
        const x = MAP.x0 + i * OC - f.cx, z = MAP.z0 + j * OC - f.cz, lx = x * c - z * s, lz = x * s + z * c;
        if (Math.abs(lx) <= f.w / 2 + pad && Math.abs(lz) <= f.d / 2 + pad) out.push(j * ONX + i);
      }
    return out;
  };
  const reserveCircle = (x, z, r) => { for (let i = Math.floor((x - r - MAP.x0) / OC); i <= Math.ceil((x + r - MAP.x0) / OC); i++) for (let j = Math.floor((z - r - MAP.z0) / OC); j <= Math.ceil((z + r - MAP.z0) / OC); j++) if (i >= 0 && j >= 0 && i < ONX && j < ONZ && Math.hypot(MAP.x0 + i * OC - x, MAP.z0 + j * OC - z) < r) occ[j * ONX + i] = 1; };
  const reserveRect = (x0, z0, x1, z1) => { for (let i = Math.floor((x0 - MAP.x0) / OC); i <= Math.ceil((x1 - MAP.x0) / OC); i++) for (let j = Math.floor((z0 - MAP.z0) / OC); j <= Math.ceil((z1 - MAP.z0) / OC); j++) if (i >= 0 && j >= 0 && i < ONX && j < ONZ) occ[j * ONX + i] = 1; };
  reserveCircle(PLAZA.x, PLAZA.z, 62); reserveRect(STRIP.x - 40, STRIP.z0 - 4, STRIP.x + 40, STRIP.z1 + 4);
  reserveCircle(MIRADOR.x, MIRADOR.z, 52); reserveCircle(FARO.x, FARO.z, 38); reserveCircle(ALTO.x, ALTO.z, 34); reserveRect(-480, -540, -322, -326);
  // container yard between the quay and the warehouses
  const cGeo = new T.BoxGeometry(2.5, 2.6, 12), cMat = cm('container', { vertexColors: true, color: 0xffffff });
  for (let z = -452; z < -338; z += 14) for (let x = -306; x < -252; x += 3.4) {
    if (rnd() < 0.25 || roadAt(x, z).edge < 4) continue;
    const stack = 1 + Math.floor(rnd() * 3);
    for (let k = 0; k < stack; k++) { const c = new T.Mesh(A.tint(cGeo.clone(), A.pick(rnd, BOX_COLORS)), cMat); c.position.set(x, heightAt(x, z) + 1.3 + k * 2.6, z); chunk(x, z).g.add(c); }
    col.box(x - 1.25, z - 6, x + 1.25, z + 6);
  }
  reserveRect(-310, -458, -250, -334);
  for (const [x, z, r] of ctx.reserved || []) reserveCircle(x, z, r); // shop lots

  function fits(f, minEdge, okDistrict) {
    const pts = [...corners(f), [f.cx, f.cz]];
    for (const [x, z] of pts) { if (roadAt(x, z).edge < minEdge) return false; if (!okDistrict(districtAt(x, z))) return false; }
    const cells = cellsOf(f, 1); if (!cells) return false;
    for (const k of cells) if (occ[k]) return false;
    const hs = pts.map(([x, z]) => heightAt(x, z)); if (Math.max(...hs) - Math.min(...hs) > 7) return false;
    return true;
  }
  function claim(f) {
    for (const k of cellsOf(f)) occ[k] = 1;
    const axis = Math.abs(Math.sin(f.rot * 2)) < 0.02, cs = corners(f);
    if (axis) col.box(Math.min(...cs.map((p) => p[0])), Math.min(...cs.map((p) => p[1])), Math.max(...cs.map((p) => p[0])), Math.max(...cs.map((p) => p[1])));
    else for (let k = 0; k < 4; k++) { const a = cs[k], b = cs[(k + 1) % 4]; col.seg(a[0], a[1], b[0], b[1], 0.1); }
  }
  // ground under a footprint: front-door height, and how far the box must reach down
  const groundOf = (f) => { const cs = corners(f), fx = f.cx + Math.sin(f.rot) * f.d / 2, fz = f.cz + Math.cos(f.rot) * f.d / 2, yF = heightAt(fx, fz); return { yF, sink: yF - Math.min(yF, ...cs.map(([x, z]) => heightAt(x, z))) + 0.4 }; };
  const place = (f, g) => {
    const { yF, sink } = groundOf(f); g.position.set(f.cx, yF, f.cz); g.rotation.y = f.rot; count++;
    if (ctx.bchunk) { ctx.bchunk(f.cx, f.cz).g.add(g); ctx.addBuilding(g, f.cx, f.cz, yF - sink); } else chunk(f.cx, f.cz).g.add(g);
    return g;
  };
  const worldOf = (g, x, y, z) => new T.Vector3(x, y, z).applyMatrix4(g.updateMatrixWorld() || g.matrixWorld);

  /* ---------- styles (local frame: front face at +Z) ---------- */
  function deco(f, o) {
    const g = new T.Group(), { sink } = groundOf(f), seed = 50 + (count % 3), wall = A.wallMat(e, seed);
    const b = new T.Mesh(A.tint(A.boxGeo(f.w, o.h + sink, f.d, 12), o.wall), [wall, wall, roof, roof, wall, wall]); b.position.y = -sink; g.add(b);
    if (o.h > 13) { const c = new T.Mesh(A.tint(A.boxGeo(f.w * 0.5, 2.4, f.d * 0.5, 12), o.wall), plain); c.position.y = o.h; g.add(c); }
    for (const [sx, sz, px, pz] of [[f.w, 0.14, 0, -f.d / 2 - 0.08], [f.w, 0.14, 0, f.d / 2 + 0.08], [0.14, f.d, -f.w / 2 - 0.08, 0], [0.14, f.d, f.w / 2 + 0.08, 0]]) {
      const s = A.strip(e, sx, 0.14, sz, o.trim); s.position.set(px, o.h - 0.35, pz); g.add(s);
    }
    const band = A.strip(e, f.w, 0.12, 0.12, o.trim2); band.position.set(0, 4.4, f.d / 2 + 0.08); g.add(band);
    const lob = new T.Mesh(new T.PlaneGeometry(Math.min(10, f.w * 0.4), 3), cm('lobby', { color: 0xffc98a, lit: false, boost: 1.3 })); lob.position.set(0, 1.6, f.d / 2 + 0.03); g.add(lob);
    place(f, g);
    if (o.sign) {
      const sg = A.neonSign(e, o.sign, o.signColor, Math.min(f.w * 0.7, 14), o.signBlock ? { font: '"Russo One", sans-serif', fill: true, scale: 0.55 } : {});
      sg.position.set(0, Math.min(o.h - 2.5, 6.6), f.d / 2 + 0.2); g.add(sg); if (rnd() < 0.08) P.flicker(sg);
      e.pool.push({ pos: worldOf(g, 0, 5, f.d / 2 + 3), color: new T.Color(o.signColor), range: 15, intensity: 0.7 });
    }
    if (o.h >= 9 && rnd() < 0.45) P.blade(g, (rnd() < 0.5 ? -1 : 1) * Math.max(0, f.w / 2 - 2.5), Math.max(4.2, Math.min(o.h - 3.3, 7.5)), f.d / 2, 0, Math.floor(rnd() * 8));
    if (o.h > 14 && nBoards < 18 && rnd() < 0.22) { nBoards++; P.billboard(g, 0, o.h + 0.1, 0, 0, nBoards); }
    claim(f);
  }
  function tower(f, o) {
    const g = new T.Group(), { sink } = groundOf(f), m = cm('towerNear', { map: TX.towerMap, emap: TX.towerEm, emBoost: 1.4 });
    const b = new T.Mesh(A.boxGeo(f.w, o.h + sink, f.d, 10, 12), [m, m, roof, roof, m, m]); b.position.y = -sink; g.add(b);
    if (o.h > 40) { const c = new T.Mesh(A.boxGeo(f.w * 0.6, 6, f.d * 0.6, 10, 12), [m, m, roof, roof, m, m]); c.position.y = o.h; g.add(c); }
    place(f, g); const top = worldOf(g, 0, o.h + (o.h > 40 ? 6.6 : 0.6), 0); chunk(f.cx, f.cz).red.push(top.x, top.y, top.z);
    if (o.h > 30 && nBoards < 18 && rnd() < 0.15) { nBoards++; P.billboard(g, 0, o.h + 0.1, 0, 0, nBoards); }
    claim(f);
  }
  let hotelN = 0;
  function hotel(f) {
    const [name, sc, wall, trim] = HOTELS[hotelN++ % HOTELS.length];
    const H = A.hotel(e, { w: f.w, d: f.d, h: 14 + rnd() * 14, wall, trim, sign: name, signColor: sc, seed: 21 + (hotelN % 3), awning: trim });
    const g = new T.Group(); H.g.rotation.y = Math.PI / 2; g.add(H.g); place(f, g); g.updateMatrixWorld(true);
    H.lights.forEach((l) => e.pool.push({ ...l, pos: l.pos.clone().applyMatrix4(H.g.matrixWorld) }));
    claim(f);
  }
  const chapa = P.chapaMats;
  function conv(f) {
    const g = new T.Group(), { sink } = groundOf(f), floors = 2 + (rnd() < 0.45 ? 1 : 0), mat = A.pick(rnd, chapa);
    for (let k = 0; k < floors; k++) {
      const y0 = k === 0 ? -sink : k * 3.1, hh = k === 0 ? 3.1 + sink : 3.1;
      const b = new T.Mesh(A.tint(A.boxGeo(f.w, hh, f.d, 6), A.pick(rnd, LA_BOCA)), [mat, mat, roof, roof, mat, mat]); b.position.y = y0; g.add(b);
      if (k > 0) {
        const slab = new T.Mesh(A.tint(new T.BoxGeometry(f.w * 0.6, 0.15, 1.1), A.pick(rnd, LA_BOCA)), plain); slab.position.set(0, k * 3.1, f.d / 2 + 0.55); g.add(slab);
        const rail = new T.Mesh(A.tint(new T.BoxGeometry(f.w * 0.6, 0.9, 0.06), 0x1a1418), plain); rail.position.set(0, k * 3.1 + 0.5, f.d / 2 + 1.08); g.add(rail);
      }
    }
    if (rnd() < 0.5) { const tank = new T.Mesh(new T.CylinderGeometry(0.7, 0.7, 1.3, 8), cm('tank', { color: 0x8a8898 })); tank.position.set((rnd() - 0.5) * f.w * 0.4, floors * 3.1 + 0.65, (rnd() - 0.5) * f.d * 0.4); g.add(tank); }
    place(f, g); claim(f);
  }
  function warehouse(f) {
    const g = new T.Group(), { sink } = groundOf(f), h = 8 + rnd() * 4, mat = A.pick(rnd, chapa);
    const body = new T.Mesh(A.tint(A.boxGeo(f.w, h + sink, f.d, 6), A.pick(rnd, ['#8a8a96', '#6a7a8a', '#9a7a5a', '#5a6a5a', '#7a5a6a'])), [mat, mat, roof, roof, mat, mat]); body.position.y = -sink; g.add(body);
    const door = new T.Mesh(new T.PlaneGeometry(Math.min(7, f.w * 0.4), 5.5), cm('door', { color: 0x1a1620 })); door.position.set(0, 2.75, f.d / 2 + 0.03); g.add(door);
    const lampBox = new T.Mesh(new T.BoxGeometry(0.8, 0.2, 0.4), cm('lampHead', { color: 0xffa040, lit: false, boost: 2.4 })); lampBox.position.set(0, 6.2, f.d / 2 + 0.4); g.add(lampBox);
    place(f, g); e.pool.push({ pos: worldOf(g, 0, 5.5, f.d / 2 + 3), color: new T.Color(0xffa040), range: 14, intensity: 0.7 }); claim(f);
  }
  const roofGeo = (w, d, rh) => { // gabled roof, ridge along local X
    const g = new T.BufferGeometry(), x = w / 2 + 0.4, z = d / 2 + 0.5;
    const v = [-x, 0, -z, x, 0, -z, x, rh, 0, -x, rh, 0, -x, 0, z, x, 0, z, x, rh, 0, -x, rh, 0, -x, 0, -z, -x, rh, 0, -x, 0, z, x, 0, -z, x, 0, z, x, rh, 0];
    g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setIndex([0, 3, 2, 0, 2, 1, 4, 5, 6, 4, 6, 7, 8, 10, 9, 11, 12, 13]); g.computeVertexNormals();
    g.setAttribute('uv', new T.Float32BufferAttribute(new Array(v.length / 3 * 2).fill(0), 2)); return g;
  };
  function house(f) {
    const g = new T.Group(), { sink } = groundOf(f), floors = rnd() < 0.35 ? 2 : 1, h = floors * 3.1, wall = A.wallMat(e, 60 + (count % 3));
    const body = new T.Mesh(A.tint(A.boxGeo(f.w, h + sink, f.d, 6), A.pick(rnd, WALLS)), [wall, wall, roof, roof, wall, wall]); body.position.y = -sink; g.add(body);
    const rf = new T.Mesh(A.tint(roofGeo(f.w, f.d, 2.2), A.pick(rnd, ROOFS)), cm('roofTint', { vertexColors: true, side: T.DoubleSide })); rf.position.y = h; g.add(rf);
    const porch = new T.Mesh(new T.BoxGeometry(0.3, 0.3, 0.3), cm('porch', { color: 0xffc070, lit: false, boost: 2 })); porch.position.set(f.w * 0.25, 2.4, f.d / 2 + 0.2); g.add(porch);
    place(f, g); claim(f);
    if (rnd() < 0.55) { const back = worldOf(g, (rnd() - 0.5) * f.w, 0, -f.d / 2 - 4); if (roadAt(back.x, back.z).edge > 4) { if (rnd() < 0.5) P.jacaranda(back.x, back.z, 0.9); else { const p = A.palm(e, 6 + rnd() * 4, 800 + count); p.position.set(back.x, heightAt(back.x, back.z), back.z); chunk(back.x, back.z).g.add(p); col.circle(back.x, back.z, 0.3); } } }
  }

  /* ---------- frontage along every street ---------- */
  const urban = (d) => d === 'downtown' || d === 'seafront';
  const rules = {
    downtown: { sw: 4, w: [14, 22], d: [14, 22], gap: [1, 3], ok: urban, make: (f, d) => (rnd() < 0.24 && d !== 'seafront' ? tower(f, { h: 28 + rnd() * 52 }) : decoRand(f, d)) },
    seafront: { sw: 5, w: [14, 22], d: [14, 20], gap: [1, 4], ok: urban, make: (f, d) => decoRand(f, d) },
    rambla: { sw: 6, w: [24, 32], d: [16, 21], gap: [2, 5], ok: (d) => d === 'seafront' || d === 'downtown', make: (f) => hotel(f) },
    barrio: { sw: 2, w: [6, 9], d: [10, 13], gap: [0, 0.4], ok: (d) => d === 'barrio', make: (f) => conv(f) },
    port: { sw: 3, w: [28, 44], d: [18, 24], gap: [3, 8], ok: (d) => d === 'port', make: (f) => warehouse(f) },
    hills: { sw: 3.5, w: [9, 12], d: [8, 10], gap: [2, 7], ok: (d) => d === 'hills' || d === 'headland', make: (f) => house(f) },
  };
  function decoRand(f, d) {
    const k = Math.floor(rnd() * 100), s = rnd() < 0.45 ? SIGNS[k % SIGNS.length] : null, near = Math.hypot(f.cx - PLAZA.x, f.cz - PLAZA.z);
    deco(f, { h: (d === 'seafront' ? 9 : 11) + rnd() * (near < 200 ? 18 : 12), wall: WALLS[k % WALLS.length], trim: NEON[k % NEON.length], trim2: NEON[(k + 2) % NEON.length],
      sign: s && s[0], signBlock: s && s[1], signColor: NEON_CSS[(k + 1) % NEON_CSS.length] });
  }
  const rangeR = ([a, b]) => a + rnd() * (b - a);
  for (const r of roads) for (const side of [1, -1]) {
    for (let s = 4 + rnd() * 6; s < r.len - 4;) {
      const p = roadPoint(r, s), nx = -p.tz * side, nz = p.tx * side;
      let d = districtAt(p.x + nx * (r.half + 14), p.z + nz * (r.half + 14));
      if (d === 'downtown' || d === 'seafront') d = r.kind === 'rambla' ? 'rambla' : d;
      const R = rules[d];
      if (!R) { s += 8; continue; }
      const w = rangeR(R.w), dd = rangeR(R.d), q = roadPoint(r, s + w / 2), qx = -q.tz * side, qz = q.tx * side;
      const f = { cx: q.x + qx * (r.half + R.sw + dd / 2), cz: q.z + qz * (r.half + R.sw + dd / 2), w, d: dd, rot: Math.atan2(-qx, -qz) };
      if (fits(f, R.sw - 0.6, R.ok)) { R.make(f, d); s += w + rangeR(R.gap); } else s += 3;
    }
  }
  /* ---------- fill: block interiors ---------- */
  for (let x = MAP.x0 + 10; x < MAP.x1 - 10; x += 22) for (let z = MAP.z0 + 10; z < MAP.z1 - 10; z += 22) {
    const d = districtAt(x, z), jx = x + (rnd() - 0.5) * 8, jz = z + (rnd() - 0.5) * 8;
    if (d === 'downtown' && roadAt(jx, jz).edge > 12) { const f = { cx: jx, cz: jz, w: 16, d: 16, rot: 0 }; if (fits(f, 10, (q) => q === 'downtown')) tower(f, { h: 32 + rnd() * 50 }); }
    else if (d === 'barrio' && roadAt(jx, jz).edge > 6) { const f = { cx: jx, cz: jz, w: 7 + rnd() * 2, d: 10, rot: rnd() < 0.5 ? 0 : Math.PI }; if (fits(f, 5, (q) => q === 'barrio')) conv(f); }
    else if (d === 'hills' && roadAt(jx, jz).edge > 12 && roadAt(jx, jz).edge < 90 && rnd() < 0.7) { const f = { cx: jx, cz: jz, w: 10, d: 9, rot: rnd() * Math.PI * 2 }; if (fits(f, 10, (q) => q === 'hills')) house(f); }
    else if ((d === 'hills' || d === 'headland') && roadAt(jx, jz).edge > 6 && rnd() < 0.3) {
      if (rnd() < 0.5) P.jacaranda(jx, jz, 0.8 + rnd() * 0.4); else { const p = A.palm(e, 6 + rnd() * 5, 900 + count + Math.floor(jx)); p.position.set(jx, heightAt(jx, jz), jz); chunk(jx, jz).g.add(p); col.circle(jx, jz, 0.3); }
    }
  }
  return { count, reserveCircle };
}
