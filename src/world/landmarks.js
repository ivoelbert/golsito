/* landmarks.js — Plaza de la Fuente (roundabout), Pasaje Neón (covered casino strip),
   El Mirador (hilltop lookout), El Faro (lighthouse) and the port (cranes + a docked ship). */
import * as THREE from 'three';
import { PS1 } from '../engine/ps1.js';
import { ASSETS } from '../engine/assets.js';
import { heightAt, roads, roadAt } from './terrain.js';

const T = THREE;
const PLAZA_R = 26, ISLAND_R = 14.5;
// colliders + pool lights for things built around a local origin
const offsetCol = (col, ox, oz) => ({
  box: (a, b, c, d) => col.box(a + ox, b + oz, c + ox, d + oz), circle: (x, z, r) => col.circle(x + ox, z + oz, r),
  seg: (a, b, c, d, r) => col.seg(a + ox, b + oz, c + ox, d + oz, r),
});
const shiftPool = (e, from, ox, oy, oz) => { for (let i = from; i < e.pool.length; i++) e.pool[i].pos.add(new T.Vector3(ox, oy, oz)); };

const uvScale = (geo, su, sv) => { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv); return geo; };
export function points(positions, color, size) {
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  return new T.Points(geo, new T.PointsMaterial({ map: ASSETS.TX.halo, size, color, blending: T.AdditiveBlending, transparent: true, depthWrite: false }));
}

// A corner building on the plaza: main block + round deco tower on the corner with the sign.
function cornerBuilding(ctx, sx, sz, o) {
  const { e, A, col } = ctx, g = new T.Group();
  const W = 30, D = 30, n0 = 27;
  const x0 = sx > 0 ? n0 : -n0 - W, x1 = x0 + W, z0 = sz > 0 ? n0 : -n0 - D, z1 = z0 + D;
  const wall = A.wallMat(e, o.seed);
  const roof = A.cm(e, 'roof', { color: 0x2a2236 });
  const main = new T.Mesh(A.tint(A.boxGeo(W, o.h + 3, D, 12), o.wall), [wall, wall, roof, roof, wall, wall]);
  main.position.set((x0 + x1) / 2, -3, (z0 + z1) / 2); g.add(main);
  const tx = sx * (n0 + 4), tz = sz * (n0 + 4), TR = 6.2;
  const tower = new T.Mesh(A.tint(new T.CylinderGeometry(TR, TR, o.h + 5, 16, 4), o.wall), A.plainMat(e));
  tower.position.set(tx, (o.h + 5) / 2, tz); g.add(tower);
  for (let y = 5; y < o.h + 5; y += 5) {
    const ring = new T.Mesh(A.tint(new T.CylinderGeometry(TR + 0.06, TR + 0.06, 0.18, 16, 1, true), o.trim), A.cm(e, 'stripTint/2.4', { lit: false, boost: 2.4, vertexColors: true }));
    ring.position.set(tx, y, tz); g.add(ring);
  }
  const dx = -sx, dz = -sz, len = Math.hypot(dx, dz);
  const sign = A.neonSign(e, o.sign, o.signColor, 13, o.signOpts || {});
  sign.position.set(tx + (dx / len) * (TR + 0.4), o.h * 0.55, tz + (dz / len) * (TR + 0.4));
  sign.rotation.y = Math.atan2(dx, dz); g.add(sign);
  // roofline trims on the two plaza-facing sides
  const fx = sx > 0 ? x0 - 0.08 : x1 + 0.08, fz = sz > 0 ? z0 - 0.08 : z1 + 0.08;
  const t1 = A.strip(e, 0.14, 0.14, D, o.trim); t1.position.set(fx, o.h - 0.4, (z0 + z1) / 2); g.add(t1);
  const t2 = A.strip(e, W, 0.14, 0.14, o.trim); t2.position.set((x0 + x1) / 2, o.h - 0.4, fz); g.add(t2);
  col.box(x0, z0, x1, z1); col.circle(tx, tz, TR);
  const lp = new T.Vector3(tx + (dx / len) * (TR + 5), 6, tz + (dz / len) * (TR + 5));
  e.pool.push({ pos: lp, color: new T.Color(o.signColor), range: 18, intensity: 0.8 });
  const st = A.streak(e, o.signColor, 18, 3.4, 0.6); st.position.set(tx + (dx / len) * 14, 0.05, tz + (dz / len) * 14); ctx.streaks.push(st); g.add(st);
  if (ctx.reserve) ctx.reserve((x0 + x1) / 2, (z0 + z1) / 2);
  return g;
}

