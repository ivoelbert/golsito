/* hud.js — in-game HUD: rotating minimap (shaded relief of the real terrain + streets), speed/gear,
   SPL meter (real level of the car stereo), cash, clock, place names, toasts. */
import { H, NX, NZ, CELL, roads, roadAt, districtAt } from '../world/terrain.js';
import { MAP, PLAZA, STRIP, MIRADOR, FARO, SHOP, DISTRICT_NAMES } from '../world/plan.js';

const SCALE = 0.5; // minimap px per meter
const TINT = { sea: [24, 34, 96], beach: [150, 120, 100], port: [70, 70, 84], barrio: [120, 60, 90], downtown: [62, 48, 88], seafront: [74, 54, 96], hills: [40, 66, 44], headland: [56, 70, 46] };

function drawMap() {
  const W = Math.round((MAP.x1 - MAP.x0) * SCALE), Hh = Math.round((MAP.z1 - MAP.z0) * SCALE), c = document.createElement('canvas'); c.width = W; c.height = Hh;
  const g = c.getContext('2d'), img = g.createImageData(W, Hh), X = (x) => (x - MAP.x0) * SCALE, Z = (z) => (z - MAP.z0) * SCALE;
  for (let py = 0; py < Hh; py++) for (let px = 0; px < W; px++) {
    const i = Math.min(NX - 2, Math.round(px / SCALE / CELL)), j = Math.min(NZ - 2, Math.round(py / SCALE / CELL)), k = j * NX + i;
    const h = H[k], shade = Math.max(0.55, Math.min(1.45, 1 - ((H[k + 1] - H[k]) + (H[k + NX] - H[k])) * 0.35));
    const d = h < 0 ? 'sea' : districtAt(MAP.x0 + px / SCALE, MAP.z0 + py / SCALE), t = TINT[d] || TINT.downtown, lift = h < 0 ? 1 : 0.85 + Math.min(h, 60) / 120;
    const o = (py * W + px) * 4; img.data[o] = t[0] * shade * lift; img.data[o + 1] = t[1] * shade * lift; img.data[o + 2] = t[2] * shade * lift; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const r of roads) {
    g.strokeStyle = r.kind === 'hill' ? '#e8d8b0' : r.kind === 'narrow' ? '#b8a8c8' : '#e4d8f0'; g.lineWidth = Math.max(2.5, r.half * 2 * SCALE);
    g.beginPath(); r.pts.forEach((p, i) => (i ? g.lineTo(X(p.x), Z(p.z)) : g.moveTo(X(p.x), Z(p.z)))); g.stroke();
  }
  g.fillStyle = '#e4d8f0'; g.beginPath(); g.arc(X(PLAZA.x), Z(PLAZA.z), PLAZA.r * SCALE, 0, 7); g.fill();
  g.fillStyle = '#3aa0a0'; g.beginPath(); g.arc(X(PLAZA.x), Z(PLAZA.z), PLAZA.island * SCALE, 0, 7); g.fill();
  g.fillStyle = '#ff4fa3'; g.fillRect(X(STRIP.x - 6), Z(STRIP.z0), 12 * SCALE, (STRIP.z1 - STRIP.z0) * SCALE);
  return { c, X, Z };
}

