/* city.js — assembles the world from the plan: terrain → ground → streets → landmarks → buildings → street life.
   Static geometry is merged per area into a few draw calls. Also exports the collision grid. */
import * as THREE from 'three';
import { PS1 } from '../engine/ps1.js';
import { ASSETS } from '../engine/assets.js';
import { mergeStatic } from '../engine/merge.js';
import { makeFar } from './sky.js';
import { buildTerrain, roads, nodes, roadPoint, heightAt, slopeAt } from './terrain.js';
import { PLAZA, STRIP, MIRADOR, FARO, ALTO, SHOP, SPAWN, BOUNDS, coastX } from './plan.js';
import { buildGround } from './ground.js';
import { buildRoads } from './roads.js';
import { buildBuildings } from './buildings.js';
import { buildPlaza, buildStrip, buildMirador, buildFaro, buildPort, buildAntenna, points } from './landmarks.js';
import { makeProps } from './props.js';
import { buildShops, shopFrames } from './shops.js';
import { makeStreakBatch } from '../engine/streaks.js';

const T = THREE;
export { PLAZA, STRIP, SHOP, SPAWN, BOUNDS, MIRADOR, FARO };

export class Collider {
  constructor(cell = 24) { this.cell = cell; this.map = new Map(); }
  key(i, j) { return i * 10007 + j; }
  insert(s, x0, z0, x1, z1) {
    const c = this.cell;
    for (let i = Math.floor(x0 / c); i <= Math.floor(x1 / c); i++) for (let j = Math.floor(z0 / c); j <= Math.floor(z1 / c); j++) {
      const k = this.key(i, j); if (!this.map.has(k)) this.map.set(k, []); this.map.get(k).push(s);
    }
  }
  box(x0, z0, x1, z1) { const s = { type: 'box', x0, z0, x1, z1 }; this.insert(s, x0, z0, x1, z1); return s; }
  circle(x, z, r) { const s = { type: 'circle', x, z, r }; this.insert(s, x - r, z - r, x + r, z + r); return s; }
  seg(x1, z1, x2, z2, r) { const s = { type: 'seg', x1, z1, x2, z2, r }; this.insert(s, Math.min(x1, x2) - r, Math.min(z1, z2) - r, Math.max(x1, x2) + r, Math.max(z1, z2) + r); return s; }
  query(x, z, r, out = new Set()) {
    out.clear(); const c = this.cell;
    for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++) for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++) {
      const a = this.map.get(this.key(i, j)); if (a) for (const s of a) out.add(s);
    }
    return out;
  }
}