export function buildPlaza(ctx0, at) {
  const ctx = { ...ctx0, col: offsetCol(ctx0.col, at.x, at.z) }, { e, A, col } = ctx, TX = A.TX, g = new T.Group(), pool0 = e.pool.length;
  const flat = (geo, m, y) => { geo.rotateX(-Math.PI / 2); const o = new T.Mesh(geo, m); o.position.y = y; g.add(o); return o; };
  flat(new T.RingGeometry(0.1, PLAZA_R, 40, 6), A.cm(e, 'plazaAsphalt', { map: TX.asphalt, rx: 9, ry: 9, po: 2 }), 0);
  flat(new T.RingGeometry(0.1, ISLAND_R, 28, 4), A.cm(e, 'islandTop', { map: TX.sidewalk, rx: 14, ry: 14 }), 0.12);
  const curb = new T.Mesh(new T.CylinderGeometry(ISLAND_R, ISLAND_R, 0.12, 28, 1, true), A.cm(e, 'curb', { color: 0x8a7a90 }));
  curb.position.y = 0.06; g.add(curb);
  const dashM = A.cm(e, 'dash', { color: 0xd8d2c8, po: 3 });
  for (let k = 0; k < 44; k++) {
    const a = (k / 44) * Math.PI * 2, d = new T.Mesh(new T.BoxGeometry(0.15, 0.02, 1.4), dashM);
    d.position.set(Math.cos(a) * 20.5, 0.01, Math.sin(a) * 20.5); d.rotation.y = -a; g.add(d);
  }
  // fountain
  const stone = A.cm(e, 'stone', { color: 0xd8c8dc });
  const cyl = (rt, rb, h, y, seg = 20) => { const o = new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg), stone); o.position.y = y; g.add(o); };
  cyl(6.3, 6.5, 0.7, 0.55); cyl(0.6, 0.8, 2.4, 1.9, 10); cyl(2.6, 1.0, 0.5, 3.1, 16); cyl(0.3, 0.4, 1.4, 4.0, 8); cyl(1.2, 0.5, 0.3, 4.7, 12);
  const waterMat = PS1.mat(e, { color: 0x2a3a8a, emap: TX.water, emBoost: 1.3, rx: 3, ry: 3 });
  const water = flat(new T.CircleGeometry(5.9, 20), waterMat, 0.92); water.userData.keep = true;
  const N = 700, wp = new Float32Array(N * 3), wgeo = new T.BufferGeometry();
  wgeo.setAttribute('position', new T.BufferAttribute(wp, 3));
  const wmat = new T.PointsMaterial({ map: TX.halo, size: 0.32, color: 0xcfe8ff, blending: T.AdditiveBlending, transparent: true, depthWrite: false });
  const jets = new T.Points(wgeo, wmat); jets.frustumCulled = false; g.add(jets);
  const ups = [0, 1, 2].map((k) => {
    const L = { pos: new T.Vector3(Math.cos(k * 2.09) * 3, 1.4, Math.sin(k * 2.09) * 3), color: new T.Color(), range: 16, intensity: 1.5 };
    e.pool.push(L); const h = A.halo(0xffffff, 6, 0.7); h.position.copy(L.pos); g.add(h); L.halo = h; return L;
  });
  const cycle = [new T.Color(0xff3fa4), new T.Color(0x2de2e6), new T.Color(0x9b5bff), new T.Color(0xffa53a)];
  col.circle(0, 0, 6.7); // only the fountain basin is solid: the island itself can be driven over
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + 0.2, p = A.palm(e, 8 + (k % 3) * 1.4, 400 + k);
    p.position.set(Math.cos(a) * 10.5, 0.12, Math.sin(a) * 10.5); g.add(p); col.circle(Math.cos(a) * 10.5, Math.sin(a) * 10.5, 0.35);
  }
  // lamps around the ring, between the four entries
  for (const deg of [25, 65, 115, 155, 205, 245, 295, 335]) {
    const a = (deg * Math.PI) / 180;
    ctx0.lamp(null, at.x + Math.cos(a) * (PLAZA_R + 1.5), at.z + Math.sin(a) * (PLAZA_R + 1.5), -a);
  }
  // three corners (the Diagonal del Sol leaves through the fourth, north-east)
  const blds = [
    [1, 1, { h: 22, wall: '#f2b8d0', trim: 0x2de2e6, sign: 'CAR AUDIO', signColor: '#2de2e6', signOpts: { font: '"Russo One", sans-serif', fill: true, scale: 0.6 }, seed: 31 }],
    [-1, -1, { h: 18, wall: '#c9b6f0', trim: 0xff4fa3, sign: 'Club Saturno', signColor: '#ff4fa3', seed: 32 }],
    [-1, 1, { h: 26, wall: '#a8e6cf', trim: 0xffa53a, sign: 'Bailanta', signColor: '#ffb347', seed: 33 }],
  ];
  const corners = blds.map(([sx, sz, o]) => { const c = cornerBuilding(ctx, sx, sz, o); g.add(c); return c; });
  // rooftop billboard on Club Saturno
  const bb = new T.Group();
  bb.add(new T.Mesh(new T.BoxGeometry(18, 5.5, 0.5), A.cm(e, 'board', { color: 0x140a1c })));
  const bbText = A.neonSign(e, 'MAX BASS', '#ff3fa4', 15, { font: '"Russo One", sans-serif', fill: true, scale: 0.7 });
  bbText.position.z = 0.3; bb.add(bbText);
  bb.position.set(-42, 22, -42); bb.rotation.y = Math.PI / 4; g.add(bb); bb.userData.rideWith = corners[1]; // falls with Club Saturno
  g.position.set(at.x, at.y, at.z); shiftPool(e, pool0, at.x, at.y, at.z);

  return {
    group: g, corners, extras: [bb],
    update(t) {
      ups.forEach((L, k) => {
        const f = (((t * 0.25 + k * 1.33) % 4) + 4) % 4, i = Math.floor(f) % 4;
        L.color.copy(cycle[i]).lerp(cycle[(i + 1) % 4], f - i); L.halo.material.color.copy(L.color);
      });
      wmat.color.copy(ups[0].color).lerp(new T.Color(0xffffff), 0.55);
      waterMat.uniforms.uUvOff.value.set(t * 0.05, t * 0.03);
      for (let i = 0; i < N; i++) {
        const center = i < 260, ph = (t * (center ? 0.45 : 0.8) + i * 0.6180339) % 1;
        if (center) { const a = i * 2.4, sp = 0.35 + (i % 7) * 0.05, tt = ph * 2.3; wp[i * 3] = Math.cos(a) * sp * tt; wp[i * 3 + 1] = 5 + 10 * tt - 4.9 * tt * tt; wp[i * 3 + 2] = Math.sin(a) * sp * tt; }
        else { const j = i % 12, a = (j / 12) * Math.PI * 2, tt = ph * 1.25; wp[i * 3] = Math.cos(a) * (5.6 - 3 * tt); wp[i * 3 + 1] = 0.9 + 6 * tt - 4.9 * tt * tt; wp[i * 3 + 2] = Math.sin(a) * (5.6 - 3 * tt); }
        if (wp[i * 3 + 1] < 0.9) wp[i * 3 + 1] = -50;
      }
      wgeo.attributes.position.needsUpdate = true;
    },
  };
}

