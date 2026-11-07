/* shops.js — the four places that sell you noise. Each one fronts a street: a storefront with a neon sign and a lit
   garage door, an asphalt forecourt, and a glowing pad. Stop on the pad and press Enter to go in.
   Woofer King (by the plaza) · Chapa y Bajo (Barrio Color) · Baterías El Rayo (the port) · Sonido Pirata (behind the containers). */
import * as THREE from 'three';
import { roads, roadPoint, heightAt } from './terrain.js';
import { SHOPS } from '../game/parts.js';
import { SHOPS2 } from '../game/hydro.js';

const T = THREE;
// road + a point near where the shop should be + a point on the side of the road it should face away from
export const SITES = [
  { id: 'woofer', road: 'Av. Independencia', near: [-20, 6], toward: [40, 6] },
  { id: 'chapa', road: 'Calle Marea', near: [-200, -276], toward: [-150, -276] },
  { id: 'rayo', road: 'Av. del Puerto', near: [-78, -320], toward: [-78, -400] },
  { id: 'pirata', road: 'Calle Grúa', near: [-200, -428], toward: [-260, -428], style: 'container' },
];
// arc 2 (Santa Llanta): the hydraulics shop next to where you start, batteries in Centro, chrome by the park, the sketchy one in the oil field
export const SITES2 = [
  { id: 'brinco', road: 'Bulevar Bajito', near: [-196, 0], toward: [-196, -40], wall: '#7a2a24' },
  { id: 'pilas', road: 'Av. Central', near: [40, 62], toward: [80, 62], wall: '#6a5a1e' },
  { id: 'cromo', road: 'Av. Paloma', near: [-150, 255], toward: [-150, 290], wall: '#4a2a6a' },
  { id: 'orbita', road: 'Camino de los Pozos', near: [600, -310], toward: [600, -360], style: 'container' },
];
const PAD_R = 3.4, FORE = 11; // pad radius (m), forecourt depth (m) between the road edge and the shop front

// where each shop sits (pure math, so buildings.js can keep the lots free before anything is built)
export function shopFrames(sites = SITES, shops = SHOPS) {
  return sites.map((S) => {
    const r = roads.find((x) => x.name === S.road);
    let best = 0, bd = Infinity;
    for (let s = 0; s <= r.len; s += 1) { const p = roadPoint(r, s), d = Math.hypot(p.x - S.near[0], p.z - S.near[1]); if (d < bd) { bd = d; best = s; } }
    const p = roadPoint(r, best), tl = Math.hypot(p.tx, p.tz) || 1, tx = p.tx / tl, tz = p.tz / tl;
    let nx = -tz, nz = tx; if (nx * (S.toward[0] - p.x) + nz * (S.toward[1] - p.z) < 0) { nx = -nx; nz = -nz; }
    const ex = p.x + nx * r.half, ez = p.z + nz * r.half;                // road edge
    const fx = ex + nx * FORE, fz = ez + nz * FORE;                     // shop front (facade) center
    const px = ex + nx * 5.2, pz = ez + nz * 5.2;                       // the pad
    return { ...S, shop: shops[S.id], nx, nz, tx, tz, ex, ez, fx, fz, px, pz, py: heightAt(px, pz), lot: [ex + nx * 12, ez + nz * 12, 19] };
  });
}

