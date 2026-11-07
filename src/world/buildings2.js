/* buildings2.js — Santa Llanta's buildings, placed along the streets by district (daylight palette):
     residential streets: little stucco houses (hip roofs or flat Spanish parapets), driveways, garage doors, fences, a palm or a tree
     Bulevar Bajito:      storefronts with painted signs, awnings, murals on the side walls
     avenues:             two-story apartments with carports and a script name on the front
     the beachfront:      motels with tall pole signs, surf shops, cafés
     Centro:              a few taller blocks with window grids · industrial zone: big warehouses with roll-up doors */
import * as THREE from 'three';
import { roads, nodes, roadPoint, roadAt, heightAt, districtAt } from './terrain.js';
import { riverDist, CHANNEL, LOT, BOUNDS, onPier, SIGN, SUMMIT } from './plan2.js';

const T = THREE;
const PASTEL = ['#f2e2c4', '#f6d2b8', '#e8c8a8', '#d8e8d0', '#f4e8d8', '#e8d0d8', '#cfe2e8', '#f2dca0', '#e0b8a0', '#ffffff', '#d4c4b0', '#bcd8c4'];
const BRIGHT = ['#ffd84a', '#ff8a5a', '#3ac8c0', '#f25a8a', '#7ad070', '#ffffff', '#5aa8f0', '#f2a02a', '#e84a4a', '#b07ae0'];
const ROOFS = ['#b5583a', '#a84a30', '#c2643c', '#6e6a66', '#7a5440', '#8a3a2a'];
const SHOPS = ['TAQUERÍA EL BAJITO', 'LLANTAS Y RINES', 'LAVADO DE AUTOS', 'LICORES', 'BARBERÍA', 'PANADERÍA', 'DONAS', 'AUTO PARTES', 'CARNICERÍA', 'LAVANDERÍA',
  'TATUAJES', 'PALETERÍA', 'MARISCOS', 'TAPICERÍA', 'CROMADOS', 'PINTURA CANDY', 'DISCOS', 'BURRITOS 24H', 'FERRETERÍA', 'MUEBLES', 'ZAPATERÍA', 'JUGOS'];
const COAST = ['SURF SHOP', 'CAFÉ PLAYA', 'TACOS DE PESCADO', 'RENTA DE BICIS', 'HELADOS'];
const APTS = ['Las Brisas', 'El Dorado', 'Casa del Sol', 'Villa Rosa', 'La Paloma', 'Starlite', 'Mar Azul', 'El Capri'];
const MOTELS = ['MOTEL PALMAS', 'MOTEL OLAS', 'SEA BREEZE'];