export function buildStrip(ctx, S, y0) {
  const { e, A, col } = ctx, TX = A.TX, g = new T.Group(), pool0 = e.pool.length;
  const { x, z0, z1, half } = S, L = z1 - z0, zc = (z0 + z1) / 2, H = 12;
  const add = (geo, m, px, py, pz) => { const o = new T.Mesh(geo, m); o.position.set(px, py, pz); g.add(o); return o; };
  // roof
  const roofGeo = new T.CylinderGeometry(half, half, L, 18, Math.ceil(L / 6), true, Math.PI / 2, Math.PI);
  roofGeo.rotateX(Math.PI / 2);
  const rn = roofGeo.attributes.normal; for (let i = 0; i < rn.count; i++) rn.setXYZ(i, -rn.getX(i), -rn.getY(i), -rn.getZ(i));
  add(roofGeo, PS1.mat(e, { color: 0x6a3226, emap: TX.ceiling, emBoost: 1.2, side: T.DoubleSide, rx: 37.7 / 6, ry: L / 6 }), x, H, zc);
  const ribGeo = new T.TorusGeometry(half, 0.24, 4, 18, Math.PI), ribM = A.cm(e, 'rib', { color: 0x8a5a3a, emissive: 0x1a0c08 });
  const bulbs = [], chand = [];
  for (let z = z1; z >= z0; z -= 6) {
    add(ribGeo, ribM, x, H, z);
    for (let k = 1; k < 16; k++) { const a = (k / 16) * Math.PI; bulbs.push(x + Math.cos(a) * (half - 0.3), H + Math.sin(a) * (half - 0.3) - 0.25, z); }
  }
  // entrance arches + signs
  const archM = A.cm(e, 'strip' + 0xff4fa3 + '/2.4', { color: 0xff4fa3, lit: false, boost: 2.4 });
  for (const [zz, rot] of [[z0, Math.PI], [z1, 0]]) {
    add(new T.TorusGeometry(half + 0.3, 0.2, 4, 24, Math.PI), archM, x, H, zz);
    const s = A.neonSign(e, 'Pasaje Neón', '#ff4fa3', 14); s.position.set(x, H + 5.5, zz + (rot ? -0.6 : 0.6)); s.rotation.y = rot; g.add(s);
    const board = add(new T.BoxGeometry(15, 4.2, 0.4), A.cm(e, 'board', { color: 0x140a1c }), x, H + 5.5, zz);
    board.position.z = zz;
  }
  // walls: storefronts at street level, light stripes above
  const store = A.cm(e, 'storefront', { map: TX.store, emap: TX.store, emBoost: 0.75 });
  const stripes = A.cm(e, 'stripeWall', { color: 0x24142e, emap: TX.stripes, emBoost: 1.15 });
  const marquees = [['SLOTS', '#ff4fa3', '#2de2e6'], ['BINGO', '#2de2e6', '#ff4fa3'], ['BUFFET 4.99', '#ffd23a', '#ff4fa3'],
    ['OPEN 24H', '#ff4fa3', '#ffd23a'], ['PAWN & LOANS', '#9bff6a', '#ff4fa3'], ['CAR AUDIO', '#2de2e6', '#ffd23a']];
  const boardGeo = new T.BoxGeometry(0.3, 2.6, 10.4), boardM = A.cm(e, 'mboard', { color: 0x16091c });
  const [fm, fe] = TX.facade('#e6dcf5', 41), outer = A.cm(e, 'wall#e6dcf541', { map: fm, emap: fe, emBoost: 1.25 }), roofM = A.cm(e, 'roof', { color: 0x2a2236 });
  for (const s of [-1, 1]) {
    const ry = s < 0 ? Math.PI / 2 : -Math.PI / 2, wx = x + s * half;
    add(uvScale(new T.PlaneGeometry(L, 6, Math.ceil(L / 6), 2), L / 12, 1), store, wx - s * 0.02, 3, zc).rotation.y = ry;
    add(uvScale(new T.PlaneGeometry(L, 6, Math.ceil(L / 6), 1), L / 8, 1), stripes, wx - s * 0.02, 9, zc).rotation.y = ry;
    let i = s > 0 ? 3 : 0;
    for (let z = z1 - 8; z > z0 + 4; z -= 12, i++) {
      add(boardGeo, boardM, wx - s * 0.2, 7.2, z);
      const [text, c, bulb] = marquees[i % 6];
      const f = add(new T.PlaneGeometry(10, 2.5), PS1.mat(e, { map: TX.marquee(text, c, bulb), lit: false, boost: 1.6 }), wx - s * 0.4, 7.2, z);
      f.rotation.y = ry;
      e.pool.push({ pos: new T.Vector3(x + s * 9, 6, z), color: new T.Color(c), range: 12, intensity: 0.9 });
      const st = A.streak(e, c, 9, 2.5, 0.6); st.position.set(x + s * 5.5, 0.05, z); g.add(st); ctx.streaks.push(st);
    }
    // building mass behind the wall (what you see from outside)
    const bx0 = s > 0 ? wx : wx - 24, m = new T.Mesh(A.boxGeo(24, H + 2, L, 12), [outer, outer, roofM, roofM, outer, outer]);
    m.position.set(bx0 + 12, 0, zc); g.add(m);
    col.box(bx0, z0, bx0 + 24, z1);
  }
  g.add(points(bulbs, 0xffd9a0, 0.6));
  for (let z = z1 - 2; z > z0; z -= 12) {
    for (const ox of [0, -5.5, 5.5]) {
      const cz = ox ? z - 6 : z;
      if (cz < z0 + 2) continue;
      [[0.95, 9.4, 12], [0.7, 8.85, 10], [0.45, 8.35, 7], [0.18, 7.95, 3]].forEach(([rr, y, n]) => {
        for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; chand.push(x + ox + Math.cos(a) * rr, y, cz + Math.sin(a) * rr); }
      });
      if (!ox) {
        e.pool.push({ pos: new T.Vector3(x, 8.5, cz), color: new T.Color(0xffd2a0), range: 16, intensity: 1.0 });
        const st = A.streak(e, 0xffc890, 12, 2.6, 0.5); st.position.set(x, 0.05, cz); g.add(st); ctx.streaks.push(st);
      }
    }
  }
  g.add(points(chand, 0xfff0d0, 0.42));
  g.position.y = y0; shiftPool(e, pool0, 0, y0, 0);
  return { group: g };
}

