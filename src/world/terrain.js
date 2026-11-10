/* terrain.js — the ground as a heightfield built from the plan:
   1. base terrain (coast, plain, hills)
   2. every street gets a smooth height profile (capped grade), crossings agree on one height
   3. streets are graded into the terrain: flat across, soft shoulders
   heightAt() drives both rendering and physics, so the car drives on exactly what you see. */
import * as THREE from 'three';
import { baseHeight, roadBase, districtAt, ROADS, CONNECTOR, KINDS, MAP, PLAZA, FLATS, stampBlend, smooth } from './plan.js';

export const CELL = 2;
export const NX = Math.ceil((MAP.x1 - MAP.x0) / CELL) + 1, NZ = Math.ceil((MAP.z1 - MAP.z0) / CELL) + 1;
export const H = new Float32Array(NX * NZ);
const RD = new Float32Array(NX * NZ).fill(1e9), RID = new Int16Array(NX * NZ).fill(-1);
export const roads = [];   // { id, name, kind, K, half, pts: [{x,z,tx,tz,s,h}], len }
export const nodes = [];   // junctions: { x, z, y, round, clear, members: [{ r, s }] }
let built = false;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const idx = (i, j) => j * NX + i;

function resample(def) {
  let P;
  if (def.spline) {
    const c = new THREE.CatmullRomCurve3(def.pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
    P = c.getSpacedPoints(Math.max(2, Math.round(c.getLength() / 1.5))).map((v) => [v.x, v.z]);
  } else {
    P = [];
    for (let k = 0; k < def.pts.length - 1; k++) {
      const [ax, az] = def.pts[k], [bx, bz] = def.pts[k + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 1.5));
      for (let m = 0; m < n; m++) P.push([ax + ((bx - ax) * m) / n, az + ((bz - az) * m) / n]);
    }
    P.push(def.pts[def.pts.length - 1]);
  }
  const pts = P.map(([x, z]) => ({ x, z, tx: 0, tz: 0, s: 0, h: 0 }));
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    pts[i].tx = (b.x - a.x) / l; pts[i].tz = (b.z - a.z) / l;
    if (i) pts[i].s = pts[i - 1].s + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  }
  return pts;
}
// point on a road at arc length s
export function roadPoint(r, s) {
  const p = r.pts; s = clamp(s, 0, r.len);
  let lo = 0, hi = p.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (p[m].s <= s) lo = m; else hi = m; }
  const a = p[lo], b = p[hi], t = (s - a.s) / Math.max(1e-6, b.s - a.s);
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, h: a.h + (b.h - a.h) * t, tx: a.tx + (b.tx - a.tx) * t, tz: a.tz + (b.tz - a.tz) * t, i: lo };
}
const smoothArr = (a, win, passes) => {
  for (let p = 0; p < passes; p++) {
    const c = a.slice();
    for (let i = 0; i < a.length; i++) { let s = 0, n = 0; for (let k = -win; k <= win; k++) { const v = c[i + k]; if (v !== undefined) { s += v; n++; } } a[i] = s / n; }
  }
};

function addRoad(def) {
  const K = KINDS[def.kind], pts = resample(def), r = { id: roads.length, name: def.name, kind: def.kind, K, half: K.w / 2, pts, len: pts[pts.length - 1].s };
  roads.push(r); return r;
}

// 1st pass: follow the terrain, smoothed (no constraints yet)
function profile(r) {
  const hs = r.pts.map((p) => roadBase(p.x, p.z)); // (arc 2: streets ignore the river channel, they cross it on embankments)
  smoothArr(hs, r.kind === 'hill' ? 12 : 8, 2);
  r.pts.forEach((p, i) => (p.h = hs[i])); r.pins = [];
}
// 2nd pass: junction heights are pinned (with a short flat zone), then the grade is capped around them,
// so any height difference is spread over a long, even ramp instead of a sudden kink.
function finalize(r) {
  const hs = r.pts.map((p) => p.h), g = r.kind === 'avenue' ? 0.08 : 0.1, fixed = new Uint8Array(hs.length);
  for (const p of r.pins) { const c = roadPoint(r, p.s).i; for (let k = c - 3; k <= c + 4; k++) if (k >= 0 && k < hs.length) { hs[k] = p.y; fixed[k] = 1; } }
  for (let it = 0; it < 8; it++) {
    for (let i = 1; i < hs.length; i++) if (!fixed[i]) { const ds = r.pts[i].s - r.pts[i - 1].s; hs[i] = clamp(hs[i], hs[i - 1] - g * ds, hs[i - 1] + g * ds); }
    for (let i = hs.length - 2; i >= 0; i--) if (!fixed[i]) { const ds = r.pts[i + 1].s - r.pts[i].s; hs[i] = clamp(hs[i], hs[i + 1] - g * ds, hs[i + 1] + g * ds); }
  }
  const sm = hs.slice(); smoothArr(sm, 3, 1);
  r.pts.forEach((p, i) => (p.h = fixed[i] ? hs[i] : sm[i]));
}