function interiorCanvas(A, color) {
  return A.cv(128, 96, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 96); gr.addColorStop(0, '#2a1a10'); gr.addColorStop(1, '#ffcf8a'); g.fillStyle = gr; g.fillRect(0, 0, 128, 96);
    g.fillStyle = '#1a1018'; for (const y of [20, 50]) g.fillRect(4, y, 120, 3);                  // shelves
    const r = A.rng(color.length * 7);
    for (const y of [4, 34]) for (let x = 6; x < 120; x += 16 + ((r() * 6) | 0)) {             // speaker boxes on the shelves
      const w = 12 + ((r() * 6) | 0), h = 14; g.fillStyle = '#16121c'; g.fillRect(x, y + 16 - h, w, h);
      g.fillStyle = '#3a3440'; g.beginPath(); g.arc(x + w / 2, y + 16 - h / 2, w * 0.32, 0, 7); g.fill();
      g.strokeStyle = color; g.lineWidth = 1; g.beginPath(); g.arc(x + w / 2, y + 16 - h / 2, w * 0.36, 0, 7); g.stroke();
    }
    g.fillStyle = '#120c14'; g.fillRect(20, 64, 52, 32); g.fillRect(84, 70, 30, 26);              // a car-shaped blob and a counter
    g.fillStyle = color; g.fillRect(20, 62, 52, 2);
  });
}
function padCanvas(A, color) {
  return A.cv(128, 160, (g) => {
    g.strokeStyle = color; g.lineWidth = 7; g.shadowColor = color; g.shadowBlur = 10;
    g.beginPath(); g.roundRect(10, 10, 108, 140, 16); g.stroke();
    g.lineWidth = 5; for (const y of [56, 84, 112]) { g.beginPath(); g.moveTo(40, y + 14); g.lineTo(64, y); g.lineTo(88, y + 14); g.stroke(); }
  });
}