/* ---------- El Mirador: lot, railing over the drop, kiosk, string lights, the big sign facing the city ---------- */
export function buildMirador(ctx, M) {
  const { e, A, col } = ctx, TX = A.TX, cm = (k, o) => A.cm(e, k, o), top = heightAt(M.x, M.z), mg = new T.Group(), bulbs = [];
  // where the road comes into the lot: leave that side open
  const road = roads.find((r) => r.name === 'Camino del Mirador'), rp = road.pts[road.pts.length - 30];
  const entry = Math.atan2(rp.z - M.z, rp.x - M.x), open = (a) => Math.abs(Math.atan2(Math.sin(a - entry), Math.cos(a - entry))) < 0.5;
  const postM = cm('post', { color: 0x4a4458 }), railM = cm('rail', { color: 0xb8b4c4, emissive: 0x1a1420 });
  const railGeo = new T.BoxGeometry(1, 0.28, 0.08), postGeo = new T.BoxGeometry(0.12, 0.8, 0.12), neonGeo = new T.BoxGeometry(1, 0.05, 0.05);
  const park = new T.Mesh(new T.RingGeometry(0.1, 26, 36, 3).rotateX(-Math.PI / 2), cm('miradorPark', { map: TX.asphalt, rx: 8, ry: 8, po: 2 }));
  park.position.set(M.x, top + 0.07, M.z); mg.add(park);
  const lineM = cm('dash', { color: 0xd8d2c8, po: 3 });
  for (let k = 0; k < 9; k++) { const a = Math.PI * 0.62 + (k / 8) * Math.PI * 0.76, l = new T.Mesh(new T.BoxGeometry(0.12, 0.02, 4.6), lineM); l.position.set(M.x + Math.cos(a) * 17, top + 0.09, M.z + Math.sin(a) * 17); l.rotation.y = -a + Math.PI / 2; mg.add(l); }
  const neonRail = cm('strip' + 0xff4fa3 + '/1.6', { color: 0xff4fa3, lit: false, boost: 1.6 });
  for (let k = 0; k < 30; k++) { // railing around the city-facing (west) half
    const a0 = Math.PI * 0.52 + (k / 30) * Math.PI * 0.96, a1 = Math.PI * 0.52 + ((k + 1) / 30) * Math.PI * 0.96;
    const ax = M.x + Math.cos(a0) * 27, az = M.z + Math.sin(a0) * 27, bx = M.x + Math.cos(a1) * 27, bz = M.z + Math.sin(a1) * 27;
    if (open((a0 + a1) / 2)) continue;
    const L = Math.hypot(bx - ax, bz - az), ry = -Math.atan2(bz - az, bx - ax);
    const r = new T.Mesh(railGeo, railM); r.scale.x = L + 0.05; r.position.set((ax + bx) / 2, top + 0.75, (az + bz) / 2); r.rotation.y = ry; mg.add(r);
    const n = new T.Mesh(neonGeo, neonRail); n.scale.x = L + 0.05; n.position.set((ax + bx) / 2, top + 0.93, (az + bz) / 2); n.rotation.y = ry; mg.add(n);
    const po = new T.Mesh(postGeo, postM); po.position.set(ax, top + 0.45, az); mg.add(po);
    col.seg(ax, az, bx, bz, 0.2);
  }
  for (let k = 0; k < 6; k++) {
    const a = Math.PI * 0.6 + (k / 5) * Math.PI * 0.8, px = M.x + Math.cos(a) * 24, pz = M.z + Math.sin(a) * 24;
    if (open(a)) continue;
    const pole = new T.Mesh(new T.CylinderGeometry(0.07, 0.09, 4.2, 5), postM); pole.position.set(px, top + 2.1, pz); mg.add(pole); col.circle(px, pz, 0.2);
    const b0 = Math.PI * 0.6 + ((k + 1) / 5) * Math.PI * 0.8;
    if (k < 5 && !open(b0)) { const b = Math.PI * 0.6 + ((k + 1) / 5) * Math.PI * 0.8, qx = M.x + Math.cos(b) * 24, qz = M.z + Math.sin(b) * 24; for (let s = 0; s <= 10; s++) { const t = s / 10; bulbs.push(px + (qx - px) * t, top + 4.1 - Math.sin(t * Math.PI) * 0.9, pz + (qz - pz) * t); } }
  }
  const kx = M.x + 17, kz = M.z, kw = cm('plainTint', { vertexColors: true });
  const kiosk = new T.Mesh(A.tint(A.boxGeo(5, 3.6, 7, 6), '#ffd2b0'), [kw, kw, cm('roof', { color: 0x2a2236 }), cm('roof', { color: 0x2a2236 }), kw, kw]);
  kiosk.position.set(kx, top, kz); mg.add(kiosk); col.box(kx - 2.5, kz - 3.5, kx + 2.5, kz + 3.5);
  const win = new T.Mesh(new T.PlaneGeometry(5, 1.6), cm('lobby', { color: 0xffc98a, lit: false, boost: 1.3 })); win.position.set(kx - 2.54, top + 1.6, kz); win.rotation.y = -Math.PI / 2; mg.add(win);
  const ks = A.neonSign(e, 'Kiosco', '#2de2e6', 5); ks.position.set(kx - 2.7, top + 3.0, kz); ks.rotation.y = -Math.PI / 2; mg.add(ks);
  for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.4, p = A.palm(e, 7 + k, 950 + k); p.position.set(M.x + Math.cos(a) * 30, heightAt(M.x + Math.cos(a) * 30, M.z + Math.sin(a) * 30), M.z + Math.sin(a) * 30); mg.add(p); }
  e.pool.push({ pos: new T.Vector3(kx - 5, top + 3, kz), color: new T.Color(0x2de2e6), range: 14, intensity: 0.9 });
  e.pool.push({ pos: new T.Vector3(M.x - 10, top + 4, M.z), color: new T.Color(0xffd2a0), range: 22, intensity: 0.8 });
  e.pool.push({ pos: new T.Vector3(M.x - 24, top + 2, M.z), color: new T.Color(0xff4fa3), range: 14, intensity: 0.9 });
  // the big sign: on the city-facing slope, somewhere clear of the road
  let best = null;
  for (let a = Math.PI * 0.55; a < Math.PI * 1.45; a += 0.05) {
    const x = M.x + Math.cos(a) * 52, z = M.z + Math.sin(a) * 52; let clear = 1e9;
    for (let k = -3; k <= 3; k++) { const t = a + Math.PI / 2, q = roadAt(x + Math.cos(t) * k * 7, z + Math.sin(t) * k * 7); clear = Math.min(clear, q.edge); }
    const score = clear - Math.abs(a - Math.PI) * 6; if (clear > 10 && (!best || score > best.score)) best = { a, x, z, score };
  }
  if (best) {
    const sy = heightAt(best.x, best.z) + 7, ox = Math.cos(best.a), oz = Math.sin(best.a), tx = -oz, tz = ox;
    const sign = new T.Mesh(new T.PlaneGeometry(40, 10), PS1.mat(e, { map: TX.neon('Mirador', '#ff4fa3'), lit: false, additive: true, boost: 2.4, fog: 0.3 }));
    sign.position.set(best.x, sy, best.z); sign.rotation.y = Math.atan2(ox, oz); sign.userData.keep = true; mg.add(sign);
    for (const o of [-14, 0, 14]) { const pole = new T.Mesh(new T.BoxGeometry(0.3, 9, 0.3), postM); pole.position.set(best.x - ox * 0.4 + tx * o, sy - 4, best.z - oz * 0.4 + tz * o); mg.add(pole); col.circle(best.x + tx * o, best.z + tz * o, 0.3); }
  }
  return { group: mg, bulbs };
}

