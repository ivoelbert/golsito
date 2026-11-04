/* assets.js — tiny procedural textures + low-poly model builders.
   buildAssets() runs after the web fonts (used on signs and plates) have loaded. */
import * as THREE from 'three';
import { PS1 } from './ps1.js';

export const ASSETS = {};
export function buildAssets() {
  const T = THREE, P = PS1;

  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const pick = (r, a) => a[Math.floor(r() * a.length)];
  const shade = (css, l) => { const c = new T.Color(css); c.offsetHSL(0, 0, l); return '#' + c.getHexString(); };
  function cv(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c; }
  function speckle(g, w, h, r, cols, amount) {
    for (let i = 0; i < w * h * amount; i++) { g.fillStyle = pick(r, cols); g.fillRect((r() * w) | 0, (r() * h) | 0, 1, 1); }
  }

  const sheet = []; // textures shown in the moodboard "texture sheet"
  const show = (label, canvas) => { sheet.push({ label, canvas }); return canvas; };

  /* ---------- texture canvases ---------- */
  const C = {};
  C.road = show('Boulevard asphalt · 64×64', cv(64, 64, (g, w, h) => {
    const r = rng(3); g.fillStyle = '#221b2c'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, r, ['#1a1523', '#2b2337', '#2b2337', '#3d3150'], 0.55);
    for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(8,4,18,0.4)'; g.beginPath(); g.ellipse(r() * w, r() * h, 3 + r() * 9, 2 + r() * 4, 0, 0, 7); g.fill(); }
    g.fillStyle = '#d8d2c8'; g.fillRect(2, 0, 1, h); g.fillRect(61, 0, 1, h);
    g.fillRect(16, 0, 1, 30); g.fillRect(47, 0, 1, 30);
    g.fillStyle = '#e6b23a'; g.fillRect(30, 0, 1, h); g.fillRect(33, 0, 1, h);
    g.fillStyle = 'rgba(34,27,44,0.6)'; for (let i = 0; i < 40; i++) g.fillRect((r() * w) | 0, (r() * h) | 0, 1, 1);
  }));
  C.asphalt = cv(64, 64, (g, w, h) => {
    const r = rng(9); g.fillStyle = '#221b2c'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, r, ['#1a1523', '#2b2337', '#3d3150'], 0.5);
    for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(8,4,18,0.4)'; g.beginPath(); g.ellipse(r() * w, r() * h, 4 + r() * 9, 2 + r() * 4, 0, 0, 7); g.fill(); }
  });
  C.sidewalk = show('Sidewalk pavers · 32×32', cv(32, 32, (g, w, h) => {
    const r = rng(5); g.fillStyle = '#7d6c84'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, r, ['#73627a', '#887790', '#6a5a72'], 0.4);
    g.fillStyle = '#4e4258'; g.fillRect(0, 0, w, 1); g.fillRect(0, 16, w, 1); g.fillRect(0, 0, 1, 16); g.fillRect(16, 16, 1, 16);
  }));
  C.sand = cv(64, 64, (g, w, h) => {
    const r = rng(11); g.fillStyle = '#bf9f8a'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, r, ['#b08f7c', '#cfb09a', '#a8877a', '#d8bca4'], 0.6);
  });
  C.water = cv(64, 64, (g, w, h) => {
    const r = rng(2); g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { g.fillStyle = pick(r, ['#ff8a5c', '#ff5fa2', '#b05cff', '#5a3aa0', '#5a3aa0']); g.fillRect((r() * w) | 0, (r() * h) | 0, 2 + ((r() * 6) | 0), 1); }
  });
  C.zebra = cv(64, 16, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h); const r = rng(4);
    for (let x = 2; x < w; x += 8) { g.fillStyle = '#d9d2cc'; g.fillRect(x, 0, 4, h); }
    g.fillStyle = '#000'; for (let i = 0; i < 60; i++) g.fillRect((r() * w) | 0, (r() * h) | 0, 1, 1);
  });

  // Art-deco hotel facade: 4×4 window bays per tile. Returns [colorMap, emissiveMap].
  function facadeCanvases(wall, seed) {
    const r = rng(seed), bays = [];
    for (let i = 0; i < 16; i++) {
      const lit = r() < 0.42;
      bays.push({ lit, col: lit ? pick(r, ['#ffd88a', '#ffc070', '#ffc070', '#ff9ad8', '#9af0ff']) : pick(r, ['#1d1a3a', '#262150', '#1a2440']) });
    }
    const draw = (em) => cv(128, 128, (g) => {
      g.fillStyle = em ? '#000' : wall; g.fillRect(0, 0, 128, 128);
      if (!em) { speckle(g, 128, 128, rng(seed + 1), [shade(wall, -0.04), shade(wall, 0.03)], 0.25); }
      bays.forEach((b, i) => {
        const x = (i % 4) * 32, y = Math.floor(i / 4) * 32;
        if (!em) {
          g.fillStyle = shade(wall, -0.16); g.fillRect(x, y + 27, 32, 3);
          g.fillStyle = shade(wall, 0.06); g.fillRect(x, y + 2, 32, 1);
          g.fillStyle = '#2a2440'; g.fillRect(x + 7, y + 5, 18, 19);
        }
        if (!em || b.lit) {
          g.fillStyle = em ? b.col : b.col; g.fillRect(x + 8, y + 6, 16, 17);
          if (b.lit) { g.fillStyle = 'rgba(0,0,0,0.18)'; for (let k = 0; k < 17; k += 3) g.fillRect(x + 8, y + 6 + k, 16, 1); }
          g.fillStyle = em ? '#000' : '#2a2440'; g.fillRect(x + 15, y + 6, 2, 17);
        }
      });
    });
    return [draw(false), draw(true)];
  }
  const [hotelMapPreview] = facadeCanvases('#f2b8d0', 21);
  show('Deco hotel facade · 128×128', hotelMapPreview);

  function towerCanvases(seed) {
    const r = rng(seed), cells = [];
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const lit = r() < 0.3; cells.push({ x, y, lit, col: pick(r, ['#ffd27a', '#ffd27a', '#9fd8ff', '#ff9ad5']) });
    }
    const draw = (em) => cv(64, 64, (g) => {
      g.fillStyle = em ? '#000' : '#141026'; g.fillRect(0, 0, 64, 64);
      cells.forEach((c) => {
        if (c.lit) { g.fillStyle = c.col; g.fillRect(c.x * 8 + 2, c.y * 8 + 2, 4, 5); }
        else if (!em) { g.fillStyle = '#1e1a3a'; g.fillRect(c.x * 8 + 2, c.y * 8 + 2, 4, 5); }
      });
    });
    return [draw(false), draw(true)];
  }
  const towerC = towerCanvases(7); show('Skyline windows · 64×64', towerC[0]);

  C.store = show('Arcade storefront · 128×64', cv(128, 64, (g) => {
    const r = rng(8); g.fillStyle = '#1a1420'; g.fillRect(0, 0, 128, 64);
    for (let p = 0; p < 3; p++) {
      const x = 4 + p * 41; const gr = g.createLinearGradient(0, 8, 0, 60);
      gr.addColorStop(0, '#ffe8bf'); gr.addColorStop(1, '#e88a5a'); g.fillStyle = gr; g.fillRect(x, 8, 38, 52);
      for (let s = 20; s < 60; s += 11) { g.fillStyle = '#7a3d33'; g.fillRect(x, s, 38, 2);
        for (let k = 0; k < 6; k++) { g.fillStyle = pick(r, ['#ff4f9a', '#3ee0e6', '#ffd23a', '#9b6bff', '#fff']); g.fillRect(x + 2 + k * 6, s - 4, 4, 4); } }
      if (p === 1) { g.fillStyle = '#2a1e28'; g.fillRect(x + 12, 26, 14, 34); g.fillStyle = '#ffd9a0'; g.fillRect(x + 14, 28, 10, 32); }
    }
  }));
  C.stripes = show('Light-stripe wall · 64×64', cv(64, 64, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, 64, 64);
    for (let x = 1; x < 64; x += 8) { const gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, '#f3d9ff'); gr.addColorStop(0.5, '#c79bff'); gr.addColorStop(1, '#ffd0ea'); g.fillStyle = gr; g.fillRect(x, 2, 4, 60); }
  }));
  C.ceiling = cv(64, 64, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, 64, 64); const r = rng(12);
    for (let y = 4; y < 64; y += 8) for (let x = 4; x < 64; x += 8) { g.fillStyle = r() < 0.8 ? '#ffcf8a' : '#fff4dd'; g.fillRect(x, y, 1, 1); }
    for (let i = 0; i < 14; i++) { g.fillStyle = '#ffe9c4'; const x = (r() * 64) | 0, y = (r() * 64) | 0; g.fillRect(x - 1, y, 3, 1); g.fillRect(x, y - 1, 1, 3); }
  });
  C.frond = show('Palm frond (alpha) · 64×32', cv(64, 32, (g) => {
    const r = rng(6); g.clearRect(0, 0, 64, 32); g.lineWidth = 1;
    for (let x = 2; x < 62; x += 2) {
      const len = 13 * Math.sin((x / 64) * Math.PI * 0.95 + 0.15);
      g.strokeStyle = pick(r, ['#2e6b48', '#285e40', '#3b7d52', '#21503a']);
      g.beginPath(); g.moveTo(x, 16); g.lineTo(x + 5, 16 - len); g.stroke();
      g.beginPath(); g.moveTo(x, 16); g.lineTo(x + 5, 16 + len); g.stroke();
    }
    g.fillStyle = '#6b5a3a'; g.fillRect(0, 15, 64, 2);
  }));
  C.bark = cv(16, 32, (g) => {
    const r = rng(13); g.fillStyle = '#6a4c3a'; g.fillRect(0, 0, 16, 32);
    speckle(g, 16, 32, r, ['#5a3e30', '#7a5a44'], 0.4);
    for (let y = 0; y < 32; y += 4) { g.fillStyle = '#3e2a20'; g.fillRect(0, y, 16, 1); }
  });
  C.halo = cv(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, '#fff'); gr.addColorStop(0.15, '#bbb'); gr.addColorStop(0.45, '#333'); gr.addColorStop(1, '#000');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  });
  C.streak = cv(16, 64, (g) => {
    const r = rng(14); const img = g.createImageData(16, 64);
    for (let y = 0; y < 64; y++) {
      const ry = Math.pow(1 - y / 64, 1.6) * (0.55 + 0.45 * r());
      for (let x = 0; x < 16; x++) {
        const dx = (x - 7.5) / 7.5, v = Math.round(255 * ry * Math.exp(-dx * dx * 3));
        const i = (y * 16 + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  });
  C.rim = cv(32, 32, (g) => {
    g.fillStyle = '#121016'; g.fillRect(0, 0, 32, 32);
    g.fillStyle = '#c9c9d6'; g.beginPath(); g.arc(16, 16, 13, 0, 7); g.fill();
    g.fillStyle = '#2a2830';
    for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; g.beginPath(); g.moveTo(16, 16); g.arc(16, 16, 11, a + 0.35, a + 0.95); g.fill(); }
    g.fillStyle = '#e8e8f0'; g.beginPath(); g.arc(16, 16, 3, 0, 7); g.fill();
  });
  C.plate = cv(64, 16, (g) => {
    g.fillStyle = '#f0efe6'; g.fillRect(0, 0, 64, 16); g.fillStyle = '#1d3fa8'; g.fillRect(0, 0, 64, 3);
    g.fillStyle = '#111'; g.font = '11px "Russo One", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SUB 808', 32, 10);
  });
  // Fake gloss: sky-colored band + bright shoulder line, mapped by height on the car body.
  C.gloss = cv(4, 64, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 64);
    gr.addColorStop(0, '#3a2a66'); gr.addColorStop(0.36, '#5a3a8a'); gr.addColorStop(0.4, '#c8f4ff'); gr.addColorStop(0.43, '#ff7ac8');
    gr.addColorStop(0.55, '#3a1a44'); gr.addColorStop(1, '#000');
    g.fillStyle = gr; g.fillRect(0, 0, 4, 64);
  });

  function neonCanvas(text, color, o = {}) {
    const w = o.cw || 256, h = o.ch || 64;
    return cv(w, h, (g) => {
      g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      const fam = o.font || '"Yellowtail", cursive';
      let size = h * (o.scale || 0.7); g.font = `${size}px ${fam}`;
      while (g.measureText(text).width > w * 0.9 && size > 8) { size -= 2; g.font = `${size}px ${fam}`; }
      const y = h / 2 + (o.dy || 0);
      g.shadowColor = color; g.shadowBlur = h * 0.16;
      if (o.fill) { g.fillStyle = color; g.fillText(text, w / 2, y); g.fillText(text, w / 2, y); g.shadowBlur = 0; g.fillStyle = shade(color, 0.22); g.fillText(text, w / 2, y); }
      else {
        g.lineWidth = Math.max(2, size * 0.1); g.strokeStyle = color; g.strokeText(text, w / 2, y); g.strokeText(text, w / 2, y);
        g.shadowBlur = 0; g.lineWidth = Math.max(1, size * 0.04); g.strokeStyle = shade(color, 0.28); g.strokeText(text, w / 2, y);
      }
    });
  }
  function marqueeCanvas(text, color, bulb) {
    return cv(256, 64, (g) => {
      g.fillStyle = '#16091c'; g.fillRect(0, 0, 256, 64);
      g.fillStyle = '#2a1030'; g.fillRect(4, 4, 248, 56);
      for (let x = 4; x < 256; x += 8) { g.fillStyle = (x / 8) % 2 ? bulb : '#fff3d6'; g.fillRect(x, 1, 3, 3); g.fillRect(x, 60, 3, 3); }
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '30px "Russo One", sans-serif';
      g.shadowColor = color; g.shadowBlur = 8; g.fillStyle = color; g.fillText(text, 128, 34);
      g.shadowBlur = 0; g.fillStyle = shade(color, 0.25); g.fillText(text, 128, 34);
    });
  }
  const tcache = new Map();
  // Material cache per scene environment, so merged geometry can share draw calls.
  function cm(e, key, o) { e._mc = e._mc || new Map(); if (!e._mc.has(key)) { const m = P.mat(e, o); m.userData.key = key; e._mc.set(key, m); } return e._mc.get(key); }
  // Paint a geometry with a flat vertex color, so differently colored props can share one material (and one draw call).
  const _c = new T.Color();
  function tint(geo, color) { _c.set(color); const n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = _c.r; a[i * 3 + 1] = _c.g; a[i * 3 + 2] = _c.b; } geo.setAttribute('color', new T.BufferAttribute(a, 3)); return geo; }
  const wallMat = (e, seed) => { const [m, em] = TX.facade('#ffffff', seed); return cm(e, 'wallTint' + seed, { map: m, emap: em, emBoost: 1.25, vertexColors: true }); };
  const plainMat = (e) => cm(e, 'plainTint', { vertexColors: true });
  function T2(key, make, o) { if (!tcache.has(key)) tcache.set(key, P.tex(make(), o)); return tcache.get(key); }

  const TX = {
    road: P.tex(C.road), asphalt: P.tex(C.asphalt), sidewalk: P.tex(C.sidewalk), sand: P.tex(C.sand),
    water: P.tex(C.water), zebra: P.tex(C.zebra), store: P.tex(C.store), stripes: P.tex(C.stripes), ceiling: P.tex(C.ceiling),
    frond: P.tex(C.frond, { clamp: true }), bark: P.tex(C.bark), halo: P.tex(C.halo, { clamp: true, smooth: true }),
    streak: P.tex(C.streak, { clamp: true, smooth: true }), rim: P.tex(C.rim, { clamp: true }), plate: P.tex(C.plate, { clamp: true }),
    gloss: P.tex(C.gloss, { clamp: true, smooth: true }),
    towerMap: P.tex(towerC[0]), towerEm: P.tex(towerC[1]),
    facade: (wall, seed) => { const k = wall + seed; if (!tcache.has(k)) { const [a, b] = facadeCanvases(wall, seed); tcache.set(k, [P.tex(a), P.tex(b)]); } return tcache.get(k); },
    neon: (text, color, o = {}) => T2('n' + text + color + JSON.stringify(o), () => neonCanvas(text, color, o), { clamp: true }),
    marquee: (text, color, bulb) => T2('m' + text + color, () => marqueeCanvas(text, color, bulb), { clamp: true }),
  };

  /* ---------- geometry helpers ---------- */
  // World-space UVs for boxes: one texture tile = `unit` meters, v starts at the box's bottom.
  function boxGeo(sx, sy, sz, unit, seg = 6) {
    const geo = new T.BoxGeometry(sx, sy, sz, Math.ceil(sx / seg), Math.ceil(sy / seg), Math.ceil(sz / seg));
    geo.translate(0, sy / 2, 0);
    const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, x / unit, z / unit);
      else if (Math.abs(n.getX(i)) > 0.5) uv.setXY(i, z / unit, y / unit);
      else uv.setXY(i, x / unit, y / unit);
    }
    return geo;
  }
  function plane(w, l, sw, sl, unitW, unitL) { // flat on the ground, length along Z
    const geo = new T.PlaneGeometry(w, l, sw, sl); geo.rotateX(-Math.PI / 2);
    if (unitW) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / unitW, uv.getY(i) * l / unitL); }
    return geo;
  }
  function halo(color, size, opacity = 1) {
    const s = new T.Sprite(new T.SpriteMaterial({ map: TX.halo, color, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity }));
    s.scale.set(size, size, 1); return s;
  }
  // Wet-road light streak. Lies on the ground and turns to face the camera every frame (see faceStreaks).
  // A wet-road light streak. Just a marker: the city collects them into one batched mesh (engine/streaks.js).
  function streak(e, color, len, width, boost = 1) {
    const g = new T.Group(); g.userData.streak = { color, len, w: width, boost }; return g;
  }
  function faceStreaks(list, cam) { for (const s of list) s.lookAt(cam.position.x, s.position.y, cam.position.z); }

  /* ---------- models ---------- */
  // Cheap tuned 3-door hatch (206-ish proportions: 3.8m long, 2.44m wheelbase). Faces -Z.
  function car(e, o = {}) {
    const root = new T.Group(), body = new T.Group(); root.add(body);
    body.rotation.y = Math.PI / 2; body.position.x = 0;
    const W = 1.62;
    const paint = P.mat(e, { color: o.paint ?? 0x9b7bff, emap: TX.gloss, emBoost: 0.5, ry: 1 / 1.5 });
    const glass = P.mat(e, { color: 0x0b0a18, emap: TX.gloss, emBoost: 0.75, ry: 1 / 1.5 });
    const trim = P.mat(e, { color: 0x15121c });
    const chrome = P.mat(e, { color: 0xd8d8e6, emissive: 0x2a2a34 });
    const tail = P.mat(e, { color: 0xff1f3a, lit: false, boost: 2.2 });
    const head = P.mat(e, { color: 0xfff0cc, lit: false, boost: 1.8 });
    const ext = (pts, depth, m, bev = 0.05) => {
      const shape = new T.Shape(pts.map(([x, y]) => new T.Vector2(x, y)));
      const geo = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 1, curveSegments: 3 });
      geo.translate(-1.92, 0, -depth / 2); const mesh = new T.Mesh(geo, m); body.add(mesh); return mesh;
    };
    const pts = [[0.04, 0.24], [0.0, 0.62], [0.06, 0.96], [2.72, 1.0], [3.55, 0.83], [3.8, 0.66], [3.85, 0.4], [3.76, 0.24]];
    const arch = (cx) => { for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI; pts.push([cx + Math.cos(a) * 0.37, 0.3 + Math.sin(a) * 0.37]); } };
    arch(3.15); arch(0.66);
    ext(pts, W, paint);
    ext([[0.14, 0.96], [0.6, 1.37], [1.98, 1.39], [2.7, 0.99]], W - 0.22, glass, 0.04);
    const box = (sx, sy, sz, x, y, z, m) => { const b = new T.Mesh(new T.BoxGeometry(sx, sy, sz), m); b.position.set(x - 1.92, y, z); body.add(b); return b; };
    box(1.4, 0.06, W - 0.2, 1.28, 1.42, 0, paint);           // roof
    box(0.1, 0.42, W - 0.12, 1.58, 1.16, 0, paint);           // B-pillar
    box(0.3, 0.05, W - 0.1, 0.16, 1.44, 0, trim).rotation.z = -0.12; // roof spoiler
    for (const s of [-1, 1]) {
      box(0.07, 0.3, 0.3, 0.0, 0.8, s * (W / 2 - 0.16), tail);
      box(0.07, 0.13, 0.38, 3.72, 0.74, s * 0.52, head).rotation.y = 0.3 * s;
      box(0.16, 0.1, 0.12, 2.62, 1.03, s * (W / 2 + 0.12), paint); // mirrors
    }
    box(0.06, 0.22, 0.9, 3.84, 0.46, 0, trim);                // grille
    box(0.4, 0.05, W + 0.08, 3.68, 0.2, 0, trim);             // front lip
    box(1.9, 0.1, W + 0.12, 1.9, 0.26, 0, trim);              // side skirts
    box(0.06, 0.04, 0.5, 0.08, 1.33, 0, tail);                // 3rd brake light
    const ex = new T.Mesh(new T.CylinderGeometry(0.075, 0.075, 0.2, 8, 1, true), chrome);
    ex.rotation.z = Math.PI / 2; ex.position.set(-1.98, 0.3, 0.45); body.add(ex);
    const plate = new T.Mesh(new T.PlaneGeometry(0.52, 0.13), P.mat(e, { map: TX.plate, boost: 1.1 }));
    plate.rotation.y = -Math.PI / 2; plate.position.set(-1.97, 0.56, 0); body.add(plate);
    const wheels = [];
    const tire = P.mat(e, { color: 0x16131c }), rimM = P.mat(e, { map: TX.rim, emissive: 0x101014 });
    for (const [x, z] of [[0.66, 1], [0.66, -1], [3.15, 1], [3.15, -1]]) {
      const wg = new T.Group(); wg.position.set(x - 1.92, 0.31, z * (W / 2 - 0.08));
      const t = new T.Mesh(new T.CylinderGeometry(0.31, 0.31, 0.22, 10), tire); t.rotation.x = Math.PI / 2; wg.add(t);
      const rim = new T.Mesh(new T.CircleGeometry(0.25, 10), rimM); rim.position.z = z * 0.115; if (z < 0) rim.rotation.y = Math.PI; wg.add(rim);
      body.add(wg); wheels.push(wg);
    }
    for (const s of [-1, 1]) { const h = halo(0xff2040, 0.9, 0.9); h.position.set(s * (W / 2 - 0.16), 0.8, 1.95); root.add(h); }
    const glowMat = P.mat(e, { map: TX.halo, color: o.glow ?? 0xff3fb4, lit: false, additive: true, boost: 1.5, fog: 1 });
    const glow = new T.Mesh(plane(3.2, 5.6, 1, 1), glowMat); glow.position.y = 0.03; root.add(glow);
    const light = { pos: new T.Vector3(), color: new T.Color(o.glow ?? 0xff3fb4), range: 6, intensity: 1.4 };
    return {
      root, wheels, light, glow,
      setPaint(c) { paint.uniforms.uColor.value.set(c); },
      setGlow(c) { const on = c !== null; glow.visible = on; if (on) { glowMat.uniforms.uColor.value.set(c); light.color.set(c); } light.intensity = on ? 1.4 : 0; },
      spin(dist) { for (const w of wheels) w.rotation.z -= dist / 0.31; },
      sync() { root.updateMatrixWorld(); light.pos.set(0, 0.4, 0).applyMatrix4(root.matrixWorld); },
    };
  }

  function sedan(e, color, o = {}) {
    const g = new T.Group(); const m = cm(e, 'sedan' + color, { color, emap: TX.gloss, emBoost: 0.35, ry: 1 / 1.5 });
    const glass = cm(e, 'sedanGlass', { color: 0x0b0a18, emap: TX.gloss, emBoost: 0.6, ry: 1 / 1.5 });
    const lo = new T.Mesh(new T.BoxGeometry(1.8, 0.62, 4.6), m); lo.position.y = 0.62; g.add(lo);
    const up = new T.Mesh(new T.BoxGeometry(1.6, 0.5, 2.3), glass); up.position.set(0, 1.18, 0.2); g.add(up);
    const roof = new T.Mesh(new T.BoxGeometry(1.62, 0.05, 2.0), m); roof.position.set(0, 1.44, 0.25); g.add(roof);
    const tl = cm(e, 'tl', { color: 0xff1f2a, lit: false, boost: 2 }), hl = cm(e, 'hl', { color: 0xfff2d0, lit: false, boost: 2 });
    for (const s of [-1, 1]) {
      const t = new T.Mesh(new T.BoxGeometry(0.4, 0.14, 0.05), tl); t.position.set(s * 0.6, 0.78, 2.31); g.add(t);
      const h = new T.Mesh(new T.BoxGeometry(0.4, 0.14, 0.05), hl); h.position.set(s * 0.6, 0.72, -2.31); g.add(h);
      if (o.halos !== false) {
        const th = halo(0xff2a30, 1.1, 0.9); th.position.set(s * 0.6, 0.78, 2.4); g.add(th);
        const hh = halo(0xfff0c0, 2.2, 0.9); hh.position.set(s * 0.6, 0.72, -2.45); g.add(hh);
      }
    }
    const tire = cm(e, 'sedanTire', { color: 0x111015 });
    for (const [x, z] of [[-0.85, 1.4], [0.85, 1.4], [-0.85, -1.4], [0.85, -1.4]]) {
      const w = new T.Mesh(new T.CylinderGeometry(0.33, 0.33, 0.2, 8), tire); w.rotation.z = Math.PI / 2; w.position.set(x, 0.33, z); g.add(w);
    }
    if (o.taxi) { const s = new T.Mesh(new T.BoxGeometry(0.7, 0.2, 0.25), cm(e, 'taxiSign', { color: 0xfff3a0, lit: false, boost: 1.5 })); s.position.set(0, 1.56, 0.3); g.add(s); }
    return g;
  }

  function palm(e, h, seed) {
    const r = rng(seed), g = new T.Group();
    const geo = new T.CylinderGeometry(0.13, 0.22, h, 6, 8, true); geo.translate(0, h / 2, 0);
    const lean = 0.04 + r() * 0.06, p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + (lean * y * y) / h); }
    geo.computeVertexNormals();
    g.add(new T.Mesh(geo, cm(e, 'bark', { map: TX.bark, ry: 6 })));
    const fm = cm(e, 'frond', { map: TX.frond, alphaTest: 0.5, side: T.DoubleSide, color: 0xd8ffe0 });
    const crown = new T.Group(); crown.position.set(lean * h, h, 0); g.add(crown);
    const n = 9;
    for (let i = 0; i < n; i++) {
      const fg = new T.PlaneGeometry(3.2, 1.1, 6, 1); fg.rotateX(-Math.PI / 2); fg.translate(1.6, 0, 0);
      const droop = 0.12 + r() * 0.1, fp = fg.attributes.position;
      for (let k = 0; k < fp.count; k++) { const x = fp.getX(k); fp.setY(k, 0.45 * x - droop * x * x); }
      fg.computeVertexNormals();
      const f = new T.Mesh(fg, fm); f.rotation.y = (i / n) * Math.PI * 2 + r() * 0.4; crown.add(f);
    }
    g.rotation.y = r() * Math.PI * 2;
    return g;
  }

  // Sodium street lamp. Arm reaches toward -X (rotate the group to aim it). Returns head position (local).
  function lamp(e, color = 0xffa040) {
    const g = new T.Group(), dark = P.mat(e, { color: 0x2a2630 });
    const pole = new T.Mesh(new T.CylinderGeometry(0.08, 0.13, 7.2, 5), dark); pole.position.y = 3.6; g.add(pole);
    const arm = new T.Mesh(new T.BoxGeometry(2.3, 0.09, 0.09), dark); arm.position.set(-1.1, 7.15, 0); g.add(arm);
    const head = new T.Mesh(new T.BoxGeometry(0.7, 0.14, 0.32), P.mat(e, { color, lit: false, boost: 2.4 })); head.position.set(-2.15, 7.05, 0); g.add(head);
    const h = halo(color, 3.2, 0.95); h.position.set(-2.15, 6.95, 0); g.add(h);
    return { g, head: new T.Vector3(-2.15, 6.9, 0) };
  }

  // Neon signs share atlas pages (64 signs per 1024² page), so they merge into a few draw calls.
  const atlas = { pages: [], cells: new Map() };
  function neonCell(text, color, o) {
    const key = text + '|' + color + '|' + (o.font || '') + (o.fill ? 1 : 0) + (o.scale || '');
    if (atlas.cells.has(key)) return atlas.cells.get(key);
    let page = atlas.pages[atlas.pages.length - 1];
    if (!page || page.n >= 64) { const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024); page = { c, g, n: 0, tex: P.tex(c, { clamp: true }), id: atlas.pages.length }; atlas.pages.push(page); }
    const k = page.n++, col = k % 4, row = Math.floor(k / 4), px = 0.5 / 1024;
    page.g.drawImage(neonCanvas(text, color, { ...o, cw: 256, ch: 64 }), col * 256, row * 64); page.tex.needsUpdate = true;
    const cell = { page, u0: col / 4 + px, u1: (col + 1) / 4 - px, v0: 1 - (row + 1) / 16 + px, v1: 1 - row / 16 - px };
    atlas.cells.set(key, cell); return cell;
  }
  function neonSign(e, text, color, width, o = {}) {
    const boost = o.boost ?? 2.0;
    if (o.cw || o.ch) { // odd sizes keep their own texture
      const ratio = (o.ch || 64) / (o.cw || 256);
      return new T.Mesh(new T.PlaneGeometry(width, width * ratio), P.mat(e, { map: TX.neon(text, color, o), lit: false, additive: true, boost }));
    }
    const cell = neonCell(text, color, o), geo = new T.PlaneGeometry(width, width * 0.25), uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, cell.u0 + uv.getX(i) * (cell.u1 - cell.u0), cell.v0 + uv.getY(i) * (cell.v1 - cell.v0));
    const opts = { map: cell.page.tex, lit: false, additive: true, boost };
    const m = new T.Mesh(geo, cm(e, 'neonAtlas' + cell.page.id + '/' + boost, opts));
    m.userData.ownMaterial = () => P.mat(e, opts); // for signs that need their own (flickering) material
    return m;
  }
  function strip(e, sx, sy, sz, color, boost = 2.4) {
    return new T.Mesh(tint(new T.BoxGeometry(sx, sy, sz), color), cm(e, 'stripTint/' + boost, { lit: false, boost, vertexColors: true }));
  }

  // Art-deco hotel. Front faces -X. o: { w (along Z), d, h, wall, trim, sign, signColor, seed }
  function hotel(e, o) {
    const g = new T.Group(); const [fm, fe] = TX.facade(o.wall, o.seed);
    const roof = cm(e, 'roof', { color: 0x2a2236 });
    const wall = wallMat(e, o.seed);
    const plain = plainMat(e);
    const main = new T.Mesh(tint(boxGeo(o.d, o.h, o.w, 12), o.wall), [wall, wall, roof, roof, wall, wall]); g.add(main);
    const c1 = new T.Mesh(tint(boxGeo(o.d * 0.55, 2.6, o.w * 0.45, 12), o.wall), plain); c1.position.y = o.h; g.add(c1);
    const c2 = new T.Mesh(tint(boxGeo(o.d * 0.3, 2.2, o.w * 0.18, 12), o.wall), plain); c2.position.y = o.h + 2.6; g.add(c2);
    const fx = -o.d / 2 - 0.08;
    // neon trims: roofline, ground-floor band, corner verticals
    const t1 = strip(e, 0.12, 0.14, o.w, o.trim); t1.position.set(fx, o.h - 0.4, 0); g.add(t1);
    const t2 = strip(e, 0.12, 0.12, o.w, o.trim2 || o.trim); t2.position.set(fx, 4.6, 0); g.add(t2);
    for (const s of [-1, 1]) { const v = strip(e, 0.12, o.h - 5, 0.12, o.trim); v.position.set(fx, 4.6 + (o.h - 5) / 2, s * (o.w / 2 - 0.1)); g.add(v); }
    const t3 = strip(e, o.d * 0.55 + 0.1, 0.12, 0.12, o.trim2 || o.trim); t3.position.set(0, o.h + 2.55, -o.w * 0.225); g.add(t3);
    const t4 = t3.clone(); t4.position.z = o.w * 0.225; g.add(t4);
    // entrance: awning + warm lobby glow
    const aw = new T.Mesh(tint(new T.BoxGeometry(2.4, 0.25, o.w * 0.45), o.awning || 0xff5fa2), plainMat(e)); aw.position.set(fx - 1.1, 4.1, 0); g.add(aw);
    const lob = new T.Mesh(new T.PlaneGeometry(o.w * 0.4, 3.2), cm(e, 'lobby', { color: 0xffc98a, lit: false, boost: 1.3 }));
    lob.rotation.y = -Math.PI / 2; lob.position.set(fx - 0.02, 1.7, 0); g.add(lob);
    const sign = neonSign(e, o.sign, o.signColor, Math.min(o.w * 0.75, 16), o.signOpts || {});
    sign.rotation.y = -Math.PI / 2; sign.position.set(fx - 0.15, 6.8, 0); g.add(sign);
    const lights = [
      { pos: new T.Vector3(fx - 3, 5, 0), color: new T.Color(o.signColor), range: 15, intensity: 0.7 },
      { pos: new T.Vector3(fx - 2, 1.5, 0), color: new T.Color(0xffb070), range: 8, intensity: 0.45 },
    ];
    return { g, lights, signColor: o.signColor };
  }

  function tower(e, w, d, h) {
    const g = new T.Group();
    const m = cm(e, 'towerFar', { map: TX.towerMap, emap: TX.towerEm, emBoost: 1.4, fog: 0.6 });
    g.add(new T.Mesh(boxGeo(w, h, d, 10, 40), m));
    return g;
  }

  Object.assign(ASSETS, { cm, tint, wallMat, plainMat, rng, pick, shade, cv, sheet, TX, C, boxGeo, plane, halo, streak, faceStreaks, car, sedan, palm, lamp, neonSign, strip, hotel, tower });
  return ASSETS;
}
