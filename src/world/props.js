/* props.js — the stuff that gives the city personality: Barrio Color houses, blade signs, rooftop billboards,
   jacarandá trees, traffic lights, parked cars, choripán stands (with smoke), string lights, searchlights, neon flicker. */
import * as THREE from 'three';
import { PS1 } from '../engine/ps1.js';
import { ASSETS } from '../engine/assets.js';
import { heightAt, roadPoint, roadAt } from './terrain.js';

const T = THREE;
const BLADES = [['CAMBIO', '#2de2e6'], ['HOTEL', '#ff4fa3'], ['PIZZA', '#ffb347'], ['CINE', '#b8ff5a'], ['BAR', '#ff4fa3'], ['MODAS', '#b070ff'], ['CAFÉ', '#ffb347'], ['TANGO', '#2de2e6']];
const ADS = [
  ['FERNET BRONCA', 'con coca, obvio', '#123a2a', '#f2e6b8', '#ffd23a'],
  ['CUMBIA FM 97.3', 'la que suena en tu auto', '#c2186b', '#ffffff', '#ffe066'],
  ['GOMERÍA GOLAZO', '24 hs · llantas · bajos', '#f2c12e', '#141018', '#141018'],
  ['SUBWOOFERS 2x1', 'en Car Audio de la Fuente', '#0b6b7a', '#ffffff', '#2de2e6'],
  ['CHORI DON BASS', 'el choripán más grave', '#e8662c', '#fff4e0', '#2a0c08'],
  ['MATE YA', 'con palo y sin culpa', '#2e8a5a', '#f6ffe8', '#ffd23a'],
  ['LOTERÍA DEL BAJO', 'hoy sí, mañana también', '#5a1a8a', '#ffffff', '#ff9ad5'],
  ['TALLER EL WOOFER', 'te bajamos el auto 5 cm', '#b8202c', '#ffffff', '#ffd23a'],
];
const LA_BOCA = ['#e8452c', '#f2c12e', '#2e86de', '#27ae60', '#e84393', '#00cec9', '#fd9644', '#a55eea', '#f6f1e7'];

export function lightState(t) {
  const c = ((t % 24) + 24) % 24;
  return { ns: c < 9 ? 'g' : c < 11 ? 'y' : 'r', ew: c >= 12 && c < 21 ? 'g' : c >= 21 && c < 23 ? 'y' : 'r' };
}