/* ---------- El Faro: striped lighthouse on the headland, with a sweeping beam ---------- */
export function buildFaro(ctx, F) {
  const { e, A, col } = ctx, cm = (k, o) => A.cm(e, k, o), y = heightAt(F.x, F.z), g = new T.Group();
  const band = cm('plainTint', { vertexColors: true });
  for (let k = 0; k < 6; k++) {
    const r0 = 2.6 - k * 0.14, r1 = 2.6 - (k + 1) * 0.14, c = new T.Mesh(A.tint(new T.CylinderGeometry(r1, r0, 3.6, 12), k % 2 ? '#c8242c' : '#f4f0ea'), band);
    c.position.y = 1.8 + k * 3.6; g.add(c);
  }
  const gal = new T.Mesh(new T.CylinderGeometry(2.6, 2.6, 0.3, 14), cm('post', { color: 0x4a4458 })); gal.position.y = 21.8; g.add(gal);
  const lantern = new T.Mesh(new T.CylinderGeometry(1.4, 1.4, 2.4, 10), cm('lantern', { color: 0xfff0c0, lit: false, boost: 2.6 })); lantern.position.y = 23.2; g.add(lantern);
  const cap = new T.Mesh(new T.ConeGeometry(1.8, 1.6, 10), cm('faroCap', { color: 0x2a2236 })); cap.position.y = 25.2; g.add(cap);
  const house = new T.Mesh(A.tint(A.boxGeo(8, 3.6, 6, 6), '#f4f0ea'), band); house.position.set(7, -0.5, 3); g.add(house);
  const halo = A.halo(0xfff0c0, 14, 0.9); halo.position.y = 23.2; g.add(halo);
  // the beam: two long cones that sweep around
  const beamTex = PS1.tex(A.cv(8, 64, (q) => { const gr = q.createLinearGradient(0, 64, 0, 0); gr.addColorStop(0, '#fff'); gr.addColorStop(0.3, '#777'); gr.addColorStop(1, '#000'); q.fillStyle = gr; q.fillRect(0, 0, 8, 64); }), { clamp: true, smooth: true });
  const beam = new T.Group(); beam.position.y = 23.2;
  for (const s of [1, -1]) {
    const geo = new T.CylinderGeometry(9, 0.6, 160, 12, 1, true); geo.translate(0, 80, 0); geo.rotateZ((-s * Math.PI) / 2 + s * 0.06);
    const m = new T.Mesh(geo, PS1.mat(e, { map: beamTex, color: 0xfff2c8, lit: false, additive: true, boost: 0.5, side: T.DoubleSide, fog: 0.25 })); m.frustumCulled = false; beam.add(m);
  }
  g.add(beam); g.position.set(F.x, y, F.z); col.circle(F.x, F.z, 2.8); col.box(F.x + 3, F.z, F.x + 11, F.z + 6);
  e.pool.push({ pos: new T.Vector3(F.x, y + 6, F.z), color: new T.Color(0xfff0c0), range: 20, intensity: 0.8 });
  return { group: g, update: (t) => { beam.rotation.y = t * 0.6; } };
}

