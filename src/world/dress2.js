/* dress2.js — what stands around Santa Llanta's crowds (spots2.js), so you can tell who hangs out where from down the street:
   the abuelitos' domino table and bench, the paletero's cart, surfboards stuck in the sand, the skaters' kicker and rail,
   the quinceañera's party tent, the taco stands and the Centro's kiosco, the car clubs' lowriders and banners, and up on
   El Cerro the arch and the red carpet of La Gran Exhibición. Plus the lowrider itself (long, low, candy paint, whitewalls,
   gold wire rims), parked all over arc 2. Everything goes into the city's chunk groups (merged later). */
import * as THREE from 'three';
import { PS1 } from '../engine/ps1.js';
import { heightAt, roads, roadPoint } from './terrain.js';
import { SUMMIT, LOT } from './plan2.js';
import { crowdSpots2, summitEntry } from './spots2.js';

const T = THREE;
export const CANDY2 = [0x8a0a2a, 0x0a6a8a, 0x5a1a8a, 0xd8a020, 0x1a7a3a, 0xe8e8f0, 0x101018, 0xc84a1a, 0x2a3aa8];

// the lowrider: its nose is local -z. pose 0 flat · 1 nose up · 2 on three wheels (nose up, rolled)
export function lowriderMaker(A, cm, rnd) {
  const wall = cm('lr_wall', { color: 0xf4f2ec }), tireM = cm('lr_tire', { color: 0x141216 }), glassM = cm('lr_glass', { color: 0x10141c, emap: A.TX.gloss, emBoost: 0.6 });
  const gold = cm('sm_gold', { color: 0xf2c440, emap: A.TX.gloss, emBoost: 0.5, spec: 0.9 }), chrome = cm('sm_chrome', { color: 0xdcdce4, emap: A.TX.gloss, emBoost: 0.6, spec: 1 });
  const tireG = new T.CylinderGeometry(0.34, 0.34, 0.22, 10).rotateZ(Math.PI / 2), wallG = new T.CylinderGeometry(0.27, 0.27, 0.23, 10).rotateZ(Math.PI / 2), rimG = new T.CylinderGeometry(0.19, 0.19, 0.25, 8).rotateZ(Math.PI / 2);
  return (color, pose = 0) => {
    const c = new T.Group(), paint = cm('lr' + color, { color, emap: A.TX.gloss, emBoost: 0.55, spec: 0.8 });
    const body = new T.Mesh(new T.BoxGeometry(2.05, 0.62, 5.9), paint); body.position.y = 0.6; c.add(body);
    const cab = new T.Mesh(new T.BoxGeometry(1.8, 0.55, 2.4), glassM); cab.position.set(0, 1.18, 0.35); c.add(cab);
    const roof = new T.Mesh(new T.BoxGeometry(1.84, 0.08, 2.1), rnd() < 0.4 ? wall : paint); roof.position.set(0, 1.48, 0.4); c.add(roof);
    for (const z of [-2.98, 2.98]) { const b = new T.Mesh(new T.BoxGeometry(2.1, 0.22, 0.12), chrome); b.position.set(0, 0.42, z); c.add(b); }
    for (const [x, z] of [[-0.98, 1.85], [0.98, 1.85], [-0.98, -1.85], [0.98, -1.85]]) {
      for (const [g, m] of [[tireG, tireM], [wallG, wall], [rimG, gold]]) { const t = new T.Mesh(g, m); t.position.set(x, 0.34, z); c.add(t); }
    }
    if (pose === 1) { c.rotation.x = 0.16; c.position.y = 0.5; } else if (pose === 2) { c.rotation.x = 0.12; c.rotation.z = 0.12; c.position.y = 0.45; }
    const g = new T.Group(); g.add(c); return g;
  };
}