function findNodes() {
  const G = new Map(), C = 16, key = (i, j) => i * 4099 + j;
  for (const r of roads) for (let i = 0; i < r.pts.length - 1; i++) {
    const a = r.pts[i], b = r.pts[i + 1];
    for (let gi = Math.floor(Math.min(a.x, b.x) / C); gi <= Math.floor(Math.max(a.x, b.x) / C); gi++)
      for (let gj = Math.floor(Math.min(a.z, b.z) / C); gj <= Math.floor(Math.max(a.z, b.z) / C); gj++) {
        const k = key(gi, gj); if (!G.has(k)) G.set(k, []); G.get(k).push([r, i]);
      }
  }
  const raw = [];
  for (const list of G.values()) for (let u = 0; u < list.length; u++) for (let v = u + 1; v < list.length; v++) {
    const [ra, ia] = list[u], [rb, ib] = list[v]; if (ra === rb) continue;
    const p = ra.pts[ia], p2 = ra.pts[ia + 1], q = rb.pts[ib], q2 = rb.pts[ib + 1];
    const d1x = p2.x - p.x, d1z = p2.z - p.z, d2x = q2.x - q.x, d2z = q2.z - q.z, den = d1x * d2z - d1z * d2x;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((q.x - p.x) * d2z - (q.z - p.z) * d2x) / den, w = ((q.x - p.x) * d1z - (q.z - p.z) * d1x) / den;
    if (t < 0 || t > 1 || w < 0 || w > 1) continue;
    raw.push({ x: p.x + d1x * t, z: p.z + d1z * t, m: [{ r: ra, s: p.s + (p2.s - p.s) * t }, { r: rb, s: q.s + (q2.s - q.s) * w }] });
  }
  // T-junctions and corners: a road end that lands on another road
  for (const r of roads) for (const end of [0, r.pts.length - 1]) {
    const e = r.pts[end];
    let best = null;
    for (const o of roads) {
      if (o === r) continue;
      for (let i = 0; i < o.pts.length; i++) { const p = o.pts[i], d = Math.hypot(p.x - e.x, p.z - e.z); if (d < o.half + 3 && (!best || d < best.d)) best = { d, o, s: p.s, p }; }
    }
    if (best) raw.push({ x: best.p.x, z: best.p.z, m: [{ r, s: e.s }, { r: best.o, s: best.s }] });
  }
  for (const h of raw) {
    let n = nodes.find((n) => Math.hypot(n.x - h.x, n.z - h.z) < 12);
    if (!n) { n = { x: h.x, z: h.z, members: [], round: false }; nodes.push(n); }
    for (const m of h.m) if (!n.members.some((q) => q.r === m.r && Math.abs(q.s - m.s) < 14)) n.members.push(m);
  }
  for (const n of nodes) {
    n.round = !!PLAZA && Math.hypot(n.x - PLAZA.x, n.z - PLAZA.z) < 10;
    if (n.round) { n.x = PLAZA.x; n.z = PLAZA.z; }
    n.y = n.members.reduce((a, m) => a + roadPoint(m.r, m.s).h, 0) / n.members.length;
    // each road stops where the widest OTHER road's edge is (so a street stops at an avenue's edge and vice versa)
    for (const m of n.members) m.clear = n.round ? PLAZA.r : Math.max(...n.members.filter((q) => q.r !== m.r).map((q) => q.r.half), 0) + 1.5;
    n.clear = Math.max(...n.members.map((m) => m.clear));
  }
  for (const r of roads) r.deadEnds = [0, r.len].filter((s) => !nodes.some((n) => n.members.some((m) => m.r === r && Math.abs(m.s - s) < 3)));
  for (const n of nodes) for (const m of n.members) m.r.pins.push({ s: m.s, y: n.y });
}

