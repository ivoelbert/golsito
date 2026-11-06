/* trunk.js — the trunk grid editor (Diablo-style inventory) + the drawing code for parts.
   The same drawing paints the wall of subs you see on the car when the trunk is open. */
import { PARTS, trunkSize, shapeOf, fits, power, sellPrice } from '../game/parts.js';
import { fmtW, money } from '../game/loud.js';

/* ---------- drawing ---------- */
// one part in a px rect. em = draw only what glows (for the emissive texture), on black
export function drawPart(g, id, x, y, w, h, o = {}) {
  const p = PARTS[id], em = !!o.em, glow = o.glow || '#ff4fa3', m = Math.max(1, Math.min(w, h) * 0.06);
  x += m; y += m; w -= m * 2; h -= m * 2;
  const rr = (x0, y0, ww, hh, r) => { g.beginPath(); g.roundRect(x0, y0, ww, hh, r); };
  if (p.kind === 'sub') {
    const cx = x + w / 2, cy = y + h / 2, R = Math.min(w, h) * 0.46;
    if (!em) {
      g.fillStyle = '#17131d'; rr(x, y, w, h, R * 0.12); g.fill();
      g.fillStyle = '#c8cad6'; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();                   // chrome trim ring
      g.fillStyle = '#26222c'; g.beginPath(); g.arc(cx, cy, R * 0.9, 0, 7); g.fill();             // surround
      const cone = g.createRadialGradient(cx - R * 0.2, cy - R * 0.25, R * 0.05, cx, cy, R * 0.78);
      cone.addColorStop(0, '#5a5664'); cone.addColorStop(1, '#0c0a10'); g.fillStyle = cone; g.beginPath(); g.arc(cx, cy, R * 0.76, 0, 7); g.fill();
      g.fillStyle = '#3a3644'; g.beginPath(); g.arc(cx, cy, R * 0.26, 0, 7); g.fill();            // dust cap
      g.fillStyle = '#d8dae4'; g.font = `${Math.max(7, R * 0.2)}px "Russo One", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(p.short.split(' ')[0], cx, cy + R * 0.52);
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; g.fillStyle = '#7a7c88'; g.beginPath(); g.arc(cx + Math.cos(a) * R * 0.95, cy + Math.sin(a) * R * 0.95, R * 0.035, 0, 7); g.fill(); }
    } else { g.strokeStyle = glow; g.lineWidth = Math.max(2, R * 0.08); g.beginPath(); g.arc(cx, cy, R * 1.0, 0, 7); g.stroke(); g.lineWidth = Math.max(1, R * 0.03); g.beginPath(); g.arc(cx, cy, R * 0.28, 0, 7); g.stroke(); }
  } else if (p.kind === 'amp') {
    const vert = h > w;
    if (!em) {
      const gr = vert ? g.createLinearGradient(x, 0, x + w, 0) : g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#4a4c58'); gr.addColorStop(0.5, '#2a2c34'); gr.addColorStop(1, '#16161c');
      g.fillStyle = gr; rr(x, y, w, h, 3); g.fill(); g.strokeStyle = '#0a0a0e'; g.lineWidth = 1;
      const n = Math.floor((vert ? h : w) / 5);
      for (let k = 1; k < n; k++) { g.beginPath(); if (vert) { g.moveTo(x + 2, y + k * 5); g.lineTo(x + w - 2, y + k * 5); } else { g.moveTo(x + k * 5, y + 2); g.lineTo(x + k * 5, y + h - 2); } g.stroke(); }
      g.fillStyle = p.shop === 'pirata' ? '#9bff6a' : '#e8e8f0'; g.font = `${Math.max(7, Math.min(w, h) * 0.32)}px "Russo One", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      if (!o.bare) { g.save(); g.translate(x + w / 2, y + h / 2); if (vert) g.rotate(-Math.PI / 2); g.fillText(p.short.replace(' amp', '').toUpperCase(), 0, 0); g.restore(); } // (the editor's chip says it)
    }
    g.fillStyle = p.shop === 'pirata' ? '#9bff6a' : '#3a8aff'; g.beginPath(); g.arc(x + (vert ? w / 2 : w - 6), y + (vert ? 6 : h / 2), Math.max(1.5, Math.min(w, h) * 0.08), 0, 7); g.fill();
  } else if (p.kind === 'bat' || p.kind === 'lith') {
    if (!em) {
      g.fillStyle = id === 'agm' ? '#b81c24' : p.kind === 'lith' ? '#2a4a6a' : '#2a2a30'; rr(x, y + h * 0.1, w, h * 0.9, 3); g.fill();
      g.fillStyle = id === 'bat100' ? '#ffd23a' : '#e8e8f0'; g.fillRect(x + w * 0.12, y + h * 0.42, w * 0.76, h * 0.16);
      g.fillStyle = '#c8242c'; g.fillRect(x + w * 0.12, y, w * 0.2, h * 0.12); g.fillStyle = '#18161c'; g.fillRect(x + w * 0.68, y, w * 0.2, h * 0.12);
      g.fillStyle = '#18161c'; g.font = `${Math.max(7, w * 0.22)}px "Russo One", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(p.kind === 'lith' ? 'Li' : id === 'agm' ? 'AGM' : '100', x + w / 2, y + h * 0.5);
    } else if (p.kind === 'lith') { g.fillStyle = '#3ad8ff'; for (let k = 0; k < 4; k++) g.fillRect(x + w * 0.2 + k * w * 0.16, y + h * 0.75, w * 0.1, h * 0.06); }
  } else if (p.kind === 'cap') {
    if (!em) { g.fillStyle = '#c8cad6'; rr(x + w * 0.2, y + h * 0.05, w * 0.6, h * 0.9, w * 0.2); g.fill(); g.fillStyle = '#101018'; g.fillRect(x + w * 0.28, y + h * 0.2, w * 0.44, h * 0.22); }
    g.fillStyle = '#3ad8ff'; g.font = `${Math.max(6, w * 0.18)}px monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('14.4', x + w / 2, y + h * 0.31);
  }
}
// the whole trunk wall: carpet + every placed part
export function drawWall(g, b, W, H, o = {}) {
  const S = trunkSize(b), em = !!o.em;
  g.fillStyle = em ? '#000' : '#1c1822'; g.fillRect(0, 0, W, H);
  if (!em) { for (let i = 0; i < 400; i++) { g.fillStyle = Math.random() < 0.5 ? '#231e2a' : '#16121a'; g.fillRect(Math.random() * W, Math.random() * H, 2, 2); } }
  if (!S.w) return;
  const cw = W / S.w, ch = H / S.h;
  for (const it of b.grid) { const s = shapeOf(it.id, it.r); drawPart(g, it.id, it.x * cw, it.y * ch, s.w * cw, s.h * ch, o); }
  if (em) { g.strokeStyle = o.glow || '#ff4fa3'; g.lineWidth = 4; g.strokeRect(2, 2, W - 4, H - 4); }
}
const icon = (id, r, cell) => { const s = shapeOf(id, r), c = document.createElement('canvas'); c.width = s.w * cell * 2; c.height = s.h * cell * 2; drawPart(c.getContext('2d'), id, 0, 0, c.width, c.height, { bare: true }); return c; };

/* ---------- the editor ---------- */
// which of the three numbers a part adds to (the bars below the grid wear the same colors)
export const catOf = (id) => ({ sub: 'subs', amp: 'amps' }[PARTS[id].kind] || 'elec');
export const chip = (id, narrow) => { const p = PARTS[id], c = catOf(id), v = fmtW(p.subs || p.amps || p.elec || 0); return `<i class="te-chip ${c}">${narrow ? v : `${{ subs: 'SUB', amps: 'AMP', elec: 'PWR' }[c]} ${v}`}</i>`; }; // narrow: one cell wide, just the number

export function trunkEditor(host, b, { onChange, onSell, fresh = [] }) {
  const el = document.createElement('div'); el.className = 'trunk-ed'; host.appendChild(el);
  let drag = null, pend = null, isNew = []; // isNew[i]: bag item i was just bought (fresh holds their ids)
  function render() {
    const S = trunkSize(b);
    if (!S.w) { el.innerHTML = `<div class="te-empty"><b>No trunk build yet.</b><p>Chapa y Bajo (Barrio Color, the pink dot) builds your trunk. Then subs, amps and batteries go in here.</p></div>`; return; }
    // cells as big as the space allows (the bag column needs ~260 px; the meters and the totals ~90 px under the grid)
    const room = (n, d) => (n > 0 ? n : d), cell = Math.floor(Math.max(30, Math.min(64, (room(host.clientWidth, 720) - 270) / S.w, (room(host.clientHeight, 420) - 150) / S.h)));
    const pw = power(b), mx = Math.max(pw.subs, pw.amps, pw.elec, 1);
    const bar = (k, label, v) => `<div class="te-bar ${k} ${pw.limit === k ? 'lim' : ''}"><span><i class="sw"></i>${label}</span><i class="track"><u style="width:${Math.round((v / mx) * 100)}%"></u></i><b>${fmtW(v)}</b></div>`;
    el.innerHTML = `
      <div class="te-left" style="width:${S.w * cell}px">
        <div class="te-grid" style="width:${S.w * cell}px;height:${S.h * cell}px;--cell:${cell}px"></div>
        <div class="te-bars">${bar('subs', 'SUBS', pw.subs)}${bar('amps', 'AMPS', pw.amps)}${bar('elec', 'ELECTRICS', pw.elec)}</div>
        <div class="te-out">Trunk puts out <b>${fmtW(pw.trunk)}</b>${pw.limit ? ` · held back by <em>${{ subs: 'the subs', amps: 'the amps', elec: 'the electrics' }[pw.limit]}</em>` : ''} · trunk open: <b>${fmtW(pw.trunk * 2)}</b></div>
        ${pw.overdraw ? '<div class="te-warn">Your amps want more juice than the electrics give. Expect flickering headlights.</div>' : ''}
      </div>
      <div class="te-right">
        <div class="te-bagzone ${b.bag.length ? '' : 'empty'}">
          <div class="te-h">Bag <small>bought, not in the trunk (not playing)</small></div>
          <div class="te-bag"></div>
          <div class="te-drop">Drop parts here to take them out of the trunk</div>
        </div>
        <p class="te-help">Drag parts around · <kbd>R</kbd> or right-click while dragging to rotate</p>
      </div>`;
    const grid = el.querySelector('.te-grid'), bag = el.querySelector('.te-bag');
    b.grid.forEach((it, i) => {
      const s = shapeOf(it.id, it.r), d = document.createElement('div'); d.className = 'te-item ' + catOf(it.id); d.title = PARTS[it.id].name + ' · ' + PARTS[it.id].short;
      Object.assign(d.style, { left: it.x * cell + 'px', top: it.y * cell + 'px', width: s.w * cell + 'px', height: s.h * cell + 'px' });
      d.appendChild(icon(it.id, it.r, cell)); d.insertAdjacentHTML('beforeend', chip(it.id, s.w === 1)); grid.appendChild(d);
      d.addEventListener('pointerdown', (e) => start(e, { id: it.id, r: it.r, from: 'grid', i }, cell));
    });
    const left = {}; fresh.forEach((id) => (left[id] = (left[id] || 0) + 1));
    isNew = b.bag.map((id) => (left[id] > 0 ? (left[id]--, true) : false));
    b.bag.forEach((id, i) => {
      const row = document.createElement('div'); row.className = 'te-bagitem' + (isNew[i] ? ' new' : ''); row.title = 'Drag it into the trunk';
      row.innerHTML = `<span class="te-ic"></span><span class="te-nm">${PARTS[id].short} ${chip(id)}${isNew[i] ? ' <b class="te-new">NEW</b>' : ''}<small>${PARTS[id].w}×${PARTS[id].h}</small></span><button class="small">Sell ${money(sellPrice(id))}</button>`;
      row.querySelector('.te-ic').appendChild(icon(id, 0, 14)); bag.appendChild(row);
      // the whole row is the handle: drag it into the trunk, or just click it to auto-place
      row.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || e.target.closest('button')) return; e.preventDefault();
        pend = { x: e.clientX, y: e.clientY, id, i, cell }; addEventListener('pointermove', pendMove); addEventListener('pointerup', pendUp);
      });
      row.querySelector('button').addEventListener('click', () => { onSell(sellPrice(id), id); leaveBag(i); changed(); });
    });
  }
  function pendMove(e) {
    if (!pend || Math.hypot(e.clientX - pend.x, e.clientY - pend.y) < 5) return;
    const p = pend; pendDone(); start(e, { id: p.id, r: 0, from: 'bag', i: p.i }, p.cell, true);
  }
  function pendUp() { if (!pend) return; pendDone(); flashMsg('Drag it into the trunk'); } // a plain click: no auto-placing, you fit it in
  // bag item i leaves the bag (into the trunk, or sold): it's not new anymore
  function leaveBag(i) { const id = b.bag.splice(i, 1)[0]; if (isNew[i]) { const k = fresh.indexOf(id); if (k >= 0) fresh.splice(k, 1); } }
  function pendDone() { pend = null; removeEventListener('pointermove', pendMove); removeEventListener('pointerup', pendUp); }
  const changed = () => { render(); onChange(); };
  function flashMsg(t) { const m = document.createElement('div'); m.className = 'te-flash'; m.textContent = t; el.appendChild(m); setTimeout(() => m.remove(), 1800); }

  function start(e, d, cell, already) {
    if (!already && e.button !== 0) return; e.preventDefault();
    const ghost = document.createElement('div'); ghost.className = 'te-ghost'; document.body.appendChild(ghost);
    const hint = document.createElement('div'); hint.className = 'te-hint'; el.querySelector('.te-grid').appendChild(hint);
    drag = { ...d, ghost, hint, cell, x: e.clientX, y: e.clientY };
    const drawGhost = () => { const s = shapeOf(drag.id, drag.r); ghost.innerHTML = ''; ghost.appendChild(icon(drag.id, drag.r, cell)); Object.assign(ghost.style, { width: s.w * cell + 'px', height: s.h * cell + 'px' }); };
    drag.drawGhost = drawGhost; drawGhost(); move(e);
    if (d.from === 'grid') el.querySelector('.te-bagzone').classList.add('armed'); // it can go out to the bag
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('keydown', key); addEventListener('contextmenu', ctx);
  }
  function target() {
    const grid = el.querySelector('.te-grid'), R = grid.getBoundingClientRect(), s = shapeOf(drag.id, drag.r);
    const x = Math.round((drag.x - R.left) / drag.cell - s.w / 2), y = Math.round((drag.y - R.top) / drag.cell - s.h / 2);
    const over = drag.x > R.left - drag.cell && drag.x < R.right + drag.cell && drag.y > R.top - drag.cell && drag.y < R.bottom + drag.cell;
    return { x, y, over, ok: over && fits(b, drag.id, x, y, drag.r, drag.from === 'grid' ? drag.i : -1), s };
  }
  function move(e) {
    if (!drag) return; drag.x = e.clientX; drag.y = e.clientY;
    const s = shapeOf(drag.id, drag.r); Object.assign(drag.ghost.style, { left: drag.x - (s.w * drag.cell) / 2 + 'px', top: drag.y - (s.h * drag.cell) / 2 + 'px' });
    const t = target();
    Object.assign(drag.hint.style, { display: t.over ? 'block' : 'none', left: t.x * drag.cell + 'px', top: t.y * drag.cell + 'px', width: t.s.w * drag.cell + 'px', height: t.s.h * drag.cell + 'px' });
    drag.hint.classList.toggle('bad', !t.ok);
    if (drag.from === 'grid') el.querySelector('.te-bagzone').classList.toggle('hot', !t.over);
  }
  function rotate() { if (!drag || PARTS[drag.id].w === PARTS[drag.id].h) return; drag.r = drag.r ? 0 : 1; drag.drawGhost(); move({ clientX: drag.x, clientY: drag.y }); }
  function key(e) { if (e.code === 'KeyR') { e.preventDefault(); rotate(); } if (e.code === 'Escape') { e.stopPropagation(); finish(false); } }
  function ctx(e) { e.preventDefault(); rotate(); }
  function up(e) { if (e.button === 2) return; finish(true); }
  function finish(apply) {
    if (!drag) return; const d = drag; drag = null;
    removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('keydown', key); setTimeout(() => removeEventListener('contextmenu', ctx), 0);
    d.ghost.remove(); d.hint.remove();
    if (!apply) return render();
    const t = (drag = d, target()); drag = null;
    if (t.ok) {
      if (d.from === 'grid') Object.assign(b.grid[d.i], { x: t.x, y: t.y, r: d.r }); else { leaveBag(d.i); b.grid.push({ id: d.id, x: t.x, y: t.y, r: d.r }); }
      return changed();
    }
    if (!t.over && d.from === 'grid') { b.grid.splice(d.i, 1); b.bag.push(d.id); return changed(); } // dropped outside the grid (the bag lights up): take it out
    if (t.over) flashMsg('Doesn\'t fit there.');
    render();
  }
  render();
  return { el, refresh: render, destroy() { pendDone(); finish(false); el.remove(); } };
}