/* ---------- the port: gantry cranes on the quay and a container ship alongside ---------- */
export function buildPort(ctx, quayX, z0, z1) {
  const { e, A, col } = ctx, cm = (k, o) => A.cm(e, k, o), rnd = A.rng(808), g = new T.Group(), reds = [];
  const steel = cm('craneTint', { vertexColors: true, emissive: 0x100808 });
  const bx = (sx, sy, sz, c, x, y, z) => { const m = new T.Mesh(A.tint(new T.BoxGeometry(sx, sy, sz), c), steel); m.position.set(x, y, z); g.add(m); return m; };
  const yq = heightAt(quayX + 10, (z0 + z1) / 2);
  for (const cz of [z0 + 30, (z0 + z1) / 2, z1 - 30]) {
    const c = rnd() < 0.5 ? '#e8662c' : '#c8242c';
    for (const lx of [quayX + 4, quayX + 20]) for (const lz of [cz - 6, cz + 6]) { bx(1, 26, 1, c, lx, yq + 13, lz); col.box(lx - 0.6, lz - 0.6, lx + 0.6, lz + 0.6); }
    bx(1.4, 1.6, 13, c, quayX + 4, yq + 26, cz); bx(1.4, 1.6, 13, c, quayX + 20, yq + 26, cz);
    bx(60, 1.8, 2.2, c, quayX - 8, yq + 27.6, cz); bx(6, 4, 5, '#f4f0ea', quayX + 8, yq + 24, cz);
    reds.push(quayX - 37, yq + 28.8, cz, quayX + 21, yq + 28.8, cz);
  }
  // the ship: hull in the water, white bridge at the stern, containers on deck
  const sx = quayX - 22, L = Math.min(130, z1 - z0 - 10), sz = (z0 + z1) / 2, hullTop = yq + 4;
  bx(22, 12, L, '#1a2a4a', sx, hullTop - 6, sz); bx(22.2, 1.2, L + 0.2, '#c8242c', sx, hullTop - 10.5, sz);
  const bridge = bx(18, 12, 12, '#f4f0ea', sx, hullTop + 6, z1 - 18 - (130 - L) / 2);
  const win = new T.Mesh(new T.PlaneGeometry(16, 1.6), cm('lobby', { color: 0xffc98a, lit: false, boost: 1.3 })); win.position.set(sx, hullTop + 9, bridge.position.z - 6.05); win.rotation.y = Math.PI; g.add(win);
  const cGeo = new T.BoxGeometry(2.5, 2.6, 12), cMat = cm('container', { vertexColors: true, color: 0xffffff });
  for (let z = sz - L / 2 + 10; z < bridge.position.z - 12; z += 12.4) for (let x = sx - 8.5; x <= sx + 8.5; x += 2.6) {
    const n = 1 + Math.floor(rnd() * 4);
    for (let k = 0; k < n; k++) { const m = new T.Mesh(A.tint(cGeo.clone(), A.pick(rnd, ['#c8242c', '#2e86de', '#27ae60', '#f2c12e', '#e8662c', '#6a3a8a', '#8a8a96'])), cMat); m.position.set(x, hullTop + 1.3 + k * 2.6, z); g.add(m); }
  }
  reds.push(sx, hullTop + 13, bridge.position.z);
  e.pool.push({ pos: new T.Vector3(quayX + 8, yq + 20, (z0 + z1) / 2), color: new T.Color(0xffd2a0), range: 40, intensity: 0.6 });
  return { group: g, reds };
}

