/* cars.js — lofted low-poly hatchbacks. Each body is built from cross-sections along its length
   (side profile + plan view + beltline), with real wheel arches, tumblehome and glass zones.
   Lights/grilles/plates are small painted decals. Five mock models inspired by real cars. */
import * as THREE from 'three';
import { PS1 } from './ps1.js';
import { ASSETS } from './assets.js';

export const CARS = {};
export function buildCars() {
  const T = THREE, P = PS1, A = ASSETS;

  /* ---------- shared textures ---------- */
  const envCanvas = A.cv(128, 64, (g) => {
    const r = A.rng(42);
    const sky = g.createLinearGradient(0, 0, 0, 32);
    sky.addColorStop(0, '#120a2e'); sky.addColorStop(0.55, '#4a1d6a'); sky.addColorStop(0.85, '#c2337a'); sky.addColorStop(1, '#ff8a5a');
    g.fillStyle = sky; g.fillRect(0, 0, 128, 32);
    const gr = g.createLinearGradient(0, 32, 0, 64); gr.addColorStop(0, '#2a1430'); gr.addColorStop(1, '#08050e');
    g.fillStyle = gr; g.fillRect(0, 32, 128, 32);
    for (let x = 0; x < 128;) {
      const w = 3 + ((r() * 7) | 0), h = 4 + ((r() * 16) | 0);
      g.fillStyle = '#160c26'; g.fillRect(x, 33 - h, w, h);
      for (let k = 0; k < w * h * 0.25; k++) { g.fillStyle = A.pick(r, ['#ffd27a', '#ff9ad5', '#9fd8ff']); g.fillRect(x + ((r() * w) | 0), 33 - h + ((r() * h) | 0), 1, 1); }
      x += w + ((r() * 3) | 0);
    }
    for (let k = 0; k < 26; k++) {
      const x = (r() * 128) | 0, y = 26 + ((r() * 8) | 0), col = A.pick(r, ['#ff4fa3', '#2de2e6', '#ffa53a', '#ffa53a', '#fff0d0']);
      g.fillStyle = col; g.fillRect(x, y, 2, 1);
      g.globalAlpha = 0.35; g.fillRect(x - 1, y - 1, 4, 3); g.fillRect(x, 34, 2, 6 + ((r() * 10) | 0)); g.globalAlpha = 1;
    }
  });
  const ENV = P.tex(envCanvas, { smooth: true });
  A.sheet.push({ label: 'Car reflection map · 128×64', canvas: envCanvas });

  const shadowTex = P.tex(A.cv(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,0.85)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  }), { clamp: true, smooth: true });

  function rimCanvas(style) {
    return A.cv(64, 64, (g) => {
      g.fillStyle = '#121016'; g.fillRect(0, 0, 64, 64);
      g.fillStyle = '#1e1b24'; g.beginPath(); g.arc(32, 32, 31.5, 0, 7); g.fill();
      g.strokeStyle = '#2c2934'; g.lineWidth = 1; g.beginPath(); g.arc(32, 32, 27.5, 0, 7); g.stroke();
      const R = 23;
      g.fillStyle = '#dcdee8'; g.beginPath(); g.arc(32, 32, R, 0, 7); g.fill();
      g.fillStyle = '#0c0a10'; g.beginPath(); g.arc(32, 32, R - 2, 0, 7); g.fill();
      const spokes = (n, w, col = '#c6c8d4', off = 0) => {
        g.fillStyle = col;
        for (let k = 0; k < n; k++) { g.save(); g.translate(32, 32); g.rotate((k / n) * Math.PI * 2 + off); g.fillRect(-w / 2, 0, w, R - 2); g.restore(); }
      };
      if (style === '5spoke') { spokes(5, 7); spokes(5, 2, '#eef0f8'); }
      if (style === '7spoke') { spokes(7, 4.5); }
      if (style === 'multi') { spokes(12, 2.6); spokes(6, 1.2, '#eef0f8'); }
      if (style === 'mesh') {
        g.strokeStyle = '#c6c8d4'; g.lineWidth = 1.4;
        for (let k = 0; k < 14; k++) {
          const a = (k / 14) * Math.PI * 2;
          for (const d of [-0.45, 0.45]) { g.beginPath(); g.moveTo(32 + Math.cos(a) * 6, 32 + Math.sin(a) * 6); g.lineTo(32 + Math.cos(a + d) * (R - 2), 32 + Math.sin(a + d) * (R - 2)); g.stroke(); }
        }
      }
      if (style === 'steel') {
        g.fillStyle = '#8e909c'; g.beginPath(); g.arc(32, 32, R - 2, 0, 7); g.fill();
        g.fillStyle = '#26242c'; for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; g.beginPath(); g.arc(32 + Math.cos(a) * 13, 32 + Math.sin(a) * 13, 2.6, 0, 7); g.fill(); }
        g.fillStyle = '#dcdee8'; g.beginPath(); g.arc(32, 32, 8, 0, 7); g.fill();
      }
      g.fillStyle = '#2a2830'; g.beginPath(); g.arc(32, 32, 5, 0, 7); g.fill();
      g.fillStyle = '#eceef6'; g.beginPath(); g.arc(32, 32, 3, 0, 7); g.fill();
    });
  }
  const rimTex = {};
  const getRim = (s) => rimTex[s] || (rimTex[s] = P.tex(rimCanvas(s), { clamp: true }));

  /* ---------- profile helpers ---------- */
  function mono(pts) { // monotone cubic through [[x,y],...]
    const n = pts.length, xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), d = [], m = [];
    for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
    m[0] = d[0]; m[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]);
    return (x) => {
      if (x <= xs[0]) return ys[0]; if (x >= xs[n - 1]) return ys[n - 1];
      let i = 0; while (x > xs[i + 1]) i++;
      const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
    };
  }

  /* ---------- lofted body ---------- */
  function buildBody(sp) {
    const L = sp.L, HW = sp.W / 2;
    const top = mono(sp.top), belt = mono(sp.belt), plan = mono(sp.plan), base = mono(sp.bottom);
    const R = sp.wheelR, Ra = R + 0.045, wheels = [sp.rearOH, sp.rearOH + sp.wb];
    const bot = (x) => {
      let y = base(x);
      for (const c of wheels) { const dx = x - c; if (Math.abs(dx) < Ra) y = Math.max(y, R + Math.sqrt(Ra * Ra - dx * dx)); }
      return y;
    };
    let xs = [];
    for (let x = 0; x < L; x += 0.11) xs.push(x);
    xs.push(L);
    sp.top.concat(sp.belt).forEach((p) => xs.push(p[0]));
    for (const c of wheels) { for (let k = 0; k <= 10; k++) xs.push(c + Ra * Math.cos((k / 10) * Math.PI)); xs.push(c - Ra - 0.03, c + Ra + 0.03); }
    [...sp.ws, ...sp.rg, ...sp.side.flat(), ...(sp.bpillar || [])].forEach((x) => xs.push(x));
    xs = xs.filter((x) => x >= 0 && x <= L).sort((a, b) => a - b);
    const st = [];
    for (const x of xs) if (!st.length || x - st[st.length - 1] > 0.012) st.push(x);
    if (L - st[st.length - 1] > 1e-6) st[st.length - 1] = L;

    const box = sp.box ?? 0.3, tum = sp.tumble;
    const ring = (x) => {
      const yb = bot(x), yt = top(x), ybl = Math.min(belt(x), yt - 0.02), w = HW * plan(x);
      const g = Math.min(1, Math.max(0, (yt - ybl) / 0.3));
      const wr = w - tum * g, rr = Math.min(0.08, (yt - ybl) * 0.4);
      const y3 = Math.min(ybl - 0.03, yb + Math.max(0.1, (ybl - yb) * 0.55));
      const y2 = Math.min(y3 - 0.02, yb + 0.08);
      const half = [[0, yb], [w * (0.84 + 0.1 * box), yb], [w, y2], [w, y3], [w * 0.975, ybl],
        [wr, yt - rr], [wr * (0.8 + 0.14 * box), yt - rr * 0.12], [0, yt + 0.02 * (1 - box)]];
      const full = half.slice();
      for (let k = 6; k >= 1; k--) full.push([-half[k][0], half[k][1]]);
      return full; // 14 points [z, y]
    };
    const NR = 14, pos = [], uv = [], groups = [[], [], [], [], []], groupsO = [[], [], [], [], []]; // paint, glass, under, bumper, trim (+ open-hatch copy)
    const hx = sp.rg[1]; // the hatch hinge (top of the rear glass)
    st.forEach((x) => ring(x).forEach(([z, y]) => { pos.push(x, y, z); uv.push(x, y); }));
    const inR = (x, r) => r && x > r[0] && x < r[1];
    const matFor = (type, xm) => {
      if (type === 0) return 2;
      if (type <= 2) return xm < sp.bumpR || xm > L - sp.bumpF ? 3 : 0;
      if (type === 4) return sp.side.some((r) => inR(xm, r)) ? 1 : inR(xm, sp.bpillar) ? 4 : 0;
      if (type === 6) return inR(xm, sp.ws) || inR(xm, sp.rg) ? 1 : 0;
      return 0;
    };
    for (let i = 0; i < st.length - 1; i++) {
      const xm = (st[i] + st[i + 1]) / 2;
      for (let k = 0; k < NR; k++) {
        const a = i * NR + k, b = i * NR + ((k + 1) % NR), c = (i + 1) * NR + ((k + 1) % NR), d = (i + 1) * NR + k;
        const type = k <= 6 ? k : 13 - k, m = matFor(type, xm);
        groups[m].push(a, c, b, a, d, c);
        if (!(xm < hx && (type === 5 || type === 6))) groupsO[m].push(a, c, b, a, d, c);
      }
    }
    const cap = (i, flip, targets, pick) => {
      const b0 = pos.length / 3, r0 = ring(st[i]), x = st[i], r = pick ? pick.map((j) => r0[j]) : r0, n = r.length;
      const cy = r.reduce((s, p) => s + p[1], 0) / n;
      pos.push(x, cy, 0); uv.push(0, 0);
      r.forEach(([z, y]) => { pos.push(x, y, z); uv.push(0, 0); });
      for (let k = 0; k < n; k++) { const p = b0 + 1 + k, q = b0 + 1 + ((k + 1) % n); for (const G of targets) G[0].push(...(flip ? [b0, q, p] : [b0, p, q])); }
    };
    cap(0, false, [groups]); cap(0, false, [groupsO], [0, 1, 2, 3, 11, 12, 13]); cap(st.length - 1, true, [groups, groupsO]);
    const mk = (gs) => {
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      const idx = []; let start = 0;
      gs.forEach((g, m) => { if (g.length) { geo.addGroup(start, g.length, m); idx.push(...g); start += g.length; } });
      geo.setIndex(idx); geo.computeVertexNormals(); return geo;
    };
    return { geo: mk(groups), geoOpen: mk(groupsO), top, belt, plan, bot, HW, R, hx, y3: ring(0)[3][1] };
  }

  /* ---------- decal painter (normalized x for front/rear, meters for y) ---------- */
  function paint2(W, H, map, draw) {
    const mk = (em) => A.cv(W, H, (g) => {
      if (em) { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); }
      const use = (fill, glow) => { if (em) { if (glow == null) return false; g.fillStyle = glow; } else g.fillStyle = fill; return true; };
      const path = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => { const [px, py] = map(x, y); i ? g.lineTo(px, py) : g.moveTo(px, py); }); g.closePath(); };
      const D = {
        poly(pts, fill, glow) { if (use(fill, glow)) { path(pts); g.fill(); } },
        rect(x0, y0, x1, y1, fill, glow) { D.poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], fill, glow); },
        rrect(x0, y0, x1, y1, r, fill, glow) {
          if (!use(fill, glow)) return;
          const [a, b] = map(Math.min(x0, x1), Math.max(y0, y1)), [c, d] = map(Math.max(x0, x1), Math.min(y0, y1));
          g.beginPath(); g.roundRect(a, b, c - a, d - b, r); g.fill();
        },
        ell(cx, cy, rx, ry, fill, glow) {
          if (!use(fill, glow)) return;
          const [px, py] = map(cx, cy), [qx, qy] = map(cx + rx, cy + ry);
          g.beginPath(); g.ellipse(px, py, Math.abs(qx - px), Math.abs(qy - py), 0, 0, 7); g.fill();
        },
        line(x0, y0, x1, y1, col, w = 1) {
          if (em) return; const [a, b] = map(x0, y0), [c, d] = map(x1, y1);
          g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke();
        },
        text(s, x, y, px, col) {
          if (em) return; const [a, b] = map(x, y);
          g.fillStyle = col; g.font = `${px}px "Russo One", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, a, b);
        },
        plate(cx, cy, hw, hh, txt) { // Mercosur-style plate
          D.rect(cx - hw, cy - hh, cx + hw, cy + hh, '#f1f0e8', '#2e2e2a');
          D.rect(cx - hw, cy + hh * 0.45, cx + hw, cy + hh, '#2048b0', '#000');
          const [, a] = map(0, cy - hh), [, b] = map(0, cy + hh);
          D.text(txt, cx, cy - hh * 0.25, Math.max(6, (a - b) * 0.52), '#111');
        },
        sym(fn) { fn(1); fn(-1); },
      };
      draw(D);
    });
    return [mk(false), mk(true)];
  }
  const RED = '#7e0a16', RED_G = '#ff2236', AMB = '#b8661a', WHT = '#c9c4cc', DARK = '#121016', CHROME = '#d4d6e0', HEAD = '#d6dae6', HEAD_G = '#fff2d2';

  /* ---------- the five mock models ---------- */
  const SPECS = {
    leone: {
      name: 'Leone 260', like: 'Peugeot 206', blurb: 'Cat-eye headlights, tall boomerang taillights. Everyone’s cousin had one.',
      L: 3.84, W: 1.66, wb: 2.44, rearOH: 0.64, wheelR: 0.29, tumble: 0.17, box: 0.25, rim: 'multi', plateTxt: 'LEO 260',
      top: [[0, 0.98], [0.05, 1.04], [0.28, 1.25], [0.5, 1.36], [0.75, 1.405], [1.55, 1.41], [1.95, 1.385], [2.15, 1.31], [2.92, 0.97], [3.3, 0.9], [3.6, 0.83], [3.76, 0.77], [3.84, 0.7]],
      belt: [[0, 0.98], [0.5, 0.99], [1.2, 0.98], [2.92, 0.95], [3.3, 0.88], [3.84, 0.68]],
      bottom: [[0, 0.3], [0.12, 0.21], [3.6, 0.2], [3.84, 0.25]],
      plan: [[0, 0.88], [0.07, 0.97], [0.25, 1], [3.25, 1], [3.55, 0.95], [3.75, 0.86], [3.84, 0.74]],
      rg: [0.03, 0.58], ws: [2.1, 2.92], side: [[0.62, 1.02], [1.2, 2.9]], bpillar: [1.02, 1.2], door: [1.12, 2.7],
      bumpR: 0, bumpF: 0, molding: null, halos: [[0.76, 0.8]],
      rear(D) {
        D.rect(-0.92, 0.335, 0.92, 0.42, DARK); D.line(-0.97, 0.585, 0.97, 0.585, '#0c0a10', 2);
        D.sym((s) => {
          D.poly([[s * 0.44, 0.6], [s * 0.95, 0.6], [s * 0.985, 0.975], [s * 0.62, 0.975]], RED, RED_G);
          D.poly([[s * 0.55, 0.66], [s * 0.82, 0.66], [s * 0.84, 0.74], [s * 0.58, 0.74]], WHT, '#000');
          D.poly([[s * 0.64, 0.9], [s * 0.95, 0.9], [s * 0.96, 0.94], [s * 0.66, 0.94]], AMB, '#000');
          D.rect(s * 0.62, 0.47, s * 0.8, 0.5, '#5a0810', '#701018');
        });
        D.rrect(-0.31, 0.635, 0.31, 0.805, 3, '#1a1620'); D.plate(0, 0.72, 0.27, 0.06, this.plateTxt);
        D.ell(0, 0.87, 0.05, 0.022, CHROME); D.text('260', 0.36, 0.87, 9, CHROME);
      },
      front(D) {
        D.rrect(-0.62, 0.3, 0.62, 0.48, 6, DARK); D.rect(-0.26, 0.54, 0.26, 0.58, DARK); D.ell(0, 0.6, 0.05, 0.02, CHROME);
        for (let y = 0.33; y < 0.48; y += 0.03) D.line(-0.57, y, 0.57, y, '#26222c', 1);
        D.sym((s) => {
          D.poly([[s * 0.2, 0.58], [s * 0.9, 0.59], [s * 1.0, 0.69], [s * 0.5, 0.69]], HEAD, HEAD_G);
          D.ell(s * 0.64, 0.635, 0.1, 0.022, '#ffffff', HEAD_G);
          D.ell(s * 0.78, 0.39, 0.08, 0.025, '#cfd2da', '#8a7a58');
        });
      },
    },
    golazo: {
      name: 'Golazo G2', like: 'VW Gol G2', blurb: 'The round “bolinha”. Unkillable 1.6 and the default tuner car of every barrio.',
      L: 3.81, W: 1.64, wb: 2.47, rearOH: 0.62, wheelR: 0.29, tumble: 0.15, box: 0.35, rim: '5spoke', plateTxt: 'GOL 4Z0',
      top: [[0, 0.95], [0.06, 1.03], [0.24, 1.22], [0.45, 1.335], [0.7, 1.39], [1.65, 1.4], [2.0, 1.37], [2.18, 1.3], [2.95, 0.97], [3.3, 0.91], [3.6, 0.85], [3.75, 0.8], [3.81, 0.74]],
      belt: [[0, 0.95], [0.6, 0.97], [2.95, 0.95], [3.3, 0.89], [3.81, 0.72]],
      bottom: [[0, 0.3], [0.14, 0.21], [3.6, 0.21], [3.81, 0.26]],
      plan: [[0, 0.9], [0.08, 0.975], [0.3, 1], [3.35, 1], [3.62, 0.95], [3.81, 0.86]],
      rg: [0.04, 0.62], ws: [2.12, 2.95], side: [[0.58, 1.06], [1.24, 2.92]], bpillar: [1.06, 1.24], door: [1.15, 2.73],
      bumpR: 0, bumpF: 0, molding: 0.52, halos: [[0.63, 0.8]],
      rear(D) {
        D.rect(-0.98, 0.54, 0.98, 0.585, '#18161c'); D.line(-0.98, 0.62, 0.98, 0.62, '#0c0a10', 2);
        D.rect(-0.9, 0.34, 0.9, 0.38, DARK);
        D.sym((s) => {
          D.rrect(s * 0.3, 0.7, s * 0.96, 0.89, 3, RED, RED_G);
          D.rect(s * 0.62, 0.7, s * 0.96, 0.75, AMB, '#000');
          D.rect(s * 0.3, 0.7, s * 0.44, 0.89, WHT, '#000');
          for (let y = 0.745; y < 0.89; y += 0.035) D.line(s * 0.3, y, s * 0.96, y, '#4a0610', 1);
        });
        D.ell(0, 0.8, 0.06, 0.03, CHROME); D.plate(0, 0.46, 0.26, 0.06, this.plateTxt);
      },
      front(D) {
        D.rect(-0.98, 0.47, 0.98, 0.51, '#18161c'); D.rect(-0.5, 0.32, 0.5, 0.4, DARK);
        D.rect(-0.28, 0.6, 0.28, 0.7, DARK); D.line(-0.28, 0.635, 0.28, 0.635, CHROME, 1); D.line(-0.28, 0.665, 0.28, 0.665, CHROME, 1);
        D.ell(0, 0.65, 0.05, 0.03, CHROME);
        D.sym((s) => { D.rrect(s * 0.3, 0.59, s * 0.82, 0.71, 2, HEAD, HEAD_G); D.rect(s * 0.82, 0.59, s * 0.95, 0.71, '#d89a3a', '#000'); });
      },
    },
    corsario: {
      name: 'Corsario 3P', like: 'Chevrolet Corsa 3-door', blurb: 'Round as an egg, loud as a stadium. Oval lights front and back.',
      L: 3.73, W: 1.61, wb: 2.443, rearOH: 0.58, wheelR: 0.285, tumble: 0.18, box: 0.2, rim: 'mesh', plateTxt: 'KRS 808',
      top: [[0, 0.93], [0.05, 1.01], [0.2, 1.17], [0.42, 1.3], [0.75, 1.375], [1.55, 1.385], [1.9, 1.35], [2.08, 1.28], [2.86, 0.96], [3.2, 0.89], [3.52, 0.82], [3.67, 0.76], [3.73, 0.69]],
      belt: [[0, 0.93], [0.45, 0.96], [1.2, 0.94], [2.86, 0.93], [3.2, 0.87], [3.73, 0.67]],
      bottom: [[0, 0.3], [0.12, 0.21], [3.5, 0.21], [3.73, 0.26]],
      plan: [[0, 0.86], [0.1, 0.96], [0.35, 1], [3.2, 1], [3.52, 0.93], [3.73, 0.8]],
      rg: [0.03, 0.56], ws: [2.05, 2.86], side: [[0.55, 1.0], [1.16, 2.84]], bpillar: [1.0, 1.16], door: [1.08, 2.66],
      bumpR: 0, bumpF: 0, molding: 0.5, halos: [[0.84, 0.74]],
      rear(D) {
        D.line(-0.97, 0.52, 0.97, 0.52, '#0c0a10', 2); D.rect(-0.95, 0.36, 0.95, 0.44, '#3a3640');
        D.sym((s) => {
          D.rrect(s * 0.7, 0.55, s * 0.97, 0.91, 6, RED, RED_G);
          D.rect(s * 0.72, 0.84, s * 0.96, 0.9, AMB, '#000'); D.rect(s * 0.72, 0.66, s * 0.96, 0.72, WHT, '#000');
        });
        D.plate(0, 0.66, 0.27, 0.06, this.plateTxt); D.rect(-0.3, 0.74, 0.3, 0.76, DARK); D.ell(0, 0.83, 0.07, 0.025, CHROME);
      },
      front(D) {
        D.rrect(-0.6, 0.31, 0.6, 0.43, 5, DARK); D.ell(0, 0.6, 0.22, 0.03, DARK); D.ell(0, 0.6, 0.05, 0.02, CHROME);
        D.sym((s) => { D.ell(s * 0.62, 0.6, 0.3, 0.06, HEAD, HEAD_G); D.ell(s * 0.55, 0.6, 0.09, 0.025, '#ffffff', HEAD_G); D.ell(s * 0.78, 0.37, 0.07, 0.022, '#cfd2da', '#8a7a58'); });
      },
    },
    duo: {
      name: 'Duo', like: 'Fiat Uno', blurb: 'A box on wheels. Flat glass, square everything, and a hatch that opens like a garage door.',
      L: 3.64, W: 1.55, wb: 2.36, rearOH: 0.56, wheelR: 0.28, tumble: 0.1, box: 0.7, rim: 'steel', plateTxt: 'DUO 2X1',
      top: [[0, 0.86], [0.03, 0.9], [0.09, 1.28], [0.16, 1.39], [0.35, 1.43], [1.85, 1.43], [2.02, 1.4], [2.72, 0.95], [3.0, 0.9], [3.4, 0.86], [3.57, 0.83], [3.64, 0.78]],
      belt: [[0, 0.86], [0.4, 0.87], [2.72, 0.88], [3.0, 0.87], [3.64, 0.76]],
      bottom: [[0, 0.29], [0.08, 0.22], [3.55, 0.21], [3.64, 0.25]],
      plan: [[0, 0.93], [0.05, 0.985], [0.15, 1], [3.45, 1], [3.58, 0.96], [3.64, 0.9]],
      rg: [0.03, 0.16], ws: [2.0, 2.72], side: [[0.22, 0.95], [1.12, 2.7]], bpillar: [0.95, 1.12], door: [1.03, 2.55],
      bumpR: 0.1, bumpF: 0.12, bumperColor: 0x1e1d22, molding: 0.55, halos: [[0.76, 0.61]],
      rear(D) {
        D.rect(-0.97, 0.32, 0.97, 0.5, '#1c1b20'); D.line(-0.97, 0.47, 0.97, 0.47, '#2c2b32', 1);
        D.sym((s) => {
          D.rect(s * 0.55, 0.52, s * 0.97, 0.7, RED, RED_G);
          D.rect(s * 0.55, 0.66, s * 0.97, 0.7, AMB, '#000'); D.rect(s * 0.55, 0.52, s * 0.66, 0.66, WHT, '#000');
          for (let y = 0.55; y < 0.66; y += 0.028) D.line(s * 0.55, y, s * 0.97, y, '#4a0610', 1);
        });
        D.plate(0, 0.6, 0.26, 0.06, this.plateTxt); D.text('DUO', 0.4, 0.78, 10, CHROME);
      },
      front(D) {
        D.rect(-0.97, 0.27, 0.97, 0.47, '#1c1b20');
        D.rect(-0.4, 0.56, 0.4, 0.72, DARK); for (const y of [0.6, 0.64, 0.68]) D.line(-0.4, y, 0.4, y, '#6a6870', 1);
        D.rect(-0.05, 0.62, 0.05, 0.66, CHROME);
        D.sym((s) => { D.rect(s * 0.42, 0.56, s * 0.95, 0.72, HEAD, HEAD_G); D.rect(s * 0.6, 0.31, s * 0.85, 0.35, '#d89a3a', '#000'); });
      },
    },
    parranda: {
      name: 'Parranda', like: 'Ford Fiesta Mk4', blurb: 'Oval headlights, teardrop taillights and a permanent party.',
      L: 3.83, W: 1.63, wb: 2.446, rearOH: 0.6, wheelR: 0.29, tumble: 0.19, box: 0.15, rim: '7spoke', plateTxt: 'PRT 777',
      top: [[0, 0.92], [0.05, 1.0], [0.24, 1.18], [0.48, 1.29], [0.75, 1.335], [1.6, 1.34], [1.92, 1.31], [2.1, 1.25], [2.88, 0.93], [3.22, 0.87], [3.55, 0.8], [3.74, 0.74], [3.83, 0.67]],
      belt: [[0, 0.92], [0.5, 0.94], [2.88, 0.91], [3.22, 0.85], [3.83, 0.65]],
      bottom: [[0, 0.3], [0.13, 0.21], [3.6, 0.2], [3.83, 0.25]],
      plan: [[0, 0.87], [0.08, 0.965], [0.3, 1], [3.3, 1], [3.6, 0.93], [3.83, 0.78]],
      rg: [0.03, 0.62], ws: [2.06, 2.88], side: [[0.6, 1.05], [1.2, 2.86]], bpillar: [1.05, 1.2], door: [1.12, 2.7],
      bumpR: 0, bumpF: 0, molding: null, halos: [[0.86, 0.75]],
      rear(D) {
        D.line(-0.97, 0.56, 0.97, 0.56, '#0c0a10', 2); D.rect(-0.9, 0.34, 0.9, 0.39, DARK);
        D.sym((s) => {
          D.poly([[s * 0.73, 0.58], [s * 0.97, 0.58], [s * 0.97, 0.9], [s * 0.88, 0.915], [s * 0.73, 0.79]], RED, RED_G);
          D.poly([[s * 0.75, 0.66], [s * 0.96, 0.66], [s * 0.96, 0.71], [s * 0.76, 0.71]], WHT, '#000');
          D.poly([[s * 0.86, 0.85], [s * 0.96, 0.85], [s * 0.96, 0.9], [s * 0.89, 0.905]], AMB, '#000');
        });
        D.plate(0, 0.47, 0.26, 0.06, this.plateTxt); D.ell(0, 0.72, 0.08, 0.03, CHROME);
      },
      front(D) {
        D.ell(0, 0.5, 0.3, 0.04, DARK); D.ell(0, 0.5, 0.06, 0.022, CHROME); D.rrect(-0.55, 0.3, 0.55, 0.39, 5, DARK);
        D.sym((s) => { D.ell(s * 0.64, 0.585, 0.3, 0.06, HEAD, HEAD_G); D.ell(s * 0.7, 0.585, 0.1, 0.028, '#ffffff', HEAD_G); });
      },
    },
  };
  const ORDER = ['leone', 'golazo', 'corsario', 'duo', 'parranda'];

  function sideDecal(D, sp) {
    const xr = sp.rearOH, xf = sp.rearOH + sp.wb, Ra = sp.wheelR + 0.045, bl = sp.belt[1][1];
    D.line(sp.door[0], 0.24, sp.door[0], bl - 0.02, '#0c0a10', 1.5); D.line(sp.door[1], 0.24, sp.door[1], bl - 0.02, '#0c0a10', 1.5);
    D.rect(sp.door[0] + 0.12, bl - 0.12, sp.door[0] + 0.28, bl - 0.09, '#1a181e');
    D.rect(xr + Ra + 0.04, 0.2, xf - Ra - 0.04, 0.25, '#16141a');
    if (sp.molding) D.rect(xr + Ra + 0.06, sp.molding - 0.025, xf - Ra - 0.06, sp.molding + 0.025, '#1a181e');
    D.ell(xf - Ra - 0.16, 0.7, 0.04, 0.015, AMB, '#4a2a08');
  }

  // Geometry + decal textures are shared between scenes; materials are per scene environment.
  // Decals are keyed by plate text so the player's own plate shows up on the car.
  let plate = '';
  function setPlate(t) { plate = String(t || '').toUpperCase().replace(/[^A-Z0-9 ]/g, '').slice(0, 9); }
  const shared = {}, bodies = {};
  function getShared(id) {
    const key = id + '|' + plate;
    if (shared[key]) return shared[key];
    const sp = SPECS[id], body = bodies[id] || (bodies[id] = buildBody(sp));
    const mkDecal = (Wpx, Hpx, map, fn) => { const [m, e] = paint2(Wpx, Hpx, map, fn); return [P.tex(m, { clamp: true }), P.tex(e, { clamp: true })]; };
    const r0 = { y0: body.bot(0), y1: body.top(0), hw: body.HW * body.plan(0) };
    const f0 = { y0: body.bot(sp.L), y1: body.top(sp.L), hw: body.HW * body.plan(sp.L) };
    const S = { xa: 0.2, xb: sp.L - 0.32, y0: 0.18, y1: 1.0 };
    const nmap = (o, W, H) => (x, y) => [((x + 1) / 2) * W, ((o.y1 - y) / (o.y1 - o.y0)) * H];
    const rear = mkDecal(256, 128, nmap(r0, 256, 128), (D) => sp.rear.call({ plateTxt: plate || sp.plateTxt }, D));
    const front = mkDecal(256, 128, nmap(f0, 256, 128), (D) => sp.front(D));
    const side = mkDecal(256, 64, (x, y) => [((x - S.xa) / (S.xb - S.xa)) * 256, ((S.y1 - y) / (S.y1 - S.y0)) * 64], (D) => sideDecal(D, sp));
    return (shared[key] = { sp, body, rear, front, side, r0, f0, S });
  }

  function buildModel(e, id, paint) {
    const { sp, body, rear, front, side, r0, f0, S } = getShared(id);
    const g = new T.Group(), inner = new T.Group(); g.add(inner);
    inner.position.x = -(sp.rearOH + sp.wb / 2);
    const glass = P.mat(e, { color: 0x04040a, envMap: ENV, envAmt: 0.75, spec: 0.9 });
    const under = P.mat(e, { color: 0x0c0a10 });
    const trim = P.mat(e, { color: 0x111015, envMap: ENV, envAmt: 0.15 });
    const bump = sp.bumperColor ? P.mat(e, { color: sp.bumperColor, envMap: ENV, envAmt: 0.12 }) : paint;
    const bodyMesh = new T.Mesh(body.geo, [paint, glass, under, bump, trim]); inner.add(bodyMesh);
    const decalMat = ([m, em]) => P.mat(e, { map: m, emap: em, emBoost: 2.2, alphaTest: 0.5, envMap: ENV, envAmt: 0.25, spec: 0.6 });
    const rd = new T.Mesh(new T.PlaneGeometry(r0.hw * 2, r0.y1 - r0.y0), decalMat(rear));
    rd.rotation.y = -Math.PI / 2; rd.position.set(-0.004, (r0.y0 + r0.y1) / 2, 0); inner.add(rd);
    const fd = new T.Mesh(new T.PlaneGeometry(f0.hw * 2, f0.y1 - f0.y0), decalMat(front));
    fd.rotation.y = Math.PI / 2; fd.position.set(sp.L + 0.004, (f0.y0 + f0.y1) / 2, 0); inner.add(fd);
    const sm = decalMat(side);
    for (const s of [1, -1]) {
      const geo = new T.PlaneGeometry(S.xb - S.xa, S.y1 - S.y0);
      if (s < 0) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); }
      const m = new T.Mesh(geo, sm); if (s < 0) m.rotation.y = Math.PI;
      m.position.set((S.xa + S.xb) / 2, (S.y0 + S.y1) / 2, s * (body.HW + 0.004)); inner.add(m);
    }
    // spoiler + third brake light, mirrors, exhaust
    const sx = sp.rg[1] - 0.08, sw = (body.HW * body.plan(sx) - sp.tumble) * 1.9;
    const spoiler = new T.Mesh(new T.BoxGeometry(0.32, 0.035, sw), paint);
    spoiler.position.set(sx, body.top(sx) + 0.035, 0); spoiler.rotation.z = -0.12; inner.add(spoiler);
    const brake = new T.Mesh(new T.BoxGeometry(0.02, 0.025, 0.3), P.mat(e, { color: 0xff2030, lit: false, boost: 2.2 }));
    brake.position.set(sx - 0.17, body.top(sx) + 0.045, 0); inner.add(brake);
    const mx = sp.ws[1] - 0.12;
    for (const s of [1, -1]) {
      const mir = new T.Mesh(new T.BoxGeometry(0.13, 0.09, 0.13), paint);
      mir.position.set(mx, body.belt(mx) + 0.07, s * (body.HW * body.plan(mx) + 0.06)); inner.add(mir);
    }
    const ex = new T.Mesh(new T.CylinderGeometry(0.058, 0.058, 0.18, 10, 1, true), P.mat(e, { color: 0xd8d8e6, envMap: ENV, envAmt: 1.1, side: T.DoubleSide }));
    ex.rotation.z = Math.PI / 2; ex.position.set(0.03, body.bot(0) + 0.03, 0.42); inner.add(ex);
    const soot = new T.Mesh(new T.CircleGeometry(0.056, 10), P.mat(e, { color: 0x060408 })); // the tube is open: a sooty plug just inside its end (it only sticks out ~6 cm past the bumper), so it reads as a hole
    soot.rotation.x = -Math.PI / 2; soot.position.y = 0.065; ex.add(soot);
    // tail-light halos
    for (const [nx, y] of sp.halos) for (const s of [1, -1]) {
      const h = A.halo(0xff2a3a, 0.75, 0.85); h.position.set(-0.06, y, s * nx * r0.hw); inner.add(h);
    }
    // wheels
    const R = sp.wheelR, tw = 0.2, wheels = [];
    const tireM = P.mat(e, { color: 0x17151b }), rimM = P.mat(e, { map: getRim(sp.rim), envMap: ENV, envAmt: 0.5, spec: 0.8 });
    for (const x of [sp.rearOH, sp.rearOH + sp.wb]) for (const s of [1, -1]) {
      const wg = new T.Group(); wg.position.set(x, R, s * (body.HW - tw / 2 - 0.02));
      const t = new T.Mesh(new T.CylinderGeometry(R, R, tw, 16), tireM); t.rotation.x = Math.PI / 2; wg.add(t);
      const rim = new T.Mesh(new T.CircleGeometry(R * 0.99, 16), rimM); rim.position.z = s * (tw / 2 + 0.003); if (s < 0) rim.rotation.y = Math.PI; wg.add(rim);
      inner.add(wg); wheels.push(wg);
    }
    return { g, wheels, R, ref: { sp, body, inner, bodyMesh, rd, glass, trim, ex, gear: {} } };
  }

  /* ---------- the build you can see: open hatch + trunk tub + sub wall, roof horns, generator exhaust ---------- */
  const quads = (list) => { // list of [a,b,c,d] corner arrays → one geometry
    const pos = [], idx = [];
    for (const q of list) { const b = pos.length / 3; q.forEach((p) => pos.push(...p)); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
    g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  function makeLid(ref, e, paint) {
    const { body, sp, inner } = ref, hx = body.hx, yH = body.top(hx), x1 = 0.03, y1 = body.top(x1), y3 = body.y3, Wd = 2 * (body.HW * body.plan(0.25) - sp.tumble * 0.45);
    const pivot = new T.Group(); pivot.position.set(hx, yH, 0); inner.add(pivot);
    const seg = (xa, ya, xb, yb, mat, th = 0.035) => {
      const L = Math.hypot(xb - xa, yb - ya), a = Math.atan2(yb - ya, xb - xa), m = new T.Mesh(new T.BoxGeometry(L, th, Wd), mat);
      m.rotation.z = a; m.position.set((xa + xb) / 2 - hx, (ya + yb) / 2 - yH, 0); pivot.add(m); return m;
    };
    seg(hx, yH, x1, y1, ref.glass); seg(x1, y1, 0, y3, paint);
    const strip = new T.Mesh(new T.BoxGeometry(0.02, 0.05, Wd * 0.9), P.mat(e, { color: 0xff2030, lit: false, boost: 2.2 }));
    strip.position.set(x1 * 0.5 - hx - 0.02, (y1 + y3) / 2 - yH, 0); pivot.add(strip);
    pivot.visible = false; return pivot;
  }
  function makeTub(ref, e, wall, wallMat) {
    const { body, sp, inner } = ref, hx = body.hx;
    const wx = [hx + 0.1, (sp.door[0] + hx) / 2 + 0.25, sp.door[0] + 0.3][wall];
    const yF = body.bot(0.4) + 0.1, wIn = (x) => body.HW * body.plan(x) - sp.tumble * 0.9 - 0.04, yT = (x) => body.top(x) - 0.05;
    const L = [], N = 10;
    for (let i = 0; i < N; i++) {
      const xa = 0.02 + ((wx - 0.02) * i) / N, xb = 0.02 + ((wx - 0.02) * (i + 1)) / N;
      L.push([[xa, yF, -wIn(xa)], [xb, yF, -wIn(xb)], [xb, yF, wIn(xb)], [xa, yF, wIn(xa)]]);                                       // floor
      for (const s of [-1, 1]) L.push([[xa, yF, s * wIn(xa)], [xb, yF, s * wIn(xb)], [xb, yT(xb), s * wIn(xb)], [xa, yT(xa), s * wIn(xa)]]); // sides
      if (xa >= hx - 0.02) L.push([[xa, yT(xa), -wIn(xa)], [xa, yT(xa), wIn(xa)], [xb, yT(xb), wIn(xb)], [xb, yT(xb), -wIn(xb)]]);       // ceiling
    }
    const g = new T.Group(); inner.add(g);
    g.add(new T.Mesh(quads(L), P.mat(e, { color: 0x221c2a, side: T.DoubleSide })));
    const ww = 2 * wIn(wx), wh = yT(wx) - yF, w = new T.Mesh(new T.PlaneGeometry(ww, wh), wallMat);
    w.rotation.y = -Math.PI / 2; w.position.set(wx - 0.005, yF + wh / 2, 0); g.add(w);
    const lamp = new T.Mesh(new T.BoxGeometry(0.03, 0.03, ww * 0.8), P.mat(e, { color: 0xff4fa3, lit: false, boost: 2.4 }));
    lamp.position.set((hx + wx) / 2, yT((hx + wx) / 2) - 0.02, 0); g.add(lamp);
    g.visible = false; return g;
  }
  function makeHorns(ref, e) {
    const { body, sp, inner } = ref, x = sp.rearOH + sp.wb * 0.42, g = new T.Group(); g.position.set(x, body.top(x) + 0.03, 0); inner.add(g);
    const metal = P.mat(e, { color: 0x2a2830, envMap: ENV, envAmt: 0.3 }), horn = P.mat(e, { color: 0xf2c12e, envMap: ENV, envAmt: 0.6, spec: 0.7, side: T.DoubleSide });
    const rack = new T.Mesh(new T.BoxGeometry(1.0, 0.05, 1.25), metal); rack.position.y = 0.04; g.add(rack);
    for (const lvl of [0, 1]) for (let k = 0; k < 4; k++) {
      const z = (k - 1.5) * 0.3, y = 0.22 + lvl * 0.3, h = new T.Mesh(new T.CylinderGeometry(0.15, 0.04, 0.6, 10, 1, true), horn);
      h.rotation.z = Math.PI / 2; h.rotation.x = (k - 1.5) * 0.12; h.position.set(-0.1 + lvl * 0.06, y, z); g.add(h);
      const drv = new T.Mesh(new T.BoxGeometry(0.16, 0.14, 0.14), metal); drv.position.set(0.25 + lvl * 0.06, y, z); g.add(drv);
    }
    g.visible = false; return g;
  }
  function makeGen(ref, e) {
    const { body, sp, inner } = ref, x = (sp.door[0] + sp.door[1]) / 2 + 0.2, zSide = -(body.HW * body.plan(x) + 0.04), g = new T.Group(); inner.add(g);
    const pipe = new T.Mesh(new T.CylinderGeometry(0.035, 0.04, 0.9, 6), P.mat(e, { color: 0x8a8a96, envMap: ENV, envAmt: 0.8 }));
    pipe.position.set(x, body.belt(x) + 0.4, zSide); g.add(pipe);
    const capM = new T.Mesh(new T.CylinderGeometry(0.06, 0.04, 0.06, 6), P.mat(e, { color: 0x18161c })); capM.position.set(x, body.belt(x) + 0.87, zSide); g.add(capM);
    const smoke = A.halo(0x6a6a7a, 0.7, 0.55); smoke.material.blending = T.NormalBlending; smoke.position.set(x, body.belt(x) + 1.1, zSide); g.add(smoke);
    g.userData.smoke = smoke; g.userData.y0 = smoke.position.y; g.visible = false; return g;
  }

  // A car "slot" in a scene: stays put while the model inside it is swapped.
  function slot(e, cfg) {
    const root = new T.Group(), tilt = new T.Group(), holder = new T.Group();
    holder.rotation.y = Math.PI / 2; root.add(tilt); tilt.add(holder);
    const paint = P.mat(e, { color: cfg.paint, envMap: ENV, envAmt: 0.42, spec: 0.7 });
    const shadow = new T.Mesh(A.plane(1, 1, 1, 1), P.mat(e, { map: shadowTex, lit: false, transparent: true, color: 0xffffff, boost: 1 }));
    shadow.position.y = 0.015; shadow.renderOrder = 1; root.add(shadow);
    const glowMat = P.mat(e, { map: A.TX.halo, color: cfg.glow ?? 0xff3fb4, lit: false, additive: true, boost: 1.5 });
    const glow = new T.Mesh(A.plane(1, 1, 1, 1), glowMat); glow.position.y = 0.03; glow.renderOrder = 2; root.add(glow);
    const light = { pos: new T.Vector3(), color: new T.Color(cfg.glow ?? 0xff3fb4), range: 5, intensity: 0.9 };
    const cache = {}; let model = null;
    const gear = { wall: null, roof: false, gen: false, pipe: false, open: 0 }; let wallMat = null;
    // the backfire flame out of the model's tailpipe: a hot core, an orange lick and a blue edge
    const flame = new T.Group(), fBlue = A.halo(0x3a5cff, 1, 0.45), fOrange = A.halo(0xff5a10, 1, 0.9), fCore = A.halo(0xffd890, 1, 0.9);
    for (const f of [fBlue, fOrange, fCore]) f.renderOrder = 3; // after the shadow + underglow planes, or they paint over it
    flame.add(fBlue, fOrange, fCore); flame.visible = false; tilt.add(flame);
    const applyGear = () => {
      if (!model) return; const ref = model.ref, G = ref.gear, open = gear.wall !== null && gear.open > 0.002;
      if (gear.roof && !G.horns) G.horns = makeHorns(ref, e);
      if (gear.gen && !G.gen) G.gen = makeGen(ref, e);
      if (G.horns) G.horns.visible = gear.roof; if (G.gen) G.gen.visible = gear.gen;
      if (open && !G.lid) G.lid = makeLid(ref, e, paint);
      if (open && wallMat && !G['tub' + gear.wall]) G['tub' + gear.wall] = makeTub(ref, e, gear.wall, wallMat);
      ref.bodyMesh.geometry = open ? ref.body.geoOpen : ref.body.geo; ref.rd.visible = !open;
      if (G.lid) { G.lid.visible = open; G.lid.rotation.z = -1.55 * gear.open; }
      for (const w of [0, 1, 2]) if (G['tub' + w]) G['tub' + w].visible = open && gear.wall === w;
      // the straight pipe: a fatter, longer chrome tip. The flame sits just past the tip's open end (its local +y points back)
      ref.ex.scale.set(gear.pipe ? 1.45 : 1, gear.pipe ? 1.5 : 1, gear.pipe ? 1.45 : 1);
      root.updateMatrixWorld(true); flame.position.copy(tilt.worldToLocal(ref.ex.localToWorld(new T.Vector3(0, 0.2, 0))));
    };
    const style = { rims: false, candy: false, chrome: false };
    let wireTex = null, under = null;
    const applyStyle = () => {
      if (!model) return; const G = model.ref.gear;
      if (style.rims && !G.wire) {
        if (!wireTex) wireTex = P.tex(A.cv(64, 64, (g) => {
          g.clearRect(0, 0, 64, 64); g.fillStyle = '#f4f2ec'; g.beginPath(); g.arc(32, 32, 31, 0, 7); g.fill();             // whitewall
          g.fillStyle = '#17151b'; g.beginPath(); g.arc(32, 32, 26, 0, 7); g.fill();
          g.fillStyle = '#d8a830'; g.beginPath(); g.arc(32, 32, 21, 0, 7); g.fill();                                     // the gold lip
          g.strokeStyle = '#fff0b0'; g.lineWidth = 0.7; for (let k = 0; k < 36; k++) { const a = (k / 36) * Math.PI * 2, b = a + 0.5; g.beginPath(); g.moveTo(32 + Math.cos(a) * 4, 32 + Math.sin(a) * 4); g.lineTo(32 + Math.cos(b) * 20, 32 + Math.sin(b) * 20); g.stroke(); }
          g.fillStyle = '#f2c440'; g.beginPath(); g.arc(32, 32, 5, 0, 7); g.fill(); g.fillStyle = '#8a6a1a'; for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; g.fillRect(32 + Math.cos(a) * 6 - 1, 32 + Math.sin(a) * 6 - 1, 3, 3); } // knock-off
        }), { clamp: true });
        const m = P.mat(e, { map: wireTex, alphaTest: 0.5, envMap: ENV, envAmt: 0.6, spec: 1 });
        G.wire = model.wheels.map((wg) => { const sgn = Math.sign(wg.position.z) || 1, R = model.R, d = new T.Mesh(new T.CircleGeometry(R * 1.0, 20), m); d.position.z = sgn * 0.11; if (sgn < 0) d.rotation.y = Math.PI; wg.add(d); return d; });
      }
      if (G.wire) G.wire.forEach((d) => (d.visible = style.rims));
      paint.uniforms.uEnvAmt.value = style.candy ? 0.95 : 0.42; paint.uniforms.uSpec.value = style.candy ? 1.2 : 0.7;
      if (style.chrome && !under) { under = new T.Mesh(new T.BoxGeometry(1.2, 0.06, 3.0), P.mat(e, { color: 0xe8e8f0, envMap: ENV, envAmt: 1, spec: 1 })); under.position.y = 0.2; tilt.add(under); }
      if (under) under.visible = style.chrome;
    };
    const s = {
      root, tilt, light, glow, wheels: [], id: null,
      setModel(id) {
        if (model) holder.remove(model.g);
        const key = id + '|' + plate; s.id = id;
        model = cache[key] || (cache[key] = buildModel(e, id, paint));
        holder.add(model.g); s.wheels = model.wheels; applyGear(); applyStyle();
        const sp = SPECS[id]; glow.scale.set(sp.W + 1.5, 1, sp.L + 1.7); shadow.scale.set(sp.W + 0.5, 1, sp.L + 0.6);
      },
      setPaint(c) { paint.uniforms.uColor.value.set(c); },
      setGlow(c) {
        const on = c !== null; glow.visible = on;
        if (on) { glowMat.uniforms.uColor.value.set(c); light.color.set(c); }
        light.intensity = on ? 0.9 : 0;
      },
      spin(d) { for (const w of s.wheels) w.rotation.z -= d / model.R; },
      steer(a) { if (model) { model.wheels[2].rotation.y = a; model.wheels[3].rotation.y = a; } },
      refresh() { if (s.id) s.setModel(s.id); },
      // what's installed: wall = trunk build size (0 box, 1 rear-seat delete, 2 full hatch) or null, roof horns, generator
      setGear(o) { Object.assign(gear, o); applyGear(); },
      setOpen(a) { if (Math.abs(a - gear.open) > 1e-4) { gear.open = a; applyGear(); } },
      // the sub wall textures (canvases redrawn by the trunk code)
      setWall(map, emap) { if (!wallMat) wallMat = P.mat(e, { map, emap, emBoost: 2.6 }); else { wallMat.uniforms.map.value = map; wallMat.uniforms.emap.value = emap; } applyGear(); },
      // backfire flame, k 0..1 (0 = out); it flickers on its own
      flame(k) {
        flame.visible = k > 0.03; if (!flame.visible) return;
        const f = k * (0.75 + Math.random() * 0.5);
        fBlue.scale.setScalar(1.6 * f + 0.15); fOrange.scale.setScalar(1.35 * f + 0.1); fCore.scale.setScalar(0.42 * f + 0.04);
        fCore.position.set(0, 0.05, 0.1 * f); fOrange.position.set(0, 0.2 * f, 0.18 * f); fBlue.position.set(0, 0.3 * f, 0.26 * f); fBlue.material.opacity = 0.45 * Math.min(1, k * 1.5);
      },
      smoke(t) { const gg = model?.ref.gear.gen; if (gg?.visible) { const sm = gg.userData.smoke, k = (t * 1.3) % 1; sm.position.y = gg.userData.y0 + k * 0.8; sm.material.opacity = 0.55 * (1 - k); sm.scale.setScalar(0.5 + k * 1.2); } },
      sync() { root.updateMatrixWorld(); light.pos.set(0, 0.12, 0).applyMatrix4(root.matrixWorld); },
      // arc 2's style parts: gold wire wheels with whitewalls, candy paint (deep gloss), a chrome undercarriage
      setStyle(o) { Object.assign(style, o); applyStyle(); },
    };
    s.setModel(cfg.model); s.setGlow(cfg.glow);
    return s;
  }

  Object.assign(CARS, { SPECS, ORDER, slot, ENV, getShared, setPlate });
  return CARS;
}