export function buildBuildings2(ctx, P) {
  const { e, A, col, chunk, bchunk } = ctx, rnd = A.rng(808), pick = (a) => a[Math.floor(rnd() * a.length)];
  const cm = (k, o) => A.cm(e, k, o);
  const cv = A.cv;
  /* ---------- textures ---------- */
  const stuccoTex = ctx.PS1.tex(cv(32, 32, (g) => { g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, 32, 32); for (let i = 0; i < 300; i++) { const v = 210 + ((rnd() * 45) | 0); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect((rnd() * 32) | 0, (rnd() * 32) | 0, 1, 1); } }));
  const gridTex = ctx.PS1.tex(cv(32, 32, (g) => { g.fillStyle = '#e4e4e4'; g.fillRect(0, 0, 32, 32); for (const x of [3, 19]) for (const y of [4, 20]) { g.fillStyle = '#3a5a7a'; g.fillRect(x, y, 10, 9); g.fillStyle = '#7a9ab8'; g.fillRect(x, y, 10, 2); } }));
  const tinMat = cm('b2tin', { map: ctx.PS1.tex(cv(16, 16, (g) => { g.fillStyle = '#c8c8c8'; g.fillRect(0, 0, 16, 16); g.fillStyle = '#9a9a9a'; for (let x = 0; x < 16; x += 4) g.fillRect(x, 0, 1, 16); })), vertexColors: true });
  const wall = cm('b2stucco', { map: stuccoTex, vertexColors: true, rx: 1 / 3, ry: 1 / 3 });
  const grid = cm('b2grid', { map: gridTex, vertexColors: true });
  const flat = cm('b2flat', { vertexColors: true });
  // (no two faces may share a plane: z-fighting. Things stuck on walls also get a polygon offset, po)
  const glass = cm('b2glass', { color: 0x2e4a66, spec: 0.6, po: 1 }), dark = cm('b2dark', { color: 0x2a2420, po: 1 });
  const sign = (text, bg, fg, font = 'bold 26px "Russo One", sans-serif', w = 256, h = 48) => {
    const k = 'b2sign' + text + bg + fg;
    return cm(k, { po: 2, map: ctx.PS1.tex(cv(w, h, (g) => {
      g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
      let fs = parseInt(font.match(/(\d+)px/)[1], 10); while (fs > 10 && (g.measureText(text).width > w - 14)) { fs -= 2; g.font = font.replace(/\d+px/, fs + 'px'); }
      g.fillText(text, w / 2, h / 2 + 1);
    }), { clamp: true }) });
  };
  // murals: bold flat shapes (sunset over waves, palms, a zig-zag band) on side walls
  const MURALS = [0, 1, 2, 3].map((k) => cm('b2mural' + k, { map: ctx.PS1.tex(cv(96, 48, (g) => {
    const r = A.rng(70 + k), P2 = [['#ff6a3a', '#ffcf4a', '#2a9ad0', '#123a6a'], ['#f25a8a', '#ffd84a', '#3ac8a0', '#2a1a4a'], ['#ff8a2a', '#e84a4a', '#5a2a8a', '#ffe0a0'], ['#3ac8c0', '#ffd84a', '#ff4fa3', '#1a2a5a']][k];
    const gr = g.createLinearGradient(0, 0, 0, 48); gr.addColorStop(0, P2[0]); gr.addColorStop(1, P2[1]); g.fillStyle = gr; g.fillRect(0, 0, 96, 48);
    g.fillStyle = P2[1]; g.beginPath(); g.arc(48 + (r() - 0.5) * 40, 30, 12, 0, 7); g.fill();
    g.fillStyle = P2[2]; for (let x = 0; x < 96; x += 12) { g.beginPath(); g.moveTo(x, 48); g.quadraticCurveTo(x + 6, 30 + r() * 6, x + 12, 48); g.fill(); }
    g.fillStyle = P2[3]; g.fillRect(0, 40, 96, 8);
    for (let i = 0; i < 2; i++) { const x = 10 + r() * 76; g.fillRect(x, 14, 2, 26); for (let a = 0; a < 5; a++) { g.beginPath(); g.moveTo(x + 1, 14); g.lineTo(x + 1 + Math.cos(a * 1.3) * 9, 14 + Math.sin(a * 1.3) * 4 - 2); g.lineWidth = 2; g.strokeStyle = P2[3]; g.stroke(); } }
  }), { clamp: true }), po: 2 }));
  const awningTex = (c) => cm('b2awn' + c, { map: ctx.PS1.tex(cv(16, 8, (g) => { for (let x = 0; x < 16; x += 4) { g.fillStyle = x % 8 ? '#ffffff' : c; g.fillRect(x, 0, 4, 8); } })) });
  const fenceMat = cm('b2fence', { map: ctx.PS1.tex(cv(16, 16, (g) => { g.clearRect(0, 0, 16, 16); g.strokeStyle = '#b0b4b8'; for (let i = -16; i < 32; i += 4) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 16, 16); g.stroke(); g.beginPath(); g.moveTo(i + 16, 0); g.lineTo(i, 16); g.stroke(); } })), alphaTest: 0.5, side: T.DoubleSide, rx: 1 / 2, ry: 1 / 2 });

  /* ---------- pieces (local frame: the street is toward +z, the lot's front edge is at z = +d/2) ---------- */
  const box = (w, h, d, m, color, x, y, z) => { const g = new T.BoxGeometry(w, h, d); if (color) A.tint(g, color); const o = new T.Mesh(g, m); o.position.set(x, y, z); return o; };
  const wbox = (w, h, d, m, color, x, y, z, unit = 3) => { const g = A.boxGeo(w, h, d, unit); if (color) A.tint(g, color); const o = new T.Mesh(g, m); o.position.set(x, y - h / 2, z); return o; }; // (boxGeo's base is at 0; y is the center like box())
  const hip = (w, d, rh, color) => { const g = new T.ConeGeometry(Math.SQRT1_2, 1, 4, 1); g.rotateY(Math.PI / 4); g.scale(w, rh, d); A.tint(g, color); return new T.Mesh(g, flat); };
  const plane = (w, h, m) => new T.Mesh(new T.PlaneGeometry(w, h), m);
  const tree = (g, x, z) => {
    if (rnd() < 0.45) { const p = A.palm(e, 7 + rnd() * 5, (rnd() * 1e5) | 0); p.position.set(x, 0, z); g.add(p); return; }
    g.add(box(0.35, 2.4, 0.35, flat, '#5a4030', x, 1.2, z));
    const leaf = cm('b2leaf', { vertexColors: true }), c = pick(['#4a7a34', '#5a8a3a', '#3e6a30', '#6a9a40']);
    for (let k = 0; k < 3; k++) { const b = new T.Mesh(A.tint(new T.IcosahedronGeometry(1.6 + rnd() * 0.8, 0), c), leaf); b.position.set(x + (rnd() - 0.5) * 1.6, 3.4 + rnd() * 1.2, z + (rnd() - 0.5) * 1.6); g.add(b); }
  };

  function house(w, d, front) {
    const g = new T.Group(), h = 3.1 + rnd() * 0.7, c = pick(PASTEL), flatRoof = rnd() < 0.3;
    g.add(wbox(w, h, d, wall, c, 0, h / 2, 0));
    if (flatRoof) {
      g.add(box(w - 0.3, 0.1, d - 0.3, flat, '#8a8478', 0, h + 0.05, 0));                                    // the roof, inside the parapet
      for (const sz of [1, -1]) g.add(box(w + 0.3, 0.7, 0.3, flat, c, 0, h + 0.35, sz * (d / 2 - 0.0)));     // parapet, front + back
      for (const sx of [1, -1]) g.add(box(0.28, 0.66, d - 0.32, flat, c, sx * (w / 2 - 0.0), h + 0.33, 0));  // + sides (a bit thinner and lower: no shared faces)
      for (let x = -w / 2 + 1; x < w / 2 - 0.5; x += 1.2) g.add(box(0.5, 0.25, 0.5, flat, '#b5583a', x, h + 0.66, d / 2 + 0.12));
    }
    else { const rh = 1.6 + rnd() * 0.8, roof = hip(w + 1, d + 1, rh, pick(ROOFS)); roof.position.y = h + rh / 2; g.add(roof); }
    const fz = d / 2 + 0.03, garage = rnd() < 0.75, gx = (rnd() < 0.5 ? -1 : 1) * (w / 2 - 2.1);
    if (garage) { g.add(box(3, 2.3, 0.08, flat, pick(['#f2f0e8', '#e8e0d0', '#d8d0c0']), gx, 1.15, fz)); for (let y = 0.5; y < 2.3; y += 0.5) g.add(box(3, 0.04, 0.1, flat, '#b8b0a0', gx, y, fz + 0.06)); }
    const dx = garage ? -gx * 0.35 : 0; g.add(box(1, 2.1, 0.08, dark, null, dx, 1.05, fz));
    for (const wx of [dx - 2.2, dx + 2.2]) if (Math.abs(wx - (garage ? gx : 99)) > 2.2 && Math.abs(wx) < w / 2 - 0.8) { g.add(box(1.5, 1.2, 0.06, glass, null, wx, 1.6, fz)); g.add(box(1.7, 0.12, 0.1, flat, '#ffffff', wx, 0.95, fz)); }
    // driveway to the street, lawn stuff, a fence
    const yard = front;
    if (garage) { const dw = new T.Mesh(new T.PlaneGeometry(3.2, yard + 3.6).rotateX(-Math.PI / 2), cm('b2drive', { color: 0xc8c2b4, po: 2 })); dw.position.set(gx, 0.05, d / 2 + (yard + 3.6) / 2); g.add(dw); }
    if (rnd() < 0.7) tree(g, (garage ? -gx : (rnd() - 0.5) * w) * 0.8, d / 2 + yard * 0.55);
    if (rnd() < 0.4) { const len = w - (garage ? 3.6 : 0); const fz2 = d / 2 + yard - 0.4, fx = garage ? -Math.sign(gx) * 1.8 : 0;
      if (rnd() < 0.6) { const f = plane(len, 1.2, fenceMat); f.position.set(fx, 0.6, fz2); g.add(f); g.add(box(len, 0.05, 0.05, flat, '#9a9ea2', fx, 1.2, fz2)); }
      else { g.add(box(len, 0.8, 0.25, wall, c, fx, 0.4, fz2)); } }
    return { g, h: h + 2 };
  }
  function shop(w, d, _setback, names = SHOPS) {
    const g = new T.Group(), h = 4.6 + rnd() * 2.6, c = pick(BRIGHT);
    g.add(wbox(w, h, d, wall, pick(PASTEL), 0, h / 2, 0));
    g.add(wbox(w + 0.4, h + 1.4, 0.5, wall, c, 0, (h + 1.4) / 2, d / 2 + 0.15));     // the false front: proud of the body and wider (no shared faces)
    const fz = d / 2 + 0.4;                                                           // its face: everything below sits in front of it
    g.add(box(w - 1.2, 2.4, 0.06, glass, null, 0, 1.4, fz + 0.04));
    g.add(box(1.4, 2.3, 0.08, dark, null, (rnd() - 0.5) * (w - 4), 1.15, fz + 0.09));
    const sg = plane(Math.min(w - 1, 11), 1.6, sign(pick(names), pick(['#ffffff', '#1a1a2a', '#ffe84a', '#e84a4a', '#2a6ad0']), pick(['#e8322a', '#ffffff', '#1a1a2a', '#ffd84a'])));
    sg.position.set(0, h - 0.4, fz + 0.06); g.add(sg);
    if (rnd() < 0.6) { const aw = new T.Mesh(new T.BoxGeometry(w - 0.8, 0.08, 1.6), awningTex(pick(['#e84a4a', '#2a8a5a', '#2a6ad0', '#f2a02a']))); aw.position.set(0, 2.9, fz + 0.86); aw.rotation.x = 0.25; g.add(aw); }
    for (let k = 0; k < 2; k++) if (rnd() < 0.5) g.add(box(1.4, 0.8, 1.2, flat, '#c8c8c0', (rnd() - 0.5) * (w - 3), h + 0.4, (rnd() - 0.5) * (d - 3))); // a/c units
    if (rnd() < 0.35) { const m = plane(d - 1, h - 0.6, pick(MURALS)), s = rnd() < 0.5 ? 1 : -1; m.position.set(s * (w / 2 + 0.06), (h - 0.6) / 2 + 0.3, -0.4); m.rotation.y = s * Math.PI / 2; g.add(m); }
    return { g, h: h + 1.4 };
  }
  function apartments(w, d) {
    const g = new T.Group(), h = 6.6, c = pick(PASTEL), fz = d / 2;
    g.add(wbox(w, h - 3, d, wall, c, 0, 3 + (h - 3) / 2, 0));                          // upstairs over the carports
    for (let x = -w / 2 + 0.3; x <= w / 2 - 0.2; x += (w - 0.6) / 3) g.add(box(0.4, 3, 0.4, flat, c, x, 1.5, fz - 0.4));
    g.add(box(w - 0.4, 3, d - 1.5, dark, null, 0, 1.5, -0.8));
    for (let x = -w / 2 + 2; x < w / 2 - 1; x += 3.2) g.add(box(1.6, 1.0, 0.06, glass, null, x, 5.3, fz + 0.04));
    const nm = plane(5.5, 1.3, sign(pick(APTS), c, pick(['#e8322a', '#2a6ad0', '#1a1a2a', '#e84a8a']), '44px "Yellowtail", cursive'));
    nm.position.set(-w / 4, 3.85, fz + 0.06); g.add(nm);
    return { g, h };
  }
  function tower(w, d) {
    const g = new T.Group(), h = 10 + rnd() * 14, c = pick(['#e8e0d0', '#d8c8b0', '#f2e8d8', '#c8d0d8', '#e0c8b0']);
    g.add(wbox(w, h, d, grid, c, 0, h / 2, 0, 4));
    g.add(box(w + 0.4, 0.6, d + 0.4, flat, c, 0, h + 0.3, 0));
    if (rnd() < 0.5) g.add(wbox(w * 0.6, 3, d * 0.6, grid, c, 0, h + 2.1, 0, 4));
    g.add(box(w - 1, 3, 0.06, glass, null, 0, 1.6, d / 2 + 0.03));
    return { g, h: h + 3 };
  }
  function warehouse(w, d) {
    const g = new T.Group(), h = 7.5 + rnd() * 3.5, c = pick(['#d8d4cc', '#c8c0b0', '#b8c4cc', '#e0d8c8', '#a8b0b8']);
    g.add(wbox(w, h, d, tinMat, c, 0, h / 2, 0, 4));
    for (let x = -w / 2 + 4; x < w / 2 - 3; x += 6) g.add(box(4, 4.2, 0.08, flat, '#e8e8e0', x, 2.1, d / 2 + 0.03));
    if (rnd() < 0.7) { const sg = plane(10, 1.5, sign(pick(['BODEGA', 'HIDRÁULICA INDUSTRIAL', 'TRANSPORTES', 'METALES', 'RECICLADORA', 'PALLETS']), '#ffffff', '#2a3a6a')); sg.position.set(0, h - 1.2, d / 2 + 0.12); g.add(sg); }
    return { g, h };
  }
  function motel(w, d) {
    const g = new T.Group(), h = 6, c = pick(['#f6e8c8', '#e8f0e8', '#f2d8c8']), fz = d / 2;
    g.add(wbox(w, h, d, wall, c, 0, h / 2, 0));
    g.add(box(w, 0.25, 1.6, flat, '#d8d0c0', 0, 3.1, fz + 0.8)); g.add(box(w, 0.9, 0.05, flat, '#ffffff', 0, 3.7, fz + 1.6));
    for (let x = -w / 2 + 1.8; x < w / 2 - 1; x += 3.6) for (const y of [1.05, 4.15]) { g.add(box(0.9, 2.1, 0.06, flat, pick(['#2a8a8a', '#e84a4a', '#2a6ad0']), x, y, fz + 0.03)); g.add(box(1.2, 1, 0.06, glass, null, x + 1.4, y + 0.3, fz + 0.03)); }
    // the tall pole sign
    const px = w / 2 + 2; g.add(box(0.5, 9, 0.5, flat, '#e8e8e0', px, 4.5, fz + 4));
    const sg = plane(6, 2.6, sign(pick(MOTELS), '#e8322a', '#ffffff', 'bold 30px "Russo One", sans-serif', 256, 96)); sg.position.set(px, 9.5, fz + 4.4); g.add(sg);
    const sg2 = sg.clone(); sg2.rotation.y = Math.PI; sg2.position.z = fz + 3.6; g.add(sg2);
    return { g, h };
  }

  /* ---------- placing them ---------- */
  const placed = []; // footprints: { x0, z0, x1, z1 }
  const free = (b) => placed.every((q) => b.x1 < q.x0 - 1 || b.x0 > q.x1 + 1 || b.z1 < q.z0 - 1 || b.z0 > q.z1 + 1);
  const offRoad = (x, z, m) => roadAt(x, z).edge > m;
  const nodeNear = (r, s, pad) => nodes.some((n) => n.members.some((m) => m.r === r && Math.abs(m.s - s) < m.clear + pad));
  const reserved = ctx.reserved || []; // the shops' lots
  const ok = (x, z) => reserved.every(([rx, rz, rr]) => Math.hypot(x - rx, z - rz) > rr) && x > BOUNDS.x0 + 5 && x < BOUNDS.x1 - 5 && z > BOUNDS.z0 + 5 && z < BOUNDS.z1 - 5 && riverDist(x, z) > CHANNEL.floor + CHANNEL.bank + 5 && !onPier(x, z)
    && !(Math.abs(x - LOT.x) < LOT.w / 2 + 8 && Math.abs(z - LOT.z) < LOT.d / 2 + 8) && !(Math.abs(x - SIGN.x) < 95 && Math.abs(z - SIGN.z) < 30) && Math.hypot(x - SUMMIT.x, z - SUMMIT.z) > SUMMIT.r + 40;
  // what goes along a road here: [builder, frontage width, depth, setback] or null
  function kindFor(r, x, z) {
    const d = districtAt(x, z);
    if (d === 'downtown') return [tower, 18 + rnd() * 8, 16 + rnd() * 6, 0.6];
    if (d === 'industrial' || (d === 'oil' && r.kind === 'boulevard')) return d === 'oil' ? null : [warehouse, 28 + rnd() * 20, 22 + rnd() * 12, 5];
    if (r.kind === 'boulevard' && d === 'bulevar') return [shop, 11 + rnd() * 12, 13 + rnd() * 5, 0.4];
    if (r.kind === 'coast') return d === 'costanera' ? (rnd() < 0.35 ? [motel, 26 + rnd() * 10, 11, 4] : [(a, b, c) => shop(a, b, c, COAST), 10 + rnd() * 6, 12, 1.5]) : null;
    if (r.kind === 'avenue4' && (d === 'norte' || d === 'sur' || d === 'costanera' || d === 'bulevar')) return rnd() < 0.55 ? [apartments, 15 + rnd() * 5, 13, 2] : [shop, 11 + rnd() * 8, 13, 1];
    if (r.kind === 'street' && (d === 'norte' || d === 'sur' || d === 'costanera' || d === 'bulevar' || d === 'cerro')) return [house, 9 + rnd() * 3, 10 + rnd() * 2.5, 5 + rnd() * 2];
    if (r.kind === 'hill' && d === 'cerro' && rnd() < 0.25) return [house, 10, 11, 4];
    return null;
  }
  let n = 0;
  for (const r of roads) {
    if (r.kind === 'narrow' || r.kind === 'dirt' || r.kind === 'pier') continue;
    for (const sd of [1, -1]) {
      let s = 8 + rnd() * 4;
      while (s < r.len - 8) {
        const p = roadPoint(r, s), nx = -p.tz * sd, nz = p.tx * sd, k = kindFor(r, p.x + nx * 20, p.z + nz * 20);
        if (!k) { s += 10; continue; }
        const [make, w, d, setback] = k, side = 3.6;
        if (nodeNear(r, s, w / 2 + 2)) { s += 4; continue; }
        const off = r.half + side + setback + d / 2, cx = p.x + nx * off, cz = p.z + nz * off;
        const ax = p.tx, az = p.tz; // along the road
        const corners = [[1, 1], [1, -1], [-1, 1], [-1, -1], [0, 1], [0, -1], [1, 0], [-1, 0]].map(([u, v]) => [cx + ax * u * w / 2 + nx * v * d / 2, cz + az * u * w / 2 + nz * v * d / 2]);
        const xs = corners.map((c) => c[0]), zs = corners.map((c) => c[1]), fp = { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
        const hs = corners.map(([x, z]) => heightAt(x, z)), base = Math.min(...hs);
        if (!corners.every(([x, z]) => offRoad(x, z, 1.2) && ok(x, z)) || !free(fp) || Math.max(...hs) - base > 2.6) { s += 5; continue; }
        const { g, h } = make(w, d, setback);
        g.position.set(cx, base - 0.15, cz); g.rotation.y = Math.atan2(-nx, -nz); // its +z faces the street
        bchunk(cx, cz).g.add(g); placed.push(fp); n++;
        if (Math.abs(ax) > 0.97 || Math.abs(az) > 0.97) col.box(fp.x0 + 0.2, fp.z0 + 0.2, fp.x1 - 0.2, fp.z1 - 0.2); else col.circle(cx, cz, Math.min(w, d) / 2);
        void h;
        s += w + 1.2 + rnd() * (make === house ? 3 : 2);
      }
    }
  }
  return { count: n };
}
