/* hud.js — in-game HUD: rotating minimap (shaded relief of the real terrain + streets), speed/gear,
   SPL meter (real level of the car stereo), cash, clock, place names, toasts. */
import { toWatts, fmtW } from '../game/loud.js';
import { H, NX, NZ, CELL, roads, roadAt, districtAt } from '../world/terrain.js';
import { MAP, PLAZA, STRIP, MIRADOR, FARO, DISTRICT_NAMES } from '../world/plan.js';
import { money } from '../game/loud.js';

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
  constructor(root, sites = []) {
    this.root = root; this.map = drawMap(); this.sites = sites;
    root.innerHTML = `
      <div class="mm"><canvas width="160" height="160"></canvas><span class="mm-n">N</span></div>
      <div class="tr"><div class="clock">21:47</div><div class="cash">$00000000</div><div class="goal"></div></div>
      <div class="spl"><div class="lab">POWER · STOCK STEREO</div><div class="pow">0 W</div><div class="row"><div class="bars">${'<i></i>'.repeat(16)}</div><span class="sdb">0.0 dB</span></div></div>
      <div class="spd"><div class="n">0</div><div class="u">KM/H · <b class="gear">N</b></div></div>
      <div class="street"></div>
      <div class="toast"></div>
      <div class="prompt"></div>
      <div class="hold"><span></span><div class="track"><i></i></div></div>
      <div class="fbar"><b></b><div class="track"><i></i></div><span></span></div>`;
    this.mm = root.querySelector('.mm canvas').getContext('2d');
    this.el = { n: root.querySelector('.spd .n'), gear: root.querySelector('.gear'), pow: root.querySelector('.pow'), sdb: root.querySelector('.sdb'), bars: [...root.querySelectorAll('.bars i')],
      clock: root.querySelector('.clock'), cash: root.querySelector('.cash'), street: root.querySelector('.street'), toast: root.querySelector('.toast'), north: root.querySelector('.mm-n'),
      goal: root.querySelector('.goal'), prompt: root.querySelector('.prompt'), hold: root.querySelector('.hold'), lab: root.querySelector('.spl .lab'), fbar: root.querySelector('.fbar') };
    this.minutes = 21 * 60 + 47; this.lastStreet = ''; this.toastT = 0; this.streetT = 0; this.cash = 0; this.promptOn = null;
    this.marks = []; // extra minimap dots: { x, z, color, big } (the crowds left in the mission, the antenna)
  }
  // the cash shows right away (shops pause the game loop, but you watch it drop as you buy)
  get cash() { return this._cash; }
  set cash(v) { this._cash = v; if (this.el) { const s = '$' + String(Math.round(v)).padStart(8, '0'); if (this.el.cash.textContent !== s) this.el.cash.textContent = s; } }
  // "NEXT ▸ 6×9 rear deck · $400 · Woofer King" under the cash (or { html } for the mission / finale lines)
  setGoal(ng) {
    let html;
    if (ng && ng.html) html = ng.html;
    else if (!ng) html = 'Loudest car in the city ✓';
    else if (ng.fix) html = 'NEXT ▸ <b>fit it all in the trunk</b> · 2× 21" + 2× 40 kW (Esc → Trunk layout)';
    else {
      const can = this.cash >= ng.p.price;
      html = `NEXT ▸ <b>${ng.again ? 'a 2nd ' : ''}${ng.p.short}</b> · ${money(ng.p.price)} · <span style="color:${ng.shop.color}">${ng.shop.name}</span>${can ? ' <b style="color:var(--lime)">✓ you can afford it</b>' : ''}`;
    }
    if (html !== this.goalHTML) { this.goalHTML = html; this.el.goal.innerHTML = html; }
  }
  // the big bar at the top (the finale): p 0..1, or null to hide it
  setBigBar(p, label, sub, maxed) {
    const f = this.el.fbar; f.classList.toggle('on', p != null); if (p == null) return;
    f.classList.toggle('maxed', !!maxed);
    if (f.dataset.label !== label) { f.dataset.label = label; f.querySelector('b').textContent = label; }
    if (f.dataset.sub !== sub) { f.dataset.sub = sub; f.querySelector('span').textContent = sub; }
    f.querySelector('i').style.width = (Math.max(0, Math.min(1, p)) * 100).toFixed(1) + '%';
  }
  setPrompt(html, color) {
    if (html === this.promptOn) return; this.promptOn = html;
    this.el.prompt.classList.toggle('on', !!html); if (html) { this.el.prompt.innerHTML = html; this.el.prompt.style.setProperty('--shop', color || 'var(--cyan)'); }
  }
  // hold R to go back to Ocean Drive: p 0..1 while R is held (null when it isn't); hint = you look stuck, so suggest it
  setHold(p, hint) {
    const el = this.el.hold, mode = p != null ? 'on' : hint ? 'hint' : '';
    if (mode !== this.holdMode) {
      this.holdMode = mode; el.className = 'hold ' + mode;
      if (mode) el.querySelector('span').innerHTML = mode === 'hint' ? 'Stuck? Hold <kbd>R</kbd> to go back to Ocean Drive' : 'Hold <kbd>R</kbd> · back to Ocean Drive';
    }
    if (mode) el.querySelector('i').style.width = ((p || 0) * 100).toFixed(1) + '%'; // (released: the bar fades out as it was)
  }
  setLabel(text) { if (this.el.lab.textContent !== text) this.el.lab.textContent = text; }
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
  // db: the stereo's loudness (game dB), already including a little live wobble. Shown as watts; dB is the small print.
  update(dt, v, db) {
    const kmh = Math.round(Math.abs(v.vLong) * 3.6);
    this.el.n.textContent = kmh; this.el.gear.textContent = v.reverse ? 'R' : kmh < 2 ? 'N' : v.gear + (['', 'ST', 'ND', 'RD', 'TH', 'TH'][v.gear] || '');
    this.el.pow.textContent = fmtW(toWatts(db), 3);
    this.el.sdb.textContent = (db > 0 ? db : 0).toFixed(1) + ' dB';
    const fill = Math.max(0, Math.min(1, (db - 100) / 50)); // log scale: 2 W … 200 kW
    this.el.bars.forEach((b, i) => { const on = i / 16 < fill; b.className = on ? (i >= 13 ? 'clip' : i >= 10 ? 'hot' : 'on') : ''; });
    this.minutes += dt; const m = Math.floor(this.minutes) % 1440;
    this.el.clock.textContent = String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
    const st = this.streetAt(v.x, v.z);
    if (st && st !== this.lastStreet) { this.lastStreet = st; this.el.street.textContent = st; this.el.street.classList.add('on'); this.streetT = 3; }
    if ((this.streetT -= dt) < 0) this.el.street.classList.remove('on');
    if ((this.toastT -= dt) < 0) this.el.toast.classList.remove('on');
    const g = this.mm, { c, X, Z } = this.map;
    g.save(); g.fillStyle = '#100a1c'; g.fillRect(0, 0, 160, 160);
    g.translate(80, 80); g.rotate(v.heading); g.drawImage(c, -X(v.x), -Z(v.z));
    for (const [p, col] of [[MIRADOR, '#b070ff'], [FARO, '#ffffff']]) { g.fillStyle = col; g.beginPath(); g.arc(X(p.x) - X(v.x), Z(p.z) - Z(v.z), 3, 0, 7); g.fill(); }
    const blink = Math.sin(performance.now() / 160) > -0.2;
    for (const m of this.marks) {
      let x = X(m.x) - X(v.x), z = Z(m.z) - Z(v.z), r = m.big ? 6 : 3.5; const L = Math.hypot(x, z);
      if (L > 70) { x *= 70 / L; z *= 70 / L; r *= 0.8; } // off the map: pinned to the edge, pointing the way
      if (!m.big && !blink) continue;
      g.fillStyle = '#000'; g.beginPath(); g.arc(x, z, r + 1.5, 0, 7); g.fill(); g.fillStyle = m.color; g.beginPath(); g.arc(x, z, r, 0, 7); g.fill();
      if (m.big && blink) { g.strokeStyle = m.color; g.lineWidth = 2; g.beginPath(); g.arc(x, z, r + 5, 0, 7); g.stroke(); }
    }
    for (const s of this.sites) { const x = X(s.px) - X(v.x), z = Z(s.pz) - Z(v.z); g.fillStyle = '#000'; g.beginPath(); g.arc(x, z, 6, 0, 7); g.fill(); g.fillStyle = s.shop.color; g.beginPath(); g.arc(x, z, 4.5, 0, 7); g.fill(); g.fillStyle = '#000'; g.fillRect(x - 1.5, z - 1.5, 3, 3); }
    g.restore();
    g.fillStyle = '#ff4fa3'; g.beginPath(); g.moveTo(80, 71); g.lineTo(86, 87); g.lineTo(80, 83); g.lineTo(74, 87); g.closePath(); g.fill();
    const nx = 80 + Math.sin(v.heading) * 66, ny = 80 - Math.cos(v.heading) * 66;
    this.el.north.style.transform = `translate(${nx - 80}px, ${ny - 80}px)`;
  }
}