export function buildCity() {
  buildTerrain();
  const A = ASSETS, TX = A.TX, rnd = A.rng(2026);
  const e = PS1.env({ ambient: 0x1c1030, sky: 0x4a2a6a, ground: 0x1a0c20, fogColor: 0x5a2350, fogNear: 40, fogFar: 250 });
  const scene = new T.Scene(), col = new Collider(), streaks = [], updaters = [];
  const sky = makeFar(e, { seaY: 0 }); scene.add(sky.far);

  const chunks = new Map();
  const chunk = (x, z) => {
    const k = Math.floor((x + 1000) / 250) + ":" + Math.floor((z + 1000) / 250);
    if (!chunks.has(k)) chunks.set(k, { g: new T.Group(), halos: [], red: [] });
    return chunks.get(k);
  };
  const lampParts = { pole: A.cm(e, 'lampPole', { color: 0x2a2630 }), head: A.cm(e, 'lampHead', { color: 0xffa040, lit: false, boost: 2.4 }) };
  const poleGeo = new T.CylinderGeometry(0.08, 0.13, 7.2, 5), armGeo = new T.BoxGeometry(2.3, 0.09, 0.09), headGeo = new T.BoxGeometry(0.7, 0.14, 0.32);
  function lamp(parent, x, z, rotY) {
    const g = new T.Group(); g.position.set(x, heightAt(x, z), z); g.rotation.y = rotY;
    const p = new T.Mesh(poleGeo, lampParts.pole); p.position.y = 3.6; g.add(p);
    const a = new T.Mesh(armGeo, lampParts.pole); a.position.set(-1.1, 7.15, 0); g.add(a);
    const h = new T.Mesh(headGeo, lampParts.head); h.position.set(-2.15, 7.05, 0); g.add(h);
    (parent || chunk(x, z).g).add(g); g.updateMatrixWorld(true);
    const hp = new T.Vector3(-2.15, 6.9, 0).applyMatrix4(g.matrixWorld);
    chunk(x, z).halos.push(hp.x, hp.y, hp.z);
    e.pool.push({ pos: hp, color: new T.Color(0xffa040), range: 20, intensity: 0.8 });
    if (slopeAt(hp.x, hp.z) < 0.03) { const s = A.streak(e, 0xffa040, 14, 1.7, 0.5); s.position.set(hp.x, heightAt(hp.x, hp.z) + 0.06, hp.z); streaks.push(s); chunk(x, z).g.add(s); }
    col.circle(x, z, 0.25);
  }
  // buildings get their own chunks: merged with an aBld tag so the finale's earthquake can topple each one (see merge.js)
  const bchunks = new Map(), buildings = [];
  const bchunk = (x, z) => {
    const k = Math.floor((x + 1000) / 250) + ':' + Math.floor((z + 1000) / 250);
    if (!bchunks.has(k)) bchunks.set(k, { g: new T.Group() });
    return bchunks.get(k);
  };
  const addBuilding = (g, x, z, base) => buildings.push({ g, x, z, base });
  const ctx = { e, A, col, streaks, chunk, bchunk, addBuilding, lamp, PS1, hasLot: (x, z) => Math.hypot(x - MIRADOR.x, z - MIRADOR.z) < 28 || Math.hypot(x - ALTO.x, z - ALTO.z) < 30 };
  const P = makeProps(ctx);

  scene.add(buildGround(ctx));
  const R = buildRoads(ctx);

  /* ---------- landmarks ---------- */
  const plazaY = nodes.find((n) => n.round)?.y ?? heightAt(PLAZA.x, PLAZA.z);
  const plaza = buildPlaza(ctx, { x: PLAZA.x, y: plazaY, z: PLAZA.z });
  { // the plaza's corner buildings come down in the finale too
    plaza.group.updateMatrixWorld(true); const bx = new T.Box3(), c = new T.Vector3();
    for (const cb of plaza.corners) { bx.setFromObject(cb); bx.getCenter(c); cb.userData.plazaBld = { x: c.x, z: c.z, base: bx.min.y, h: bx.max.y - bx.min.y }; }
    for (const ex of plaza.extras) ex.userData.plazaRide = ex.userData.rideWith.userData.plazaBld;
  }
  updaters.push(plaza.update);
  const stripY = heightAt(STRIP.x, (STRIP.z0 + STRIP.z1) / 2);
  scene.add(mergeStatic(buildStrip(ctx, STRIP, stripY).group));
  const mir = buildMirador(ctx, MIRADOR); scene.add(mergeStatic(mir.group)); scene.add(points(mir.bulbs, 0xffe0b0, 0.5));
  const faro = buildFaro(ctx, FARO); scene.add(faro.group); updaters.push(faro.update);
  const ant = buildAntenna(ctx, ALTO, roads.find((r) => r.name === 'Subida Barrio Alto')); scene.add(mergeStatic(ant.group));
  const port = buildPort(ctx, -346, -468, -336); scene.add(mergeStatic(port.group));
  const blink = new T.PointsMaterial({ map: TX.halo, size: 3, color: 0xff2030, blending: T.AdditiveBlending, transparent: true, depthWrite: false });
  scene.add(new T.Points(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(port.reds, 3)), blink));
  scene.add(new T.Points(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(ant.reds, 3)), blink));
  updaters.push((t) => { blink.opacity = Math.sin(t * 3) > 0 ? 1 : 0.15; });

  /* ---------- the shops (their lots are kept free of buildings) ---------- */
  const shopF = shopFrames(); ctx.reserved = shopF.map((f) => f.lot);
  const shops = buildShops(ctx, shopF); updaters.push((t) => shops.update(t));

  /* ---------- buildings ---------- */
  buildBuildings(ctx, P);
  for (const cb of plaza.corners) { const p = cb.userData.plazaBld; addBuilding(cb, p.x, p.z, p.base); }
  const box = new T.Box3();
  for (const b of buildings) {
    b.g.updateWorldMatrix(true, true); box.setFromObject(b.g);
    b.h = Math.max(2, box.max.y - b.base); b.seed = Math.max(0.02, ((Math.sin(b.x * 12.9898 + b.z * 78.233) * 43758.5453) % 1 + 1) % 1);
    b.g.userData.bld = [b.base, b.x, b.z, b.seed]; delete b.g;
  }
  for (const ex of plaza.extras) { const r = ex.userData.rideWith.userData.bld; if (r) ex.userData.bld = r; }
  scene.add(mergeStatic(plaza.group, { bld: true }));

  /* ---------- street life ---------- */
  for (const L of R.lightPos) P.trafficLights(L.x, L.z, L.wNS, L.wEW);
  const nearNode = (r, s, pad) => nodes.some((n) => n.members.some((m) => m.r === r && Math.abs(m.s - s) < n.clear + pad));
  const inStrip = (x, z) => Math.abs(x - STRIP.x) < 14 && z > STRIP.z0 - 3 && z < STRIP.z1 + 3;
  const PARK = [0x8a8a96, 0x3a6bd5, 0xe4e0ea, 0xc8242c, 0x2a8a5a, 0x18161c, 0xd8c8a0, 0x6a3a8a];
  for (const r of roads) {
    if (r.kind === 'street') for (const side of [1, -1]) for (let s = 12; s < r.len - 10; s += 6.4 + rnd() * 3) {
      if (nearNode(r, s, 6) || rnd() < 0.4) continue;
      const p = roadPoint(r, s), x = p.x - p.tz * (r.half - 1.3) * side, z = p.z + p.tx * (r.half - 1.3) * side;
      if (inStrip(x, z) || shopF.some((f) => Math.hypot(x - f.ex, z - f.ez) < 13)) continue;
      const dx = p.tx * side, dz = p.tz * side; P.parked(x, z, Math.atan2(-dx, -dz), PARK[Math.floor(rnd() * PARK.length)]);
    }
    if (r.kind === 'avenue') for (let s = 18, k = 0; s < r.len - 12; s += 15, k++) {
      if (nearNode(r, s, 4)) continue;
      const p = roadPoint(r, s);
      if (k % 2) P.jacaranda(p.x, p.z, 0.75); else { const pl = A.palm(e, 7 + rnd() * 3, 600 + k + r.id * 50); pl.position.set(p.x, heightAt(p.x, p.z) + 0.12, p.z); chunk(p.x, p.z).g.add(pl); col.circle(p.x, p.z, 0.35); }
    }
    if (r.kind === 'rambla') for (let s = 8; s < r.len - 8; s += 14) { // palms on the promenade (sea side = west)
      if (nearNode(r, s, 2)) continue;
      const p = roadPoint(r, s), sg = -p.tz < 0 ? 1 : -1, x = p.x - p.tz * sg * (r.half + 2.4), z = p.z + p.tx * sg * (r.half + 2.4);
      const pl = A.palm(e, 7 + rnd() * 4, 1200 + s); pl.position.set(x, heightAt(x, z), z); chunk(x, z).g.add(pl); col.circle(x, z, 0.3);
    }
    if (r.name === 'Calle Colorida') P.stringLightsRoad(r, 4, Math.min(r.len - 4, 290), r.half + 2.2);
    if (r.name.startsWith('Pasaje') && roadPoint(r, 0).z < -220) P.stringLightsRoad(r, 4, r.len - 4, r.half + 2.2);
  }
  for (let k = 0; k < 70; k++) { const z = -320 + rnd() * 570, x = coastX(z) + 4 + rnd() * 26; if (heightAt(x, z) < 0.4) continue; const pl = A.palm(e, 6 + rnd() * 5, 1500 + k); pl.position.set(x, heightAt(x, z), z); chunk(x, z).g.add(pl); col.circle(x, z, 0.3); }
  const promenade = (z) => { const x = coastX(z) + 44 - 8 - 3.2; return [x, z]; };
  for (const z of [-90, 70]) { const [x, zz] = promenade(z); P.choripan(x, zz, Math.PI / 2); }
  P.choripan(PLAZA.x - 20, PLAZA.z + 33, Math.atan2(20, -33));
  P.choripan(-63, -236, Math.PI);
  P.searchlight(scene, STRIP.x, stripY + 24.4, (STRIP.z0 + STRIP.z1) / 2, 0xff6ab8, 2.1);
  P.searchlight(scene, PLAZA.x - 42, plazaY + 26.4, PLAZA.z + 42, 0xc8b0ff, 0);
  { const z = 150, x = coastX(z) + 14; P.searchlight(scene, x, heightAt(x, z), z, 0x7ae8ff, 4.3); }
  updaters.push(P.finish(scene));
  const lights = R.lightPos;

  /* ---------- merge static geometry per area ---------- */
  const haloMat = new T.PointsMaterial({ map: TX.halo, size: 3.4, color: 0xffa040, blending: T.AdditiveBlending, transparent: true, depthWrite: false });
  const redMat = new T.PointsMaterial({ map: TX.halo, size: 2.4, color: 0xff2030, blending: T.AdditiveBlending, transparent: true, depthWrite: false });
  const cloud = (arr, mat) => scene.add(new T.Points(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(arr, 3)), mat));
  for (const { g, halos, red } of chunks.values()) { mergeStatic(g); scene.add(g); if (halos.length) cloud(halos, haloMat); if (red.length) cloud(red, redMat); }
  for (const { g } of bchunks.values()) { mergeStatic(g, { bld: true }); scene.add(g); }
  const kept = []; scene.traverse((o) => { if (o.userData.bldOf) kept.push(o); }); // signs / halos on buildings: hidden when theirs falls

  /* ---------- edges: the sea and the map bounds ---------- */
  for (let z = BOUNDS.z0; z < BOUNDS.z1; z += 8) col.seg(coastX(z) - 7, z, coastX(z + 8) - 7, z + 8, 1);
  col.box(-2000, -2000, BOUNDS.x0, 2000); col.box(BOUNDS.x1, -2000, 2000, 2000); col.box(-2000, -2000, 2000, BOUNDS.z0); col.box(-2000, BOUNDS.z1, 2000, 2000);

  // streaks: collect the markers into one batched mesh
  scene.updateMatrixWorld(true);
  const specs = streaks.map((s) => { const v = new T.Vector3(); s.getWorldPosition(v); s.removeFromParent(); return { x: v.x, y: v.y, z: v.z, ...s.userData.streak }; });
  const batch = makeStreakBatch(e, TX.streak, specs); scene.add(batch.mesh);
  return {
    scene, env: e, col, streaks, lights, lightState: P.lightState, shops, sky, buildings, kept, glowMats: [haloMat, redMat, blink],
    update(t, dt, camera) {
      sky.update(camera, t);
      for (const u of updaters) u(t, dt);
      batch.update(camera);
    },
  };
}
