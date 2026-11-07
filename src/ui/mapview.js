/* mapview.js — the full map (M): the whole city with district and street names, the shops, landmarks, crowd markers and you.
   Hover shows the world coordinates (x, z), the street and the district under the pointer; a click copies them. */
import { roads, roadAt, districtAt } from '../world/terrain.js';
import { MAP, MAP_DOTS, DISTRICT_NAMES } from '../world/plan.js';

let centers = null; // district label positions (computed once)
function districtCenters() {
  if (centers) return centers;
  const acc = {};
  for (let x = MAP.x0; x < MAP.x1; x += 16) for (let z = MAP.z0; z < MAP.z1; z += 16) {
    const d = districtAt(x, z); if (!DISTRICT_NAMES[d]) continue;
    const a = acc[d] || (acc[d] = { x: 0, z: 0, n: 0 }); a.x += x; a.z += z; a.n++;
  }
  centers = Object.entries(acc).filter(([, a]) => a.n > 20).map(([d, a]) => ({ name: DISTRICT_NAMES[d], x: a.x / a.n, z: a.z / a.n }));
  return centers;
}

export function openMapView({ base, vehicle, sites = [], marks = [], onClose }) {
  const el = document.createElement('div'); el.className = 'screen mapscreen';
  el.innerHTML = `<div class="mv"><canvas></canvas><div class="mv-info"><b>MAP</b><span class="mv-xy">hover the map for coordinates · click to copy them</span><span class="mv-hint"><kbd>M</kbd> / <kbd>Esc</kbd> close</span></div></div>`;
  document.getElementById('ui').appendChild(el);
  const cv = el.querySelector('canvas'), g = cv.getContext('2d'), xy = el.querySelector('.mv-xy');
  const W = MAP.x1 - MAP.x0, H = MAP.z1 - MAP.z0;
  let s = 1, css = 1; // px per meter (canvas, css)

  function draw() {
    const dpr = devicePixelRatio || 1, maxW = innerWidth - 48, maxH = innerHeight - 110;
    let w = maxW, h = (w * H) / W; if (h > maxH) { h = maxH; w = (h * W) / H; }
    cv.style.width = w + 'px'; cv.style.height = h + 'px'; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    s = cv.width / W; css = w / W;
    const X = (x) => (x - MAP.x0) * s, Z = (z) => (z - MAP.z0) * s, f = (px) => Math.max(9, Math.round(px * dpr));
    g.imageSmoothingEnabled = false; g.drawImage(base.c, 0, 0, cv.width, cv.height);
    const label = (text, x, y, size, color, angle = 0) => {
      g.save(); g.translate(x, y); g.rotate(angle); g.font = `600 ${size}px "Chakra Petch", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = Math.max(2, size / 4); g.strokeStyle = 'rgba(10,6,20,0.85)'; g.strokeText(text, 0, 0); g.fillStyle = color; g.fillText(text, 0, 0); g.restore();
    };
    // district names (big, faint)
    for (const c of districtCenters()) label(c.name.toUpperCase(), X(c.x), Z(c.z), f(15), 'rgba(255,240,210,0.75)');
    // street names along their streets
    for (const r of roads) {
      if (r.len < 70) continue;
      const p = r.pts[Math.floor(r.pts.length / 2)]; let a = Math.atan2(p.tz, p.tx); if (a > Math.PI / 2) a -= Math.PI; if (a < -Math.PI / 2) a += Math.PI;
      label(r.name, X(p.x), Z(p.z), f(r.kind === 'boulevard' || r.kind === 'avenue' || r.kind === 'coast' || r.kind === 'rambla' ? 12 : 10), '#ffffff', a);
    }
    // landmarks, shops, crowds
    const dot = (x, z, r, color) => { g.fillStyle = '#000'; g.beginPath(); g.arc(X(x), Z(z), r + 2 * dpr, 0, 7); g.fill(); g.fillStyle = color; g.beginPath(); g.arc(X(x), Z(z), r, 0, 7); g.fill(); };
    for (const d of MAP_DOTS) dot(d.x, d.z, 4 * dpr, d.color);
    for (const m of marks) dot(m.x, m.z, (m.big ? 6 : 3.5) * dpr, m.color);
    for (const st of sites) { dot(st.px, st.pz, 6 * dpr, st.shop.color); label(st.shop.name, X(st.px), Z(st.pz) - 14 * dpr, f(12), st.shop.color); }
    // you
    const px = X(vehicle.x), pz = Z(vehicle.z), sz = 10 * dpr;
    g.save(); g.translate(px, pz); g.rotate(-vehicle.heading); g.fillStyle = '#ff4fa3'; g.strokeStyle = '#000'; g.lineWidth = 2 * dpr;
    g.beginPath(); g.moveTo(0, -sz); g.lineTo(sz * 0.7, sz * 0.8); g.lineTo(0, sz * 0.4); g.lineTo(-sz * 0.7, sz * 0.8); g.closePath(); g.stroke(); g.fill(); g.restore();
  }
  draw();
  const where = (e) => { const r = cv.getBoundingClientRect(); return { x: MAP.x0 + (e.clientX - r.left) / css, z: MAP.z0 + (e.clientY - r.top) / css }; };
  const describe = ({ x, z }) => { const ra = roadAt(x, z), d = DISTRICT_NAMES[districtAt(x, z)] || ''; return `x ${Math.round(x)} · z ${Math.round(z)}${ra.road && ra.edge < 2 ? ' · ' + ra.road.name : ''}${d ? ' · ' + d : ''}`; };
  cv.addEventListener('mousemove', (e) => { xy.textContent = describe(where(e)); });
  cv.addEventListener('click', (e) => { const t = describe(where(e)); navigator.clipboard?.writeText(t).then(() => { xy.textContent = t + ' · copied'; }, () => {}); });
  const key = (e) => { if (e.code === 'KeyM' || e.code === 'Escape') { e.preventDefault(); onClose(); } };
  addEventListener('keydown', key); addEventListener('resize', draw);
  let gone = false;
  return { el, destroy() { if (gone) return; gone = true; removeEventListener('keydown', key); removeEventListener('resize', draw); el.classList.add('out'); setTimeout(() => el.remove(), 250); } };
}