export class HUD {
  constructor(root) {
    this.root = root; this.map = drawMap();
    root.innerHTML = `
      <div class="mm"><canvas width="160" height="160"></canvas><span class="mm-n">N</span></div>
      <div class="tr"><div class="clock">21:47</div><div class="cash">$000500</div></div>
      <div class="spl"><div class="lab">SPL · STOCK STEREO</div><div class="db">0.0 dB</div><div class="bars">${'<i></i>'.repeat(16)}</div></div>
      <div class="spd"><div class="n">0</div><div class="u">KM/H · <b class="gear">N</b></div></div>
      <div class="street"></div>
      <div class="toast"></div>`;
    this.mm = root.querySelector('.mm canvas').getContext('2d');
    this.el = { n: root.querySelector('.spd .n'), gear: root.querySelector('.gear'), db: root.querySelector('.db'), bars: [...root.querySelectorAll('.bars i')],
      clock: root.querySelector('.clock'), cash: root.querySelector('.cash'), street: root.querySelector('.street'), toast: root.querySelector('.toast'), north: root.querySelector('.mm-n') };
    this.minutes = 21 * 60 + 47; this.lastStreet = ''; this.toastT = 0; this.streetT = 0; this.cash = 500;
  }
  toast(text, secs = 2.2) { this.el.toast.textContent = text; this.el.toast.classList.add('on'); this.toastT = secs; }
  streetAt(x, z) {
    if (Math.hypot(x - PLAZA.x, z - PLAZA.z) < PLAZA.r + 6) return 'Plaza de la Fuente';
    if (Math.abs(x - STRIP.x) < 12 && z > STRIP.z0 && z < STRIP.z1) return 'Pasaje Neón';
    if (Math.hypot(x - MIRADOR.x, z - MIRADOR.z) < 40) return 'El Mirador';
    if (Math.hypot(x - FARO.x, z - FARO.z) < 40) return 'El Faro';
    const { road, edge } = roadAt(x, z);
    if (road && edge < 3) return road.name;
    const d = districtAt(x, z); return d === 'sea' ? '' : DISTRICT_NAMES[d] || '';
  }
  // db: the stereo's loudness (game dB), already including a little live wobble
  update(dt, v, db) {
    const kmh = Math.round(Math.abs(v.vLong) * 3.6);
    this.el.n.textContent = kmh; this.el.gear.textContent = v.reverse ? 'R' : kmh < 2 ? 'N' : v.gear + (['', 'ST', 'ND', 'RD', 'TH', 'TH'][v.gear] || '');
    this.el.db.textContent = (db > 0 ? db : 0).toFixed(1) + ' dB';
    const fill = Math.max(0, Math.min(1, (db - 95) / 45));
    this.el.bars.forEach((b, i) => { const on = i / 16 < fill; b.className = on ? (i >= 13 ? 'clip' : i >= 10 ? 'hot' : 'on') : ''; });
    this.minutes += dt; const m = Math.floor(this.minutes) % 1440;
    this.el.clock.textContent = String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
    this.el.cash.textContent = '$' + String(this.cash).padStart(6, '0');
    const st = this.streetAt(v.x, v.z);
    if (st && st !== this.lastStreet) { this.lastStreet = st; this.el.street.textContent = st; this.el.street.classList.add('on'); this.streetT = 3; }
    if ((this.streetT -= dt) < 0) this.el.street.classList.remove('on');
    if ((this.toastT -= dt) < 0) this.el.toast.classList.remove('on');
    const g = this.mm, { c, X, Z } = this.map;
    g.save(); g.fillStyle = '#100a1c'; g.fillRect(0, 0, 160, 160);
    g.translate(80, 80); g.rotate(v.heading); g.drawImage(c, -X(v.x), -Z(v.z));
    for (const [p, col] of [[SHOP, '#2de2e6'], [MIRADOR, '#ff4fa3'], [FARO, '#ffd23a']]) { g.fillStyle = col; g.beginPath(); g.arc(X(p.x) - X(v.x), Z(p.z) - Z(v.z), 4, 0, 7); g.fill(); }
    g.restore();
    g.fillStyle = '#ff4fa3'; g.beginPath(); g.moveTo(80, 71); g.lineTo(86, 87); g.lineTo(80, 83); g.lineTo(74, 87); g.closePath(); g.fill();
    const nx = 80 + Math.sin(v.heading) * 66, ny = 80 - Math.cos(v.heading) * 66;
    this.el.north.style.transform = `translate(${nx - 80}px, ${ny - 80}px)`;
  }
}