export function makeProps(ctx) {
  const { e, A, col, chunk } = ctx, TX = A.TX, cm = (k, o) => A.cm(e, k, o), rnd = A.rng(777);
  const flickers = [], smokeEmit = [], bulbs = [], bulbCols = [], wires = [], beams = [];
  const tlMats = {};
  for (const ax of ['ns', 'ew']) for (const [c, hex] of [['r', 0xff2030], ['y', 0xffb020], ['g', 0x30ff7a]]) tlMats[ax + c] = PS1.mat(e, { color: hex, lit: false, boost: 2.2 });

  /* ---------- textures ---------- */
  const bladeTex = BLADES.map(([text, color]) => PS1.tex(A.cv(64, 256, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, 64, 256);
    g.font = '36px "Russo One", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const step = 232 / text.length;
    [...text].forEach((ch, i) => {
      const y = 12 + step * (i + 0.5);
      g.shadowColor = color; g.shadowBlur = 10; g.fillStyle = color; g.fillText(ch, 32, y);
      g.shadowBlur = 0; g.fillStyle = A.shade(color, 0.25); g.fillText(ch, 32, y);
    });
    g.strokeStyle = color; g.lineWidth = 2; g.strokeRect(4, 4, 56, 248);
  }), { clamp: true }));
  const adTex = ADS.map(([big, small, bg, fg, accent]) => PS1.tex(A.cv(256, 96, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, 256, 96);
    g.fillStyle = accent; g.fillRect(0, 0, 256, 6); g.fillRect(0, 90, 256, 6);
    g.textAlign = 'left'; g.textBaseline = 'middle';
    let size = 34; g.font = `${size}px "Russo One", sans-serif`;
    while (g.measureText(big).width > 236 && size > 14) { size -= 2; g.font = `${size}px "Russo One", sans-serif`; }
    g.fillStyle = '#0008'; g.fillText(big, 12, 42); g.fillStyle = fg; g.fillText(big, 10, 40);
    g.font = '15px "Chakra Petch", sans-serif'; g.fillStyle = accent; g.fillText(small, 11, 72);
  }), { clamp: true }));
  const petalTex = PS1.tex(A.cv(64, 64, (g) => {
    for (let i = 0; i < 260; i++) { const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 30; g.fillStyle = A.pick(rnd, ['#b07ae8', '#9a62d8', '#c89af0', '#8050c0']); g.fillRect(32 + Math.cos(a) * r, 32 + Math.sin(a) * r, 1 + (rnd() < 0.3), 1); }
  }), { clamp: true });
  // corrugated metal ("chapa") with windows: one tile = 6 m × 3 m (one floor)
  const chapa = (em) => A.cv(64, 32, (g) => {
    g.fillStyle = em ? '#000' : '#f4f0ea'; g.fillRect(0, 0, 64, 32);
    if (!em) for (let x = 0; x < 64; x += 3) { g.fillStyle = '#c8c2bc'; g.fillRect(x, 0, 1, 32); }
    const lit = rnd() < 0.55, wc = lit ? A.pick(rnd, ['#ffd27a', '#ffb060', '#ff9ad5']) : '#1d1a3a';
    if (!em || lit) { g.fillStyle = em ? wc : '#3a2a30'; g.fillRect(18, 7, 14, 16); if (!em) { g.fillStyle = wc; g.fillRect(19, 8, 12, 14); g.fillStyle = '#3a2a30'; g.fillRect(24, 8, 2, 14); } }
    if (!em) { g.fillStyle = '#3a2a30'; g.fillRect(44, 9, 10, 23); g.fillStyle = '#6a4a3a'; g.fillRect(45, 10, 8, 22); }
  });
  const chapaMats = [0, 1, 2].map(() => { const m = PS1.tex(chapa(false)), em = PS1.tex(chapa(true)); return cm('chapa' + Math.random(), { map: m, emap: em, emBoost: 1.3, vertexColors: true, ry: 2 }); });
  const beamTex = PS1.tex(A.cv(8, 64, (g) => { const gr = g.createLinearGradient(0, 64, 0, 0); gr.addColorStop(0, '#fff'); gr.addColorStop(0.25, '#888'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(0, 0, 8, 64); }), { clamp: true, smooth: true });

  const dark = cm('propDark', { color: 0x221c2a }), metal = cm('propMetal', { color: 0x4a4458, emissive: 0x0a0810 });
  const box = (sx, sy, sz, m, x, y, z, color) => { const geo = new T.BoxGeometry(sx, sy, sz); if (color !== undefined) A.tint(geo, color); const o = new T.Mesh(geo, m); o.position.set(x, y, z); return o; };

  return {
    /* Vertical sign sticking out of a facade. Local frame: facade normal = +Z. */
    blade(parent, x, y, z, rotY, k) {
      const [text, color] = BLADES[k % BLADES.length], g = new T.Group(), H = 6;
      g.add(box(0.35, H, 1.6, dark, 0, 0, 0.95));
      const m = cm('blade' + k, { map: bladeTex[k % BLADES.length], lit: false, additive: true, boost: 2.1 });
      for (const s of [1, -1]) { const p = new T.Mesh(new T.PlaneGeometry(1.45, H - 0.4), m); p.position.set(0.19 * s, 0, 0.95); p.rotation.y = (s * Math.PI) / 2; g.add(p); }
      g.position.set(x, y, z); g.rotation.y = rotY; parent.add(g);
      return new T.Color(color);
    },
    /* Rooftop billboard. Local frame: faces +Z. */
    billboard(parent, x, y, z, rotY, k) {
      const g = new T.Group();
      for (const s of [-1, 1]) g.add(box(0.25, 4, 0.25, metal, s * 4.5, 2, -0.4));
      g.add(box(12.6, 5, 0.3, dark, 0, 5.6, -0.25));
      const face = new T.Mesh(new T.PlaneGeometry(12, 4.5), cm('ad' + k, { map: adTex[k % ADS.length], lit: false, boost: 1.15 }));
      face.position.set(0, 5.6, -0.08); g.add(face);
      g.add(box(12.6, 0.12, 0.6, cm('adLamp', { color: 0xfff0d0, lit: false, boost: 2 }), 0, 8.2, 0.2));
      g.position.set(x, y, z); g.rotation.y = rotY; parent.add(g);
    },
    jacaranda(x, z, s = 1) {
      const y = heightAt(x, z), c = chunk(x, z).g, g = new T.Group();
      const trunk = new T.Mesh(new T.CylinderGeometry(0.16 * s, 0.28 * s, 3.4 * s, 5), cm('trunk', { color: 0x4a3428 })); trunk.position.y = 1.7 * s; g.add(trunk);
      const leaf = cm('jacaranda', { color: 0xffffff, emissive: 0x160828, vertexColors: true });
      for (let k = 0; k < 5; k++) {
        const r = (1.4 + rnd() * 0.9) * s, b = new T.Mesh(A.tint(new T.IcosahedronGeometry(r, 0), A.pick(rnd, ['#9a6ae0', '#8a58d0', '#b07ae8', '#7a4ac0'])), leaf);
        const a = (k / 5) * Math.PI * 2; b.position.set(Math.cos(a) * 1.3 * s * (k ? 1 : 0), (3.6 + rnd() * 1.4) * s, Math.sin(a) * 1.3 * s * (k ? 1 : 0)); b.rotation.set(rnd(), rnd(), rnd()); g.add(b);
      }
      const petals = new T.Mesh(new T.CircleGeometry(3.6 * s, 10).rotateX(-Math.PI / 2), cm('petals', { map: petalTex, alphaTest: 0.5, po: 4 }));
      petals.position.y = 0.04; g.add(petals);
      g.position.set(x, y, z); g.rotation.y = rnd() * 6; c.add(g); col.circle(x, z, 0.3);
    },
    /* Two poles on opposite corners of an intersection; heads face incoming traffic on both axes. */
    trafficLights(x, z, w, wEW = 14) {
      const c = chunk(x, z).g;
      for (const s of [1, -1]) {
        const px = x + s * (w / 2 + 0.9), pz = z - s * (wEW / 2 + 0.9), y = heightAt(px, pz), g = new T.Group();
        g.add(box(0.14, 5.2, 0.14, metal, 0, 2.6, 0));
        // NS head faces along +Z*s (toward traffic approaching from that side); EW head faces +X*s
        for (const [ax, rot] of [['ns', s > 0 ? 0 : Math.PI], ['ew', s > 0 ? Math.PI / 2 : -Math.PI / 2]]) {
          const h = new T.Group(); h.rotation.y = rot; h.position.y = 4.6;
          h.add(box(0.42, 1.25, 0.3, dark, 0, 0, 0.3));
          [['r', 0.38], ['y', 0], ['g', -0.38]].forEach(([cname, dy]) => h.add(box(0.26, 0.26, 0.06, tlMats[ax + cname], 0, dy, 0.47)));
          g.add(h);
        }
        g.position.set(px, y, pz); c.add(g); col.circle(px, pz, 0.2);
      }
    },
    parked(x, z, heading, color) {
      const g = ASSETS.sedan(e, color, { halos: false }), fx = -Math.sin(heading), fz = -Math.cos(heading);
      const pitch = Math.atan((heightAt(x + fx * 1.4, z + fz * 1.4) - heightAt(x - fx * 1.4, z - fz * 1.4)) / 2.8);
      g.position.set(x, heightAt(x, z), z); g.rotation.set(pitch, heading, 0, 'YXZ'); chunk(x, z).g.add(g);
      const along = Math.abs(Math.sin(heading)) > 0.5; // facing E/W
      if (along) col.box(x - 2.35, z - 0.95, x + 2.35, z + 0.95); else col.box(x - 0.95, z - 2.35, x + 0.95, z + 2.35);
    },
    /* Choripán cart: striped awning, glowing grill, a little neon, and smoke. Faces +Z locally. */
    choripan(x, z, rotY) {
      const y = heightAt(x, z), g = new T.Group();
      g.add(box(2.2, 1.0, 1.1, cm('cart', { color: 0xd8d0c8 }), 0, 0.75, 0));
      g.add(box(2.0, 0.08, 0.9, cm('grill', { color: 0xff6a20, lit: false, boost: 2.2 }), 0, 1.3, 0));
      for (let k = 0; k < 5; k++) g.add(box(0.46, 0.06, 1.6, cm('plainTint', { vertexColors: true }), -0.92 + k * 0.46, 2.5, 0.2, k % 2 ? 0xf6f1e7 : 0xe8452c));
      for (const s of [-1, 1]) g.add(box(0.06, 1.3, 0.06, metal, s * 1.05, 1.85, 0.9));
      const sign = A.neonSign(e, 'Choripán', '#ffb347', 2.6); sign.position.set(0, 2.85, 0.95); g.add(sign);
      for (const [dx, dz] of [[-2, 1.6], [2.1, 1.4], [0.4, 2.4]]) { const st = box(0.36, 0.6, 0.36, cm('stool', { color: 0xc8242c }), dx, 0.3, dz); g.add(st); }
      g.position.set(x, y, z); g.rotation.y = rotY; chunk(x, z).g.add(g);
      col.box(x - 1.3, z - 1.3, x + 1.3, z + 1.3);
      e.pool.push({ pos: new T.Vector3(x, y + 2, z), color: new T.Color(0xff8a3a), range: 9, intensity: 1.0 });
      smokeEmit.push({ x, y: y + 1.4, z });
    },
    /* Zigzag party lights over a street segment. ax: 'x' (street runs along X at z=c) or 'z'. */
    stringLights(ax, c, a0, a1, half = 11.5) {
      const cols = ['#ff4fa3', '#ffd23a', '#2de2e6', '#9bff6a', '#ff8a3a', '#b070ff'].map((h) => new T.Color(h));
      let side = 1;
      for (let a = a0; a < a1 - 9; a += 9) {
        const P = (aa, s) => (ax === 'x' ? [aa, c + s * half] : [c + s * half, aa]);
        const [x0, z0] = P(a, side), [x1, z1] = P(a + 9, -side), y0 = heightAt(x0, z0) + 7.2, y1 = heightAt(x1, z1) + 7.2;
        let prev = null;
        for (let k = 0; k <= 12; k++) {
          const t = k / 12, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, y = y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * 1.3;
          if (prev) wires.push(...prev, x, y, z);
          prev = [x, y, z];
          if (k % 2 === 1) { bulbs.push(x, y - 0.15, z); const cc = cols[(((k + Math.floor(a)) % cols.length) + cols.length) % cols.length]; bulbCols.push(cc.r, cc.g, cc.b); }
        }
        side = -side;
      }
    },
    // party lights zigzagging over a stretch of any street
    stringLightsRoad(r, s0, s1, half) {
      const cols = ['#ff4fa3', '#ffd23a', '#2de2e6', '#9bff6a', '#ff8a3a', '#b070ff'].map((h) => new T.Color(h));
      let side = 1;
      const pole = (x, z) => { const y = heightAt(x, z), m = box(0.12, 7.2, 0.12, metal, x, y + 3.6, z); chunk(x, z).g.add(m); col.circle(x, z, 0.15); };
      for (let a = s0; a < s1 - 8; a += 8) {
        const p = roadPoint(r, a), q = roadPoint(r, a + 8);
        const x0 = p.x - p.tz * half * side, z0 = p.z + p.tx * half * side, x1 = q.x + q.tz * half * side, z1 = q.z - q.tx * half * side;
        side = -side;
        if (roadAt(x0, z0).edge < 1.2 || roadAt(x1, z1).edge < 1.2) continue; // never plant a pole on asphalt: skip spans over cross streets
        pole(x0, z0); pole(x1, z1); // every anchor stands on a pole
        const y0 = heightAt(x0, z0) + 6.8, y1 = heightAt(x1, z1) + 6.8; let prev = null;
        for (let k = 0; k <= 12; k++) {
          const t = k / 12, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, y = y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * 1.2;
          if (prev) wires.push(...prev, x, y, z); prev = [x, y, z];
          if (k % 2 === 1) { bulbs.push(x, y - 0.15, z); const cc = cols[(k + Math.floor(a / 8)) % cols.length]; bulbCols.push(cc.r, cc.g, cc.b); }
        }
      }
    },
    searchlight(scene, x, y, z, color, phase) {
      const g = new T.Group(); g.position.set(x, y, z);
      const geo = new T.CylinderGeometry(7, 0.45, 240, 14, 1, true); geo.translate(0, 120, 0);
      const cone = new T.Mesh(geo, PS1.mat(e, { map: beamTex, color, lit: false, additive: true, boost: 0.55, side: T.DoubleSide, fog: 0.25 }));
      cone.frustumCulled = false; g.add(cone);
      g.add(box(1.4, 0.8, 1.4, dark, 0, 0.4, 0));
      const lens = A.halo(color, 5, 1); lens.position.y = 1.2; g.add(lens);
      scene.add(g); beams.push({ g, phase });
    },
    // Barrio Color: a narrow "conventillo" house, one bright color per floor, balconies, a water tank on top.
    conventillo(fp) {
      const w = fp.x1 - fp.x0, d = fp.z1 - fp.z0, cx = (fp.x0 + fp.x1) / 2, cz = (fp.z0 + fp.z1) / 2;
      const front = { N: [cx, fp.z0, 0, -1, Math.PI], S: [cx, fp.z1, 0, 1, 0], W: [fp.x0, cz, -1, 0, -Math.PI / 2], E: [fp.x1, cz, 1, 0, Math.PI / 2] }[fp.face];
      const yF = heightAt(front[0], front[1]);
      const lo = Math.min(yF, ...[[fp.x0, fp.z0], [fp.x1, fp.z0], [fp.x0, fp.z1], [fp.x1, fp.z1]].map(([a, b]) => heightAt(a, b))) - 0.4;
      const floors = 2 + (rnd() < 0.45 ? 1 : 0), g = new T.Group(), roof = cm('roof', { color: 0x2a2236 }), mat = A.pick(rnd, chapaMats);
      for (let f = 0; f < floors; f++) {
        const y0 = f === 0 ? lo - yF : f * 3.1, hh = f === 0 ? 3.1 - (lo - yF) : 3.1;
        const geo = A.tint(A.boxGeo(w, hh, d, 6), A.pick(rnd, LA_BOCA));
        const b = new T.Mesh(geo, [mat, mat, roof, roof, mat, mat]); b.position.set(cx, y0, cz); g.add(b);
        if (f > 0) { // balcony with a rail in a contrasting color
          const [fx, fz, nx, nz] = front, bl = (nx ? d : w) * 0.6, bc = A.pick(rnd, LA_BOCA);
          const slab = box(nx ? 1.1 : bl, 0.15, nx ? bl : 1.1, cm('plainTint', { vertexColors: true }), fx + nx * 0.55, f * 3.1, fz + nz * 0.55, bc);
          const rail = box(nx ? 0.06 : bl, 0.9, nx ? bl : 0.06, cm('plainTint', { vertexColors: true }), fx + nx * 1.08, f * 3.1 + 0.5, fz + nz * 1.08, 0x1a1418);
          g.add(slab, rail);
        }
      }
      if (rnd() < 0.5) { const tank = new T.Mesh(new T.CylinderGeometry(0.7, 0.7, 1.3, 8), cm('tank', { color: 0x8a8898 })); tank.position.set(cx + (rnd() - 0.5) * w * 0.4, floors * 3.1 + 0.65, cz + (rnd() - 0.5) * d * 0.4); g.add(tank); }
      g.position.y = yF; chunk(cx, cz).g.add(g); col.box(fp.x0, fp.z0, fp.x1, fp.z1);
    },
    chapaMats, lightState,
    flicker(mesh) { if (mesh.userData.ownMaterial) mesh.material = mesh.userData.ownMaterial(); flickers.push({ m: mesh.material, base: mesh.material.uniforms.uBoost.value, t: rnd() * 6 }); },

    // add the batched point clouds; returns the per-frame updater
    finish(scene) {
      if (bulbs.length) {
        const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(bulbs, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(bulbCols, 3));
        scene.add(new T.Points(geo, new T.PointsMaterial({ map: TX.halo, size: 0.9, vertexColors: true, blending: T.AdditiveBlending, transparent: true, depthWrite: false })));
        const wg = new T.BufferGeometry(); wg.setAttribute('position', new T.Float32BufferAttribute(wires, 3));
        scene.add(new T.LineSegments(wg, new T.LineBasicMaterial({ color: 0x140c18 })));
      }
      const NS = 36, smoke = new Float32Array(smokeEmit.length * NS * 3), sc = new Float32Array(smokeEmit.length * NS * 3);
      const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(smoke, 3)); sg.setAttribute('color', new T.BufferAttribute(sc, 3));
      const sp = new T.Points(sg, new T.PointsMaterial({ map: TX.halo, size: 1.6, vertexColors: true, blending: T.AdditiveBlending, transparent: true, depthWrite: false }));
      sp.frustumCulled = false; scene.add(sp);
      return (t, dt) => {
        // traffic lights: 24 s cycle, north-south first
        const { ns, ew } = lightState(t);
        for (const ax of ['ns', 'ew']) for (const cn of ['r', 'y', 'g']) tlMats[ax + cn].uniforms.uBoost.value = (ax === 'ns' ? ns : ew) === cn ? 2.2 : 0.12;
        for (const f of flickers) {
          f.t -= dt; if (f.t < 0) f.t = Math.random() < 0.15 ? 0.05 + Math.random() * 0.08 : 2 + Math.random() * 6;
          f.m.uniforms.uBoost.value = f.t < 0.14 && Math.random() < 0.6 ? f.base * 0.1 : f.base;
        }
        for (const b of beams) b.g.rotation.set(0.38 + Math.sin(t * 0.31 + b.phase) * 0.22, t * 0.35 + b.phase * 2, 0, 'YXZ');
        smokeEmit.forEach((s, j) => {
          for (let i = 0; i < NS; i++) {
            const k = (j * NS + i) * 3, ph = (t * 0.35 + i / NS) % 1, drift = Math.sin(i * 12.9 + t * 0.5) * 0.6;
            smoke[k] = s.x + drift * ph * 2 + Math.sin(i * 3.1) * 0.3; smoke[k + 1] = s.y + ph * 4.2; smoke[k + 2] = s.z + ph * 1.2 + Math.cos(i * 7.3) * 0.3;
            const a = (1 - ph) * 0.22; sc[k] = a * 1.2; sc[k + 1] = a * 0.9; sc[k + 2] = a;
          }
        });
        sg.attributes.position.needsUpdate = true; sg.attributes.color.needsUpdate = true;
      };
    },
  };
}