export function buildShops(ctx, frames = shopFrames()) {
  const { e, A, col, chunk } = ctx, cm = (k, o) => A.cm(e, k, o), pads = [];
  for (const F of frames) {
    const S = F.shop, y0 = heightAt(F.fx, F.fz), g = new T.Group(), rot = Math.atan2(-F.nx, -F.nz); // local +Z faces the street
    g.position.set(F.fx, y0, F.fz); g.rotation.y = rot;
    const W = F.style === 'container' ? 12.2 : 16, D = F.style === 'container' ? 5 : 12, H = F.style === 'container' ? 3.4 : 7;
    if (F.style === 'container') {
      const box = new T.Mesh(A.tint(new T.BoxGeometry(W, 2.9, D).translate(0, 1.45, -D / 2), '#2e7a3a'), cm('container', { vertexColors: true, color: 0xffffff })); g.add(box);
      const tarp = new T.Mesh(A.tint(new T.BoxGeometry(W + 1.2, 0.12, 3.2).translate(0, 3.1, 1.2), '#3a6ab0'), A.plainMat(e)); tarp.rotation.x = -0.12; g.add(tarp);
      for (const s of [-1, 1]) { const pole = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 3), cm('lampPole', { color: 0x2a2630 })); pole.position.set(s * (W / 2 + 0.4), 1.5, 2.6); g.add(pole); }
    } else {
      const wm = A.plainMat(e), wall = F.wall || { woofer: '#2a3c66', chapa: '#6a2a52', rayo: '#5a5226' }[F.id];
      const main = new T.Mesh(A.tint(A.boxGeo(W, H, D, 12), wall), [wm, wm, cm('roof', { color: 0x2a2236 }), cm('roof', { color: 0x2a2236 }), wm, wm]);
      // a backlit box sign on the roof so you can spot the shop from down the street
      const box = new T.Mesh(A.tint(new T.BoxGeometry(W * 0.8, 2.2, 0.5), '#16121c'), A.plainMat(e)); box.position.set(0, H + 1.5, -1.2); g.add(box);
      for (const sx of [-1, 1]) { const leg = new T.Mesh(new T.BoxGeometry(0.15, 1.2, 0.15), cm('lampPole', { color: 0x2a2630 })); leg.position.set(sx * W * 0.3, H + 0.3, -1.2); g.add(leg); }
      main.position.z = -D / 2; g.add(main);
      const trim = A.strip(e, W, 0.16, 0.16, S.hex, 2.6); trim.position.set(0, H - 0.3, 0.1); g.add(trim);
      const trim2 = A.strip(e, W, 0.12, 0.12, S.hex, 2.2); trim2.position.set(0, 4.7, 0.1); g.add(trim2);
    }
    // the open garage door: warm light and shelves full of speakers
    const dw = F.style === 'container' ? 5 : 7, dh = F.style === 'container' ? 2.6 : 4.2;
    const door = new T.Mesh(new T.PlaneGeometry(dw, dh), cm('shopInside/' + F.id, { map: ctx.PS1.tex(interiorCanvas(A, S.color)), lit: false, boost: 1.25 }));
    door.position.set(F.style === 'container' ? -2.5 : -2, dh / 2, 0.03); g.add(door);
    const sign = A.neonSign(e, S.name, S.color, F.style === 'container' ? 7 : W * 0.75, { font: '"Russo One", sans-serif', fill: true, scale: 0.62, boost: 1.25 });
    sign.position.set(0, F.style === 'container' ? 3.9 : H + 1.5, F.style === 'container' ? 0.25 : -0.92); if (F.style === 'container') sign.rotation.z = -0.06; g.add(sign);
    if (F.style !== 'container') {
      const tag = A.neonSign(e, S.tag.split(' · ')[0].toUpperCase(), S.color, 6.5, { font: '"Russo One", sans-serif', fill: true, scale: 0.5, boost: 1.1 });
      tag.position.set(4.3, 5.4, 0.2); g.add(tag);
    }
    // forecourt + pad
    // the forecourt follows the ground (draped), so the pad never ends up under it
    const fg = new T.PlaneGeometry(W + 4, FORE + 0.6, 8, 6).rotateX(-Math.PI / 2).translate(0, 0, (FORE + 0.6) / 2 - 0.3);
    const fore = new T.Mesh(fg, cm('miradorPark', { map: A.TX.asphalt, rx: 8, ry: 8, po: 2 })); g.add(fore); g.updateMatrixWorld(true);
    const fp = fg.attributes.position, wv = new T.Vector3();
    for (let i = 0; i < fp.count; i++) { wv.set(fp.getX(i), 0, fp.getZ(i)).applyMatrix4(g.matrixWorld); fp.setY(i, heightAt(wv.x, wv.z) - y0 + 0.06); }
    fg.computeVertexNormals();
    const padMat = A.cm(e, 'shopPad/' + F.id, { map: ctx.PS1.tex(padCanvas(A, S.color), { clamp: true, smooth: true }), lit: false, additive: true, boost: 1.6, po: 4 });
    const pad = new T.Mesh(new T.PlaneGeometry(3.6, 4.6).rotateX(-Math.PI / 2), padMat);
    g.add(pad); g.updateMatrixWorld(true);
    pad.position.copy(g.worldToLocal(new T.Vector3(F.px, heightAt(F.px, F.pz) + 0.11, F.pz)));
    chunk(F.fx, F.fz).g.add(g);
    // walls you can hit
    const c = Math.cos(rot), s = Math.sin(rot), corners = [[-W / 2, -D], [W / 2, -D], [W / 2, 0], [-W / 2, 0]].map(([lx, lz]) => [F.fx + lx * c + lz * s, F.fz - lx * s + lz * c]);
    for (let k = 0; k < 4; k++) col.seg(corners[k][0], corners[k][1], corners[(k + 1) % 4][0], corners[(k + 1) % 4][1], 0.1);
    e.pool.push({ pos: new T.Vector3(F.fx + F.nx * 3, y0 + 4, F.fz + F.nz * 3), color: new T.Color(S.hex), range: 18, intensity: 0.9 });
    e.pool.push({ pos: new T.Vector3(F.px, F.py + 3, F.pz), color: new T.Color(0xffd2a0), range: 10, intensity: 0.5 });
    pads.push({ ...F, mat: padMat });
  }
  return {
    sites: pads,
    // the shop whose pad you're on (or null)
    at(x, z) { for (const p of pads) if (Math.hypot(x - p.px, z - p.pz) < PAD_R) return p; return null; },
    update(t) { for (const p of pads) p.mat.uniforms.uBoost.value = 1.2 + Math.sin(t * 4) * 0.5; },
  };
}
