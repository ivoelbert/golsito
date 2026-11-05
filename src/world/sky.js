/* sky.js — dusk sky dome, sun, clouds, stars, far skyline and the sea. Everything rides along with the camera. */
import * as THREE from 'three';
import { PS1 } from '../engine/ps1.js';
import { ASSETS } from '../engine/assets.js';
import { mergeStatic } from '../engine/merge.js';

const T = THREE;

export function skyDome(e, stops, radius) {
  const geo = new T.SphereGeometry(radius, 24, 18), p = geo.attributes.position, cols = [];
  const a = new T.Color(), b = new T.Color(), c = new T.Color();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / radius; let k = 0;
    while (k < stops.length - 2 && y > stops[k + 1][0]) k++;
    const [y0, c0] = stops[k], [y1, c1] = stops[k + 1];
    c.lerpColors(a.set(c0), b.set(c1), Math.min(1, Math.max(0, (y - y0) / (y1 - y0))));
    cols.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
  const m = new T.Mesh(geo, PS1.mat(e, { vertexColors: true, lit: false, fog: 0, side: T.BackSide, depthWrite: false }));
  m.renderOrder = -10; m.frustumCulled = false; return m;
}

export function stars(n, radius, seed) {
  const r = ASSETS.rng(seed), pos = [];
  for (let i = 0; i < n; i++) {
    const th = r() * Math.PI * 2, el = 0.25 + r() * 1.2;
    pos.push(Math.cos(th) * Math.cos(el) * radius, Math.sin(el) * radius, Math.sin(th) * Math.cos(el) * radius);
  }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  const pts = new T.Points(geo, new T.PointsMaterial({ size: 1.4, sizeAttenuation: false, color: 0xffe6ff, transparent: true, opacity: 0.85, depthWrite: false }));
  pts.frustumCulled = false; return pts;
}

let cloudTex = null;
export function clouds(e, n, radius, seed, arc, scale = 1) {
  if (!cloudTex) cloudTex = PS1.tex(ASSETS.cv(128, 32, (g) => {
    const r = ASSETS.rng(31);
    for (let i = 0; i < 16; i++) {
      const x = 12 + r() * 104, y = 12 + r() * 10, rx = 8 + r() * 18, ry = 3 + r() * 5;
      const gr = g.createLinearGradient(0, y - ry, 0, y + ry);
      gr.addColorStop(0, 'rgba(90,40,110,0.85)'); gr.addColorStop(0.6, 'rgba(255,110,140,0.9)'); gr.addColorStop(1, 'rgba(255,170,110,0.95)');
      g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill();
    }
  }), { clamp: true, smooth: true });
  const g = new T.Group(), r = ASSETS.rng(seed);
  for (let i = 0; i < n; i++) {
    const w = (140 + r() * 180) * scale;
    const m = new T.Mesh(new T.PlaneGeometry(w, w / 4),
      PS1.mat(e, { map: cloudTex, lit: false, fog: 0, transparent: true, depthWrite: false, opacity: 0.75 + r() * 0.25 }));
    const th = arc[0] + r() * (arc[1] - arc[0]), el = 0.03 + r() * 0.12;
    m.position.set(Math.cos(th) * radius, Math.sin(el) * radius, Math.sin(th) * radius);
    m.lookAt(0, m.position.y, 0); m.renderOrder = -9; m.frustumCulled = false; g.add(m);
  }
  return g;
}

export const DUSK = [[-1, '#1a0b26'], [-0.02, '#5a2350'], [0.02, '#ff7a4a'], [0.08, '#ff4f7a'], [0.22, '#9a2f8a'], [0.5, '#3b1a6b'], [1, '#100828']];

// The far layer: sky, sun, clouds, stars, a ring of distant towers (not over the sea), and the sea itself.
export function makeFar(e, { seaY = 0, radius = 320 } = {}) {
  const A = ASSETS, far = new T.Group();
  far.add(skyDome(e, DUSK, radius));
  far.add(stars(180, radius * 0.94, 4));
  const sunDir = new T.Vector3(-1, 0.015, -0.75).normalize();
  const sun = new T.Mesh(new T.CircleGeometry(radius * 0.045, 18), PS1.mat(e, { color: 0xffb060, lit: false, fog: 0, boost: 1.5 }));
  sun.position.copy(sunDir).multiplyScalar(radius * 0.93); sun.lookAt(0, 0, 0); sun.frustumCulled = false; far.add(sun);
  const sunHalo = A.halo(0xff6a3a, radius * 0.5, 0.75); sunHalo.position.copy(sunDir).multiplyScalar(radius * 0.9); far.add(sunHalo);
  far.add(clouds(e, 9, radius * 0.88, 7, [Math.PI * 0.85, Math.PI * 1.6], radius / 560));
  const r = A.rng(77), sky = new T.Group();
  for (let i = 0; i < 46; i++) {
    const th = r() * Math.PI * 2;
    if (Math.cos(th) < -0.35 || Math.cos(th) > 0.55) continue; // keep the sea (west) and the hill (east) horizons clear
    const d = radius * (0.78 + r() * 0.12);
    const tw = A.tower(e, 10 + r() * 14, 10 + r() * 10, 30 + r() * 90);
    tw.position.set(Math.cos(th) * d, -0.5, Math.sin(th) * d); sky.add(tw);
  }
  far.add(mergeStatic(sky));
  const seaMat = PS1.mat(e, { color: 0x1a1440, emap: A.TX.water, emBoost: 1.1, po: 1 });
  const sea = new T.Mesh(A.plane(2400, 2400, 16, 16, 12, 12), seaMat); sea.position.y = seaY; sea.frustumCulled = false; far.add(sea);
  return {
    far,
    follow: 0, // 0..1: how much the sky rides up with the camera (the finale's flight); the sea always stays at sea level
    seaDrop: 0, // m: the finale lowers the sea so the ground waves' troughs don't dip under it
    update(cam, t) {
      const lift = Math.max(0, cam.position.y - 120, cam.position.y * this.follow);
      far.position.set(cam.position.x, lift, cam.position.z); sea.position.y = seaY - lift - this.seaDrop; sky.visible = lift === 0;
      seaMat.uniforms.uUvOff.value.set(t * 0.015 + cam.position.x / 12, -cam.position.z / 12);
    },
  };
}