export function dressCrowds2({ A, cm, col, chunk, e, rnd, lowrider }) {
  const white = cm('d2white', { color: 0xf2f0ea }), wood = cm('d2wood', { color: 0x8a6440 }), dark = cm('d2dark', { color: 0x2a2630 }), metal = cm('d2metal', { color: 0x9a9894 });
  const tint = cm('d2tint', { vertexColors: true });
  const box = (w, h, d, m, x, y, z, color) => { const o = new T.Mesh(color ? A.tint(new T.BoxGeometry(w, h, d), color) : new T.BoxGeometry(w, h, d), color ? tint : m); o.position.set(x, y, z); return o; };
  const sign = (text, w, h, bg, fg, px = 256) => {
    const ph = Math.round(px * h / w), tex = PS1.tex(A.cv(px, ph, (g) => { g.fillStyle = bg; g.fillRect(0, 0, px, ph); g.fillStyle = fg; g.font = `bold ${Math.round(ph * 0.62)}px "Russo One", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, px / 2, ph * 0.54); }), { clamp: true });
    return new T.Mesh(new T.PlaneGeometry(w, h), cm('d2sign' + text, { map: tex, side: T.DoubleSide }));
  };
  // a banner on two posts, facing local +z
  const banner = (text, w, h, y, bg, fg) => { const g = new T.Group(), s = sign(text, w, h, bg, fg); s.position.set(0, y, 0); g.add(s); for (const x of [-w / 2 - 0.12, w / 2 + 0.12]) g.add(box(0.14, y + h / 2, 0.14, metal, x, (y + h / 2) / 2, 0)); return g; };

  for (const c of crowdSpots2()) {
    // local frame: u along the street, v outward (away from it); props are built facing local +z = toward the street
    const at = (u, v) => [c.x + c.tx * u + c.nx * v, c.z + c.tz * u + c.nz * v], face = Math.atan2(-c.nx, -c.nz);
    const put = (o, u, v, rot = 0, lift = 0) => { const [x, z] = at(u, v); o.position.set(x, heightAt(x, z) + lift, z); o.rotation.y = face + rot; chunk(x, z).g.add(o); return [x, z]; };
    const solid = (u, v, r) => { const [x, z] = at(u, v); col.circle(x, z, r); };
    const car = (u, v, color, pose, rot = Math.PI) => { put(lowrider(color, pose), u, v, rot); const [x, z] = at(u, v), a = face + rot, fx = Math.sin(a), fz = Math.cos(a); for (const k of [-1.7, 0, 1.7]) col.circle(x + fx * k, z + fz * k, 1.1); };

    if (c.dress === 'dominoes') { // a folding table in the middle of them, a bench behind
      const t = new T.Group(); t.add(box(1.1, 0.06, 1.1, wood, 0, 0.74, 0)); t.add(box(0.1, 0.72, 0.1, metal, 0, 0.36, 0));
      for (let k = 0; k < 7; k++) t.add(box(0.11, 0.03, 0.22, white, -0.36 + (k % 4) * 0.24, 0.79, k < 4 ? -0.2 : 0.22));
      put(t, 0, 0);
      const b = new T.Group(); b.add(box(2.6, 0.08, 0.5, wood, 0, 0.46, 0)); b.add(box(2.6, 0.45, 0.06, wood, 0, 0.82, -0.24)); for (const x of [-1.1, 1.1]) b.add(box(0.08, 0.45, 0.45, metal, x, 0.22, 0));
      put(b, 0, 3.7); solid(0, 3.7, 0.6);
    } else if (c.dress === 'cart') { // the paletero's cart (the ice cream), under a striped umbrella
      const t = new T.Group(); t.add(box(1.4, 0.75, 0.8, white, 0, 0.78, 0)); t.add(box(1.42, 0.22, 0.82, null, 0, 0.9, 0, '#ff6aa8'));
      for (const x of [-0.55, 0.55]) { const w = new T.Mesh(new T.CylinderGeometry(0.3, 0.3, 0.08, 10).rotateX(Math.PI / 2), dark); w.position.set(x, 0.3, 0.42); t.add(w); }
      t.add(box(0.06, 0.06, 0.9, metal, -0.85, 1.15, 0)); t.add(box(0.05, 2.0, 0.05, metal, 0.4, 1.6, 0));
      const u = new T.Mesh(A.tint(new T.ConeGeometry(1.15, 0.45, 8), '#ffd23a'), tint); u.position.set(0.4, 2.5, 0); t.add(u);
      put(t, 0, 0);
    } else if (c.dress === 'boards') { // surfboards stuck in the sand behind them
      const B = ['#ffd23a', '#3ad8d0', '#ff5a8a', '#f4f0ea'];
      B.forEach((col2, k) => { const s = new T.Group(); s.add(box(0.56, 2.0, 0.09, null, 0, 0.95, 0, col2)); s.add(box(0.36, 0.4, 0.09, null, 0, 2.1, 0, col2)); s.add(box(0.06, 2.0, 0.1, null, 0, 0.95, 0, '#ffffff')); put(s, -2.4 + k * 1.6, 3.9, 0, 0); s.rotation.z = (k - 1.5) * 0.07; });
      solid(0, 3.9, 0.5); solid(-2, 3.9, 0.5); solid(2, 3.9, 0.5);
    } else if (c.dress === 'ramp') { // a kicker and a grind rail on the channel floor
      const k = new T.Group(), deck = box(2.4, 0.12, 3.2, wood, 0, 0.5, 0); deck.rotation.x = 0.3; k.add(deck); k.add(box(2.4, 0.95, 0.12, wood, 0, 0.48, -1.5));
      put(k, -6, 5, Math.PI / 2); solid(-6, 5, 1.7);
      const r = new T.Group(); r.add(box(0.1, 0.1, 5, metal, 0, 0.55, 0)); for (const z of [-2, 2]) r.add(box(0.08, 0.55, 0.08, metal, 0, 0.27, z));
      put(r, -5, -5, Math.PI / 2); const [ax, az] = at(-7.5, -5), [bx, bz] = at(-2.5, -5); col.seg(ax, az, bx, bz, 0.12);
      for (const [u, v] of [[3, 6], [4.5, 6.5], [3.6, -6]]) { const cn = new T.Mesh(A.tint(new T.ConeGeometry(0.22, 0.6, 6), '#ff7a1a'), tint); cn.position.y = 0.3; const g = new T.Group(); g.add(cn); put(g, u, v); }
    } else if (c.dress === 'party') { // the yard party: a white tent, balloons, a table with the cake
      const t = new T.Group(), P = 2.7;
      for (const [x, z] of [[-P, -P], [P, -P], [-P, P], [P, P]]) t.add(box(0.1, 2.6, 0.1, white, x, 1.3, z));
      t.add(box(5.8, 0.12, 5.8, white, 0, 2.66, 0));
      const peak = new T.Mesh(new T.ConeGeometry(4.1, 1.2, 4).rotateY(Math.PI / 4), white); peak.position.y = 3.3; t.add(peak);
      for (const [w, d, x, z] of [[5.8, 0.04, 0, P + 0.05], [5.8, 0.04, 0, -P - 0.05], [0.04, 5.8, P + 0.05, 0], [0.04, 5.8, -P - 0.05, 0]]) t.add(box(w, 0.36, d, null, x, 2.44, z, '#ff9ad5'));
      const s = sign('MIS XV AÑOS', 3.2, 0.5, '#ff9ad5', '#ffffff'); s.position.set(0, 3.0, P + 0.12); t.add(s);
      t.add(box(2.4, 0.74, 0.9, null, 0, 0.37, -0.6, '#ffd2e6'));
      for (const [r, y] of [[0.36, 0.86], [0.27, 1.1], [0.18, 1.32]]) { const k = new T.Mesh(new T.CylinderGeometry(r, r, 0.24, 10), white); k.position.set(0, y, -0.6); t.add(k); }
      const BC = ['#ff5a9a', '#ffffff', '#f2c440', '#c89af0', '#ff9ad5'];
      for (const sx of [-1, 1]) for (let k = 0; k < 6; k++) { const b = new T.Mesh(A.tint(new T.IcosahedronGeometry(0.27, 0), BC[k % BC.length]), tint); b.position.set(sx * P + Math.cos(k * 2.1) * 0.3, 2.3 + (k % 3) * 0.32, P + Math.sin(k * 2.1) * 0.3); t.add(b); }
      put(t, 0, 6.6); solid(0, 6.6, 3.4);
    } else if (c.dress === 'tacos') { // a taco stand with a striped awning
      const t = new T.Group(); t.add(box(2.6, 1.05, 1.0, white, 0, 0.53, 0)); t.add(box(2.62, 0.3, 1.02, null, 0, 0.85, 0, '#1a8a3a'));
      ['#1a8a3a', '#f4f0ea', '#e8322a'].forEach((cc, k) => { const a = box(0.95, 0.06, 1.7, null, -0.95 + k * 0.95, 2.35, 0.3, cc); a.rotation.x = 0.18; t.add(a); });
      for (const x of [-1.25, 1.25]) for (const z of [-0.45, 1.05]) t.add(box(0.06, 2.3, 0.06, metal, x, 1.15, z));
      const s = sign('TACOS', 2.4, 0.6, '#e8322a', '#ffd23a'); s.position.set(0, 2.85, -0.4); t.add(s);
      for (const x of [-0.9, 0.9]) t.add(box(0.36, 0.62, 0.36, null, x, 0.31, 1.3, '#e8322a'));
      put(t, 0, 4.9); solid(0, 4.9, 1.6);
      for (const u of [-4.6, 4.6]) { // a couple of tables under umbrellas: a little taquería patio
        const p = new T.Group(); p.add(box(0.9, 0.05, 0.9, white, 0, 0.74, 0)); p.add(box(0.08, 0.74, 0.08, metal, 0, 0.37, 0)); p.add(box(0.05, 1.5, 0.05, metal, 0, 1.5, 0));
        const um = new T.Mesh(A.tint(new T.ConeGeometry(1.2, 0.45, 8), u < 0 ? '#e8322a' : '#1a8a3a'), tint); um.position.y = 2.3; p.add(um);
        for (const [x, z] of [[-0.75, 0], [0.75, 0]]) p.add(box(0.34, 0.45, 0.34, null, x, 0.22, z, '#ffd23a'));
        put(p, u, 5.6); solid(u, 5.6, 0.7);
      }
    } else if (c.dress === 'kiosco') { // the Centro's plaza: a white kiosco with a red roof, benches and palms
      const t = new T.Group(), stone = cm('d2stone', { color: 0xd8ccb4 }), roof = cm('d2roof', { color: 0xb8402a });
      const base = new T.Mesh(new T.CylinderGeometry(4.6, 4.9, 0.6, 8), stone); base.position.y = 0.3; t.add(base);
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + Math.PI / 8; t.add(box(0.22, 3.2, 0.22, white, Math.cos(a) * 4.1, 2.2, Math.sin(a) * 4.1)); }
      const ring = new T.Mesh(new T.CylinderGeometry(4.45, 4.45, 0.35, 8, 1, true), cm('d2white2', { color: 0xf2f0ea, side: T.DoubleSide })); ring.position.y = 3.7; t.add(ring);
      const rf = new T.Mesh(new T.ConeGeometry(5.4, 2.4, 8), roof); rf.position.y = 5.05; t.add(rf);
      const fin = new T.Mesh(new T.SphereGeometry(0.35, 8, 6), cm('sm_gold', { color: 0xf2c440, emap: A.TX.gloss, emBoost: 0.5, spec: 0.9 })); fin.position.y = 6.4; t.add(fin);
      put(t, 0, 10.5); solid(0, 10.5, 4.9);
      for (const u of [-7.5, 7.5]) { const b = new T.Group(); b.add(box(2.6, 0.08, 0.5, wood, 0, 0.46, 0)); b.add(box(2.6, 0.45, 0.06, wood, 0, 0.82, -0.24)); put(b, u, 6, 0); solid(u, 6, 0.6);
        const [px, pz] = at(u, 13), pl = A.palm(e, 10 + rnd() * 4, (rnd() * 1e5) | 0); pl.position.set(px, heightAt(px, pz), pz); chunk(px, pz).g.add(pl); col.circle(px, pz, 0.35); }
    } else if (c.dress === 'cars') { // the club's lowriders on the curb behind them, and their plaque
      car(-3.4, 6.6, CANDY2[(c.x | 0) % 3 === 0 ? 0 : 2], 1); car(3.4, 6.6, CANDY2[(c.z | 0) % 2 ? 7 : 1], 0);
      put(banner('LOS BAJITOS C.C.', 6, 1.0, 2.4, '#18161c', '#ff4f6a'), 0, 10.4); solid(-3.1, 10.4, 0.2); solid(3.1, 10.4, 0.2);
    } else if (c.dress === 'show') { // the car-show lot behind them: rows of lowriders on display (Los Bajitos' show)
      const y0 = heightAt(LOT.x, LOT.z) + 0.06;
      for (let row = 0; row < 3; row++) for (let k = 0; k < 7; k++) {
        const x = LOT.x - 48 + k * 16 + (row % 2) * 6, z = LOT.z - LOT.d / 2 + 22 + row * 24; if (Math.abs(x - LOT.x) < 6 && row === 0) continue; // (the aisle in from the gate)
        const o = lowrider(CANDY2[(row * 7 + k) % CANDY2.length], (row + k) % 3 === 0 ? 1 : (row + k) % 5 === 0 ? 2 : 0); o.position.set(x, y0, z); o.rotation.y = 0; chunk(x, z).g.add(o);
        for (const dz of [-1.7, 0, 1.7]) col.circle(x, z + dz, 1.1);
      }
    } else if (c.dress === 'gold') { // the lookout: a gold lowrider showing off on three wheels, the club's banner
      car(3.6, 5.3, 0xf2c440, 1);
      put(banner('CLUB LLANTA DE ORO', 5.6, 0.9, 2.4, '#18161c', '#f2c440'), -3.6, 5.6); solid(-6.5, 5.6, 0.3); solid(-0.7, 5.6, 0.3);
    } else if (c.dress === 'judges') { // La Gran Exhibición: an arch over the road into the summit, a red carpet to the judges
      const r = roads.find((q) => q.name === 'Camino del Cerro'), p = roadPoint(r, r.len - 9), L = Math.hypot(p.tx, p.tz), tx = p.tx / L, tz = p.tz / L, w = r.half + 1.6;
      const arch = new T.Group(), y = heightAt(p.x, p.z), sg = sign('LA GRAN EXHIBICIÓN', w * 2, 2.1, '#18161c', '#f2c440', 320);
      sg.position.set(0, 6.6, 0); sg.rotation.y = Math.PI; arch.add(sg); // (readable driving up) arch.add(box(w * 2 + 0.6, 0.4, 0.4, white, 0, 7.85, 0));
      for (const sx of [-1, 1]) { arch.add(box(0.6, 8, 0.6, white, sx * w, 4, 0)); col.circle(p.x - tz * w * sx, p.z + tx * w * sx, 0.45); }
      const BC = ['#ff4fa3', '#ffd84a', '#3ac8c0', '#7ad070', '#ff8a2a'];
      for (let k = 0; k < 9; k++) { const b = new T.Mesh(A.tint(new T.IcosahedronGeometry(0.22, 0), BC[k % BC.length]), tint); b.position.set(-w + (k + 0.5) * (2 * w / 9), 5.4 - Math.sin(((k + 0.5) / 9) * Math.PI) * 0.5, 0.25); arch.add(b); }
      arch.position.set(p.x, y, p.z); arch.rotation.y = Math.atan2(tx, tz); chunk(p.x, p.z).g.add(arch);
      const a = summitEntry(), yS = heightAt(SUMMIT.x, SUMMIT.z), r0 = SUMMIT.island + 0.6, r1 = SUMMIT.r - 1.5;
      const carpet = new T.Mesh(new T.PlaneGeometry(4.2, r1 - r0).rotateX(-Math.PI / 2), cm('d2carpet', { color: 0xb81830, po: 5 }));
      carpet.position.set(SUMMIT.x + Math.cos(a) * (r0 + r1) / 2, yS + 0.13, SUMMIT.z + Math.sin(a) * (r0 + r1) / 2); carpet.rotation.y = Math.atan2(Math.cos(a), Math.sin(a)); chunk(SUMMIT.x, SUMMIT.z).g.add(carpet);
      for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) { // brass posts along the carpet
        const rr = r0 + 2 + k * ((r1 - r0 - 4) / 3), nx = -Math.sin(a), nz = Math.cos(a), x = SUMMIT.x + Math.cos(a) * rr + nx * 2.6 * sx, z = SUMMIT.z + Math.sin(a) * rr + nz * 2.6 * sx;
        const g = new T.Group(); g.add(box(0.12, 0.9, 0.12, null, 0, 0.45, 0, '#f2c440')); g.position.set(x, yS + 0.1, z); chunk(x, z).g.add(g);
      }
    }
  }
}