/* ---------- the top of Barrio Alto: FM Bolinha's studio and radio antenna, with a turnaround out front ---------- */
export function buildAntenna(ctx, C, road) {
  const { e, A, col } = ctx, cm = (k, o) => A.cm(e, k, o), g = new T.Group(), reds = [];
  const end = road.pts[road.pts.length - 1], back = road.pts[road.pts.length - 12], dx = end.x - back.x, dz = end.z - back.z, l = Math.hypot(dx, dz) || 1;
  const fx = dx / l, fz = dz / l; // direction the road arrives in
  const y0 = heightAt(end.x, end.z);
  // turnaround lot at the end of the road
  const lot = new T.Mesh(new T.CircleGeometry(15, 24).rotateX(-Math.PI / 2), cm('miradorPark', { map: A.TX.asphalt, rx: 8, ry: 8, po: 2 }));
  lot.position.set(end.x + fx * 4, y0 + 0.07, end.z + fz * 4); g.add(lot);
  // studio: a small deco block facing the lot, neon call sign on top
  const sx = end.x + fx * 26, sz = end.z + fz * 26, sy = heightAt(sx, sz), rot = Math.atan2(-fx, -fz), wm = A.wallMat(e, 61);
  const studio = new T.Mesh(A.tint(A.boxGeo(16, 6 + 2, 10, 12), '#e6dcf5'), [wm, wm, cm('roof', { color: 0x2a2236 }), cm('roof', { color: 0x2a2236 }), wm, wm]);
  studio.position.set(sx, sy - 2, sz); studio.rotation.y = rot; g.add(studio);
  const sign = A.neonSign(e, 'FM BOLINHA 97.3', '#ff4fa3', 13, { font: '"Russo One", sans-serif', fill: true, scale: 0.6 });
  sign.position.set(sx - fx * 5.3, sy + 4.2, sz - fz * 5.3); sign.rotation.y = rot; g.add(sign);
  const door = new T.Mesh(new T.PlaneGeometry(3, 2.6), cm('lobby', { color: 0xffc98a, lit: false, boost: 1.3 })); door.position.set(sx - fx * 5.04, sy + 1.3, sz - fz * 5.04); door.rotation.y = rot; g.add(door);
  const c = Math.cos(rot), s = Math.sin(rot);
  const corners = [[-8, -5], [8, -5], [8, 5], [-8, 5]].map(([lx, lz]) => [sx + lx * c + lz * s, sz - lx * s + lz * c]);
  for (let k = 0; k < 4; k++) col.seg(corners[k][0], corners[k][1], corners[(k + 1) % 4][0], corners[(k + 1) % 4][1], 0.1);
  // the antenna: a tapering lattice-ish mast with guy wires and blinking lights
  const ax = sx + fx * 14, az = sz + fz * 14, ay = heightAt(ax, az), steel = cm('craneTint', { vertexColors: true, emissive: 0x100808 });
  for (let k = 0; k < 8; k++) {
    const w = 2.2 - k * 0.24, seg = new T.Mesh(A.tint(new T.CylinderGeometry(w * 0.55, w * 0.7, 7, 4, 1, true), k % 2 ? '#c8242c' : '#f4f0ea'), steel);
    seg.position.set(ax, ay + 3.5 + k * 7, az); g.add(seg);
    if (k % 2 === 1) reds.push(ax, ay + 7 + k * 7, az);
  }
  reds.push(ax, ay + 58, az); col.circle(ax, az, 1.5);
  const wires = []; for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2, gx = ax + Math.cos(a) * 18, gz = az + Math.sin(a) * 18; wires.push(ax, ay + 40, az, gx, heightAt(gx, gz), gz); }
  g.add(new T.LineSegments(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(wires, 3)), new T.LineBasicMaterial({ color: 0x8a8898 })));
  e.pool.push({ pos: new T.Vector3(sx - fx * 8, sy + 3, sz - fz * 8), color: new T.Color(0xff4fa3), range: 16, intensity: 0.9 });
  e.pool.push({ pos: new T.Vector3(end.x, y0 + 5, end.z), color: new T.Color(0xffd2a0), range: 18, intensity: 0.6 });
  return { group: g, reds };
}