function connector() {
  if (!CONNECTOR) return;
  const A = roads.find((r) => r.name === CONNECTOR.a), B = roads.find((r) => r.name === CONNECTOR.b);
  let best = null;
  for (let i = 0; i < A.pts.length; i += 8) for (let j = 0; j < B.pts.length; j += 8) {
    const a = A.pts[i], b = B.pts[j], d = Math.hypot(a.x - b.x, a.z - b.z);
    if (d < 140 || d > 330) continue;
    const score = Math.abs(a.h - b.h) * 9 + d * 0.4;
    if (!best || score < best.score) best = { score, a, b };
  }
  if (!best) return;
  const { a, b } = best, mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, nx = -(b.z - a.z), nz = b.x - a.x, l = Math.hypot(nx, nz);
  // one gentle arc, bowing away from the gap between the two hills
  const r = addRoad({ name: CONNECTOR.name, kind: CONNECTOR.kind, spline: true, pts: [[a.x, a.z], [mx + (nx / l) * 30, mz + (nz / l) * 30], [b.x, b.z]] });
  profile(r);
  // ramp the ends to meet the hill roads where it joins them
  const hs = r.pts.map((p) => p.h), n = hs.length;
  r.pts.forEach((p, i) => { const f = i / (n - 1); p.h = hs[i] + (a.h - hs[0]) * (1 - f) + (b.h - hs[n - 1]) * f; });
}

function stamp() {
  const W = new Float32Array(NX * NZ), HS = new Float32Array(NX * NZ);
  for (const r of roads) {
    const B = r.K.blend ?? (r.kind === 'hill' ? 14 : r.kind === 'narrow' ? 7 : 10), core = r.half + (r.K.edge ?? 1.5), R = core + B, best = new Map();
    for (let k = 0; k < r.pts.length - 1; k++) {
      const a = r.pts[k], b = r.pts[k + 1], sx = b.x - a.x, sz = b.z - a.z, L2 = sx * sx + sz * sz || 1;
      const i0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - R - MAP.x0) / CELL)), i1 = Math.min(NX - 1, Math.ceil((Math.max(a.x, b.x) + R - MAP.x0) / CELL));
      const j0 = Math.max(0, Math.floor((Math.min(a.z, b.z) - R - MAP.z0) / CELL)), j1 = Math.min(NZ - 1, Math.ceil((Math.max(a.z, b.z) + R - MAP.z0) / CELL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = MAP.x0 + i * CELL, z = MAP.z0 + j * CELL, t = clamp(((x - a.x) * sx + (z - a.z) * sz) / L2, 0, 1);
        const d = Math.hypot(x - (a.x + sx * t), z - (a.z + sz * t)); if (d > R) continue;
        const id = idx(i, j), cur = best.get(id);
        if (!cur || d < cur[0]) best.set(id, [d, a.h + (b.h - a.h) * t]);
      }
    }
    for (const [id, [d, h]] of best) {
      if (d > core && stampBlend && !stampBlend(MAP.x0 + (id % NX) * CELL, MAP.z0 + Math.floor(id / NX) * CELL)) continue; // (arc 2: crossing the river channel, an embankment with a wall, not a slope)
      const w = d <= core ? 1 : 1 - smooth(core, R, d);
      W[id] += w; HS[id] += w * h;
      const e = d - r.half; if (e < RD[id]) { RD[id] = e; RID[id] = r.id; }
    }
  }
  for (let k = 0; k < H.length; k++) if (W[k] > 0) H[k] += (HS[k] / W[k] - H[k]) * Math.min(1, W[k]);
  // flat lots (arc 2's car-show lot): one level, soft edges, counted as pavement
  for (const f of FLATS) {
    if (f.road && f.x === undefined) { // a pull-out beside a road, level with it (arc 2's lookouts): placed now that the road exists
      const r = roads.find((q) => q.name === f.road), p = roadPoint(r, f.s), L = Math.hypot(p.tx, p.tz) || 1, o = r.half + f.off;
      let nx = -p.tz / L, nz = p.tx / L; // outward: toward the side asked for (up or down the hill)
      if ((baseHeight(p.x + nx * o, p.z + nz * o) > baseHeight(p.x - nx * o, p.z - nz * o)) !== (f.side === 'up')) { nx = -nx; nz = -nz; }
      Object.assign(f, { x: p.x + nx * o, z: p.z + nz * o, y: p.h, nx, nz });
    }
    const y = f.y ?? roadBase(f.x, f.z), B = f.blend ?? 8;
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const x = MAP.x0 + i * CELL, z = MAP.z0 + j * CELL, e = f.r ? Math.hypot(x - f.x, z - f.z) - f.r : Math.max(Math.abs(x - f.x) - f.w / 2, Math.abs(z - f.z) - f.d / 2); // (round lots too)
      if (e > B) continue; const k = idx(i, j);
      if (f.road && RD[k] < 0.3) continue; // (a pull-out leaves its road's own surface alone)
      H[k] += (y - H[k]) * (1 - smooth(0, B, e)); if (e < 0) RD[k] = Math.min(RD[k], -1);
    }
  }
  // the plaza is one flat disc
  if (!PLAZA) return;
  const pr = PLAZA.r + 10;
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const x = MAP.x0 + i * CELL, z = MAP.z0 + j * CELL, d = Math.hypot(x - PLAZA.x, z - PLAZA.z);
    if (d < pr) { const k = idx(i, j), y = nodes.find((n) => n.round)?.y ?? H[k]; H[k] += (y - H[k]) * (1 - smooth(PLAZA.r + 2, pr, d)); if (d < PLAZA.r) { RD[k] = Math.min(RD[k], -1); } }
  }
}

