/* roads.js — street geometry from the processed network: asphalt ribbons that stop at junctions,
   junction patches + crosswalks, planted avenue medians, lamps by street type, guardrails on drops. */
import * as THREE from 'three';
import { PS1 } from '../engine/ps1.js';
import { roads, nodes, roadPoint, heightAt } from './terrain.js';
import { PLAZA } from './plan.js';

const T = THREE;

export function buildRoads(ctx) {
  const { e, A, col, chunk, lamp } = ctx, TX = A.TX, cm = (k, o) => A.cm(e, k, o), rnd = A.rng(99);
  const day = !!ctx.day, tex = makeTextures(A, day); // day: arc 2's sun-bleached palette
  const mats = {
    road4: cm('r_road4', { map: day ? tex.road4 : TX.road, po: 2 }),
    avenue: cm('r_avenue', { map: tex.carriage, po: 2 }),
    street: cm('r_street', { map: tex.street, po: 2 }),
    cobble: cm('r_cobble', { map: tex.cobble, po: 2 }),
    hill: cm('r_hill', { map: tex.lane2, po: 2 }),
    shoulder: cm('r_shoulder', { map: tex.gravel, po: 2 }),
    dirt: cm('r_dirt', { map: tex.dirt, po: 2 }),
    pier: cm('r_pier', { map: tex.planks, po: 2 }),
    patch: cm('r_patch', { map: day ? tex.asphalt : TX.asphalt, po: 1 }),
    zebra: day ? cm('r_zebra', { map: tex.zebra, alphaTest: 0.5, po: 3 }) : cm('r_zebra', { map: TX.zebra, additive: true, po: 3 }), // (day: painted, not glowing)
    median: cm('r_median', { map: tex.grass, po: 2 }),
    curb: cm('curb', { color: day ? 0xc8c2b8 : 0x8a7a90 }),
    rail: cm('rail', { color: 0xb8b4c4, emissive: day ? 0x000000 : 0x1a1420 }), post: cm('post', { color: day ? 0x8a8680 : 0x4a4458 }),
  };
  const lightPos = []; // for traffic lights

  // gaps in each road where junctions are
  const gapsOf = (r) => {
    const g = [];
    for (const n of nodes) for (const m of n.members) if (m.r === r) g.push([m.s - m.clear, m.s + m.clear, n]);
    return g.sort((a, b) => a[0] - b[0]);
  };
  const inGap = (gaps, s, pad = 0) => gaps.some(([a, b]) => s > a - pad && s < b + pad);

  // a strip along the road between s0..s1 (s0 < s1), from lateral offset oL to oR (oL < oR), u going uL → uR
  function ribbon(r, s0, s1, oL, oR, mat, { uL = 0, uR = 1, lift = 0.06, vScale = 6 } = {}) {
    if (s1 < s0) [s0, s1] = [s1, s0];
    if (oR < oL) { [oL, oR] = [oR, oL]; [uL, uR] = [uR, uL]; }
    const pos = [], uv = [], idx = [], step = r.kind === 'hill' || r.kind === 'rambla' ? 2 : 3;
    const n = Math.max(1, Math.round((s1 - s0) / step));
    for (let k = 0; k <= n; k++) {
      const s = s0 + ((s1 - s0) * k) / n, p = roadPoint(r, s), nx = -p.tz, nz = p.tx;
      for (const [o, u] of [[oL, uL], [oR, uR]]) { const x = p.x + nx * o, z = p.z + nz * o; pos.push(x, heightAt(x, z) + lift, z); uv.push(u, s / vScale); }
      if (k) { const a = (k - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } // counter-clockwise from above
    }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    const m = new T.Mesh(geo, mat), mid = roadPoint(r, (s0 + s1) / 2);
    chunk(mid.x, mid.z).g.add(m); return m;
  }
  // a vertical curb face along offset o, from the road surface up to `top`, facing direction `face` (±1 across the road)
  function curbWall(r, s0, s1, o, top, face) {
    const pos = [], idx = [], n = Math.max(1, Math.round((s1 - s0) / 3));
    for (let k = 0; k <= n; k++) {
      const s = s0 + ((s1 - s0) * k) / n, p = roadPoint(r, s), x = p.x - p.tz * o, z = p.z + p.tx * o, y = heightAt(x, z);
      pos.push(x, y + 0.02, z, x, y + top, z);
      if (k) { const a = (k - 1) * 2; if (face > 0) idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); else idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const mid = roadPoint(r, (s0 + s1) / 2); chunk(mid.x, mid.z).g.add(new T.Mesh(geo, mats.curb));
  }

  for (const r of roads) {
    const gaps = gapsOf(r), K = r.K, h = r.half;
    // spans between junctions
    const spans = []; let s = 0;
    for (const [a, b] of gaps) { if (a > s + 2) spans.push([s, a]); s = Math.max(s, b); }
    if (s < r.len - 2) spans.push([s, r.len]);
    for (const [s0, s1] of spans) {
      if (r.kind === 'avenue') {
        const mh = K.median / 2;
        // two carriageways (yellow line on the median side), and a raised, curbed, planted median between them
        ribbon(r, s0, s1, mh, h, mats.avenue, { uL: 0, uR: 1 }); ribbon(r, s0, s1, -h, -mh, mats.avenue, { uL: 1, uR: 0 });
        const m0 = s0 + 1.5, m1 = s1 - 1.5;
        if (m1 > m0) {
          // low curb you can bump over; only what's planted on it (trees, lamps) is solid
          ribbon(r, m0, m1, -mh, mh, mats.median, { lift: 0.12, vScale: 2 }); curbWall(r, m0, m1, mh, 0.12, 1); curbWall(r, m0, m1, -mh, 0.12, -1);
        }
      } else if (r.kind === 'hill') {
        ribbon(r, s0, s1, -h, h, mats.hill); ribbon(r, s0, s1, -h - 1.8, -h, mats.shoulder, { lift: 0.05 }); ribbon(r, s0, s1, h, h + 1.8, mats.shoulder, { lift: 0.05 });
      } else if (r.kind === 'narrow') ribbon(r, s0, s1, -h, h, mats.cobble, { uR: r.K.w / 3, vScale: 3 });
      else if (r.kind === 'dirt') ribbon(r, s0, s1, -h, h, mats.dirt, { uR: r.K.w / 4, vScale: 4 });
      else if (r.kind === 'pier') ribbon(r, s0, s1, -h, h, mats.pier, { uR: r.K.w / 3, vScale: 3, lift: 0.02 });
      else ribbon(r, s0, s1, -h, h, r.kind === 'street' ? mats.street : mats.road4);
      // crosswalks just outside each junction (city streets only)
      if (r.kind !== 'hill' && r.kind !== 'narrow' && r.kind !== 'dirt' && r.kind !== 'pier') for (const [ss, dir] of [[s0, 1], [s1, -1]]) {
        if (ss < 1 || ss > r.len - 1) continue;
        const zw = { uR: Math.round(r.half) / 4, lift: 0.075, vScale: 100 };
        if (r.kind === 'avenue') { ribbon(r, ss + dir * 0.6, ss + dir * 4.2, K.median / 2, h, mats.zebra, zw); ribbon(r, ss + dir * 0.6, ss + dir * 4.2, -h, -K.median / 2, mats.zebra, zw); }
        else ribbon(r, ss + dir * 0.6, ss + dir * 4.2, -h, h, mats.zebra, zw);
      }
    }
    // lamps
    const every = K.lamps === 'median' ? 30 : K.lamps === 'one' ? 40 : 34;
    if (K.lamps === 'none') continue;
    let side = 1;
    for (let q = 14; q < r.len - 8; q += every) {
      if (inGap(gaps, q, 8)) continue;
      const p = roadPoint(r, q), nx = -p.tz, nz = p.tx;
      if (K.lamps === 'median') {
        for (const sd of [1, -1]) { const dx = nx * sd, dz = nz * sd; lamp(null, p.x + dx * 0.3, p.z + dz * 0.3, Math.atan2(dz, -dx)); }
        continue;
      }
      let sides = K.lamps === 'both' ? [side, -side] : [side];
      if (K.lamps === 'east') sides = [nx > 0 ? 1 : -1];
      for (const sd of sides) {
        const lx = p.x + nx * (h + 0.9) * sd, lz = p.z + nz * (h + 0.9) * sd, dx = -nx * sd, dz = -nz * sd;
        if (sd === sides[0] || K.lamps === 'both') lamp(null, lx, lz, Math.atan2(dz, -dx));
      }
      side = -side;
    }
    // guardrails where a hill road has a drop beside it
    if (r.kind === 'hill') {
      const railGeo = new T.BoxGeometry(1, 0.28, 0.08), postGeo = new T.BoxGeometry(0.12, 0.8, 0.12);
      for (let q = 0; q < r.len - 3; q += 3) {
        if (inGap(gaps, q, 2)) continue;
        const p = roadPoint(r, q), p2 = roadPoint(r, q + 3);
        for (const sd of [-1, 1]) {
          const off = h + 2.3, ax = p.x - p.tz * off * sd, az = p.z + p.tx * off * sd, bx = p2.x - p2.tz * off * sd, bz = p2.z + p2.tx * off * sd;
          const drop = p.h - heightAt(p.x - p.tz * (h + 8) * sd, p.z + p.tx * (h + 8) * sd);
          if (drop < 1.6) continue;
          const ay = heightAt(ax, az), by = heightAt(bx, bz), L = Math.hypot(bx - ax, bz - az);
          const rl = new T.Mesh(railGeo, mats.rail); rl.scale.x = L + 0.05; rl.position.set((ax + bx) / 2, (ay + by) / 2 + 0.62, (az + bz) / 2);
          rl.rotation.set(0, -Math.atan2(bz - az, bx - ax), Math.atan2(by - ay, L)); chunk(ax, az).g.add(rl);
          if ((q / 3) % 2 === 0) { const po = new T.Mesh(postGeo, mats.post); po.position.set(ax, ay + 0.4, az); chunk(ax, az).g.add(po); }
          col.seg(ax, az, bx, bz, 0.15);
        }
      }
    }
  }

  // junctions: the exact shape where the streets stop (convex hull of each road's cut edge)
  const hull = (P) => {
    P = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
    for (const p of P) { while (lo.length > 1 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (const p of P.reverse()) { while (up.length > 1 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    return lo.slice(0, -1).concat(up.slice(0, -1));
  };
  const patch = (poly, lift = 0.055) => {
    const cx = poly.reduce((a, p) => a + p[0], 0) / poly.length, cz = poly.reduce((a, p) => a + p[1], 0) / poly.length;
    const pos = [cx, heightAt(cx, cz) + lift, cz], uv = [cx, cz], idx = [];
    // subdivide each fan triangle a bit so it follows the terrain
    const S = 4;
    for (let k = 0; k < poly.length; k++) {
      const a = poly[k], b = poly[(k + 1) % poly.length], base = pos.length / 3;
      for (let i = 1; i <= S; i++) for (let j = 0; j <= i; j++) {
        const t = i / S, u = i ? j / i : 0, x = cx + (a[0] - cx) * t + (b[0] - a[0]) * t * u, z = cz + (a[1] - cz) * t + (b[1] - a[1]) * t * u;
        pos.push(x, heightAt(x, z) + lift, z); uv.push(x, z);
      }
      const row = (i) => base + (i * (i + 1)) / 2 - 1; // first vertex index of ring i (ring 0 = center)
      for (let i = 1; i <= S; i++) for (let j = 0; j < i; j++) {
        const a0 = i === 1 ? 0 : row(i - 1) + Math.min(j, i - 2) + 0, A0 = row(i) + j, A1 = row(i) + j + 1;
        const p0 = i === 1 ? 0 : row(i - 1) + j;
        idx.push(A0, i === 1 ? 0 : p0, A1);
        if (i > 1 && j < i - 1) idx.push(p0, row(i - 1) + j + 1, A1);
        void a0;
      }
    }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    // make sure every triangle faces up
    const p = geo.attributes.position, ix = geo.index.array;
    for (let k = 0; k < ix.length; k += 3) {
      const ax = p.getX(ix[k]), az = p.getZ(ix[k]), bx = p.getX(ix[k + 1]), bz = p.getZ(ix[k + 1]), qx = p.getX(ix[k + 2]), qz = p.getZ(ix[k + 2]);
      if ((bx - ax) * (qz - az) - (bz - az) * (qx - ax) > 0) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; }
    }
    geo.computeVertexNormals();
    chunk(cx, cz).g.add(new T.Mesh(geo, mats.patch));
  };
  for (const n of nodes) {
    if (n.round) continue;
    const P = [];
    for (const m of n.members) for (const d of [1, -1]) {
      const s = m.s + d * m.clear; if (s < -0.5 || s > m.r.len + 0.5) continue;
      const q = roadPoint(m.r, Math.max(0, Math.min(m.r.len, s))), w = m.r.half + (m.r.kind === 'hill' ? 1.8 : 0);
      P.push([q.x - q.tz * w, q.z + q.tx * w], [q.x + q.tz * w, q.z - q.tx * w]);
    }
    if (P.length >= 3) patch(hull(P));
    // traffic lights where two straight city streets cross
    const ns = n.members.find((q) => Math.abs(roadPoint(q.r, q.s).tz) > 0.97 && q.r.kind !== 'hill' && q.r.kind !== 'narrow');
    const ewm = n.members.find((q) => Math.abs(roadPoint(q.r, q.s).tx) > 0.97 && q.r.kind !== 'hill' && q.r.kind !== 'narrow');
    const crossing = ns && ewm && ns.s > 5 && ns.s < ns.r.len - 5 && ewm.s > 5 && ewm.s < ewm.r.len - 5 && n.members.length === 2;
    if (crossing) lightPos.push({ x: n.x, z: n.z, wNS: ns.r.half * 2, wEW: ewm.r.half * 2 });
  }
  // dead ends get a turnaround circle (unless they end inside a lot that already has pavement)
  for (const r of roads) for (const s of r.deadEnds || []) {
    const p = roadPoint(r, s); if ((ctx.hasLot && ctx.hasLot(p.x, p.z)) || r.kind === 'pier' || r.kind === 'dirt') continue;
    const poly = []; for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; poly.push([p.x + Math.cos(a) * (r.half + 5), p.z + Math.sin(a) * (r.half + 5)]); }
    patch(poly);
  }
  return { lightPos };
}

function makeTextures(A, day = false) {
  const P = PS1, r = A.rng(5), noise = (g, w, h, cols, amt) => { for (let i = 0; i < w * h * amt; i++) { g.fillStyle = A.pick(r, cols); g.fillRect((r() * w) | 0, (r() * h) | 0, 1, 1); } };
  // night: purple-black wet asphalt · day: sun-bleached gray
  const asphalt = day ? (g, w, h) => { g.fillStyle = '#56545a'; g.fillRect(0, 0, w, h); noise(g, w, h, ['#4a484e', '#605e64', '#6c6a6e', '#525056'], 0.5); }
    : (g, w, h) => { g.fillStyle = '#221b2c'; g.fillRect(0, 0, w, h); noise(g, w, h, ['#1a1523', '#2b2337', '#3d3150'], 0.5); };
  const W = day ? '#ecebe6' : '#d8d2c8', Y = day ? '#f0c23a' : '#e6b23a';
  return {
    road4: P.tex(A.cv(64, 64, (g) => { asphalt(g, 64, 64); g.fillStyle = W; g.fillRect(2, 0, 1, 64); g.fillRect(61, 0, 1, 64); g.fillRect(17, 0, 1, 30); g.fillRect(46, 0, 1, 30); g.fillStyle = Y; g.fillRect(30, 0, 1, 64); g.fillRect(33, 0, 1, 64); })),
    asphalt: P.tex(A.cv(64, 64, (g) => asphalt(g, 64, 64))),
    zebra: P.tex(A.cv(64, 16, (g) => { g.clearRect(0, 0, 64, 16); for (let x = 2; x < 64; x += 8) { g.fillStyle = '#e8e6e0'; g.fillRect(x, 0, 4, 16); } g.clearRect(5, 3, 1, 1); g.clearRect(30, 9, 1, 1); })),
    dirt: P.tex(A.cv(32, 32, (g) => { g.fillStyle = '#a88a62'; g.fillRect(0, 0, 32, 32); noise(g, 32, 32, ['#9a7c56', '#b8986c', '#8a7050', '#c4a878'], 0.6); })),
    planks: P.tex(A.cv(32, 32, (g) => { g.fillStyle = '#8a6a4a'; g.fillRect(0, 0, 32, 32); noise(g, 32, 32, ['#7a5c40', '#9a7856', '#846446'], 0.4); g.fillStyle = '#4a3828'; for (let x = 0; x < 32; x += 4) g.fillRect(x, 0, 1, 32); })),
    carriage: P.tex(A.cv(32, 64, (g) => { asphalt(g, 32, 64); g.fillStyle = '#e6b23a'; g.fillRect(1, 0, 1, 64); g.fillStyle = '#d8d2c8'; g.fillRect(30, 0, 1, 64); g.fillRect(11, 0, 1, 30); g.fillRect(21, 0, 1, 30); })),
    street: P.tex(A.cv(48, 64, (g) => { asphalt(g, 48, 64); g.fillStyle = W; g.fillRect(9, 0, 1, 64); g.fillRect(38, 0, 1, 64); g.fillStyle = day ? Y : W; g.fillRect(23, 0, 2, 32); })),
    lane2: P.tex(A.cv(32, 64, (g) => { asphalt(g, 32, 64); g.fillStyle = W; g.fillRect(1, 0, 1, 64); g.fillRect(30, 0, 1, 64); g.fillStyle = Y; g.fillRect(15, 0, 2, 34); })),
    cobble: day ? P.tex(A.cv(32, 32, (g) => { g.fillStyle = '#9a968e'; g.fillRect(0, 0, 32, 32); noise(g, 32, 32, ['#8e8a82', '#a6a29a', '#86827a'], 0.4); g.fillStyle = '#6e6a64'; g.fillRect(0, 0, 32, 1); g.fillRect(15, 0, 1, 32); })) : P.tex(A.cv(32, 32, (g) => {
      g.fillStyle = '#2a2230'; g.fillRect(0, 0, 32, 32);
      for (let y = 0; y < 32; y += 6) for (let x = (y / 6) % 2 ? -4 : 0; x < 32; x += 8) { g.fillStyle = A.pick(r, ['#4a3e48', '#544652', '#3e3440', '#5a4c50']); g.fillRect(x + 1, y + 1, 6, 4); }
    })),
    gravel: day ? P.tex(A.cv(32, 32, (g) => { g.fillStyle = '#a4927a'; g.fillRect(0, 0, 32, 32); noise(g, 32, 32, ['#948268', '#b4a288', '#8a7a64'], 0.6); }))
      : P.tex(A.cv(32, 32, (g) => { g.fillStyle = '#4a4048'; g.fillRect(0, 0, 32, 32); noise(g, 32, 32, ['#3a3238', '#5a5058', '#6a5a50'], 0.6); })),
    grass: day ? P.tex(A.cv(32, 32, (g) => { g.fillStyle = '#5e8e40'; g.fillRect(0, 0, 32, 32); noise(g, 32, 32, ['#527e36', '#6a9a4a', '#4e7a34', '#7a9a50'], 0.7); }))
      : P.tex(A.cv(32, 32, (g) => { g.fillStyle = '#3a5236'; g.fillRect(0, 0, 32, 32); noise(g, 32, 32, ['#2e4430', '#46603e', '#334a34', '#5a5040'], 0.7); })),
  };
}