export function buildTerrain() {
  if (built) return; built = true;
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) H[idx(i, j)] = baseHeight(MAP.x0 + i * CELL, MAP.z0 + j * CELL);
  for (const def of ROADS) addRoad(def);
  roads.forEach(profile);
  connector();
  findNodes();
  roads.forEach(finalize);
  stamp();
}

export function heightAt(x, z) {
  const fx = (x - MAP.x0) / CELL, fz = (z - MAP.z0) / CELL;
  if (fx < 0 || fz < 0 || fx >= NX - 1 || fz >= NZ - 1) return baseHeight(x, z);
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = idx(i, j);
  return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + NX] * (1 - u) + H[k + NX + 1] * u) * v;
}
// nearest street: { road, edge } — edge < 0 means on the asphalt, small positive = sidewalk
export function roadAt(x, z) {
  const i = Math.round((x - MAP.x0) / CELL), j = Math.round((z - MAP.z0) / CELL);
  if (i < 0 || j < 0 || i >= NX || j >= NZ) return { road: null, edge: 1e9 };
  const k = idx(i, j); return { road: RID[k] >= 0 ? roads[RID[k]] : null, edge: RD[k] };
}
export function surface(x, z) {
  const { edge } = roadAt(x, z), d = districtAt(x, z);
  if (edge < 0.6) return 'road';
  if (d === 'beach' || d === 'sea') return 'sand';
  if ((d === 'hills' || d === 'headland') && edge > 3) return 'grass';
  return 'road';
}
export function slopeAt(x, z) {
  const e = 1.5; return Math.hypot(heightAt(x + e, z) - heightAt(x - e, z), heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
}
// Bake a positioned flat mesh into world space and drape every vertex onto the terrain.
export function drape(mesh, lift = 0) {
  mesh.updateMatrix();
  const geo = mesh.geometry.clone(); geo.applyMatrix4(mesh.matrix);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, heightAt(p.getX(i), p.getZ(i)) + lift);
  geo.computeVertexNormals();
  mesh.geometry = geo; mesh.position.set(0, 0, 0); mesh.rotation.set(0, 0, 0); mesh.scale.set(1, 1, 1);
  return mesh;
}
export { districtAt };
