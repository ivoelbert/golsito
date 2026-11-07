/* plan1.js — arc 1's city (the neon coast at night): the master plan, as data and pure functions (no rendering).
   plan.js re-exports whichever arc's plan is active.
   Order of thinking: coastline → terrain → districts → streets. Everything else is built from this.

   x = east, z = south (north is -z). The sea is to the west, so the sun sets over it.
     north:        the PORT (flat reclaimed land, docks) and BARRIO COLOR next to it
     middle:       a curved BAY with a beach, LA RAMBLA along it, DOWNTOWN on the coastal plain behind
     east:         LOMA DEL MIRADOR, a big hill with a winding road to the lookout
     south-east:   BARRIO ALTO, a smaller hill with houses
     south-west:   the HEADLAND with cliffs and EL FARO (lighthouse) */

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const bump = (t) => { t = Math.abs(t); return t >= 1 ? 0 : (1 - t * t) * (1 - t * t); };

/* ---------- coastline ---------- */
export function coastX(z) {
  let x = -350;
  if (z > -330 && z < 250) { const u = (z + 40) / 290; x += 52 * Math.max(0, 1 - u * u); } // the bay bulges inland
  x -= 78 * bump((z - 390) / 150);                                                         // the headland juts out
  return x;
}
export const ramblaX = (z) => coastX(z) + 44;

/* ---------- terrain ---------- */
export const HILLS = {
  mirador: { x: 440, z: -40, h: 62, r: 300, top: 0.12 },
  alto: { x: 300, z: 360, h: 36, r: 210, top: 0.15 },
  headland: { x: -385, z: 395, h: 16, r: 200, top: 0.2 },
  north: { x: 280, z: -440, h: 16, r: 220, top: 0.1 },
};
const hillF = (x, z, H) => H.h * (1 - smooth(H.r * H.top, H.r, Math.hypot(x - H.x, z - H.z)));
const noise = (x, z) => Math.sin(x * 0.011 + 1.3) * Math.cos(z * 0.009 - 0.7) * 0.7 + Math.sin((x + z) * 0.017 + 2.1) * 0.3;

export function baseHeight(x, z) {
  const d = x - coastX(z);
  if (d < 0) return Math.max(-7, d * 0.25);           // under the sea (quays and cliffs drop fast)
  let h = Math.min(2, d * 0.07);                       // the beach
  h += 5 * smooth(40, 420, d);                         // the plain rises gently inland
  h += noise(x, z) * 1.5 * smooth(50, 200, d);
  for (const k in HILLS) h += hillF(x, z, HILLS[k]);
  const port = smooth(-300, -340, z) * (1 - smooth(100, 200, x));
  h += (2.5 - h) * port;                               // the port is flat fill
  return h + 90 * smooth(720, 1100, x) + 50 * smooth(-560, -900, z) * smooth(-200, 200, x); // distant ranges (seen through the haze)
}

/* ---------- districts ---------- */
export function districtAt(x, z) {
  const d = x - coastX(z);
  if (d < 0) return 'sea';
  if (z < -326) return 'port';
  if (x > -212 && x < 82 && z < -226) return 'barrio';
  if (z > 252 && x < -150) return 'headland';
  if (d < 38 && z > -330 && z < 252) return 'beach';
  if (x > 174 || z > 234) return 'hills';
  if (x < -206) return 'seafront';
  return 'downtown';
}
export const DISTRICT_NAMES = { port: 'El Puerto', barrio: 'Barrio Color', headland: 'Punta del Faro', beach: 'Playa Brava', hills: 'Las Lomas', seafront: 'La Rambla', downtown: 'Centro' };

/* ---------- streets ----------
   kinds: avenue (22 m, planted median), avenue4 (14 m), rambla (16 m), street (12 m, parking both sides),
          narrow (8 m cobblestone), hill (9 m winding) */
export const KINDS = {
  avenue: { w: 22, lane: 5.9, median: 2.4, tex: 'avenue', lamps: 'median', park: false },
  avenue4: { w: 14, lane: 5.25, tex: 'road4', lamps: 'both', park: false },
  rambla: { w: 16, lane: 5.6, tex: 'road4', lamps: 'east', park: false },
  street: { w: 12, lane: 1.75, tex: 'street', lamps: 'both', park: true },
  narrow: { w: 8, lane: 1.9, tex: 'cobble', lamps: 'one', park: false },
  hill: { w: 9, lane: 2.2, tex: 'hill', lamps: 'one', park: false },
};

const spiral = (H, x0, z0, turns, dir, rEnd, wiggle = 0) => {
  const r0 = Math.hypot(x0 - H.x, z0 - H.z), th0 = Math.atan2(z0 - H.z, x0 - H.x), pts = [], n = Math.round(turns * 22);
  for (let k = 0; k <= n; k++) {
    const f = k / n, th = th0 + dir * f * turns * Math.PI * 2, r = r0 + (rEnd - r0) * f + Math.sin(f * Math.PI * turns * 5) * wiggle * Math.sin(f * Math.PI);
    pts.push([H.x + Math.cos(th) * r, H.z + Math.sin(th) * r]);
  }
  return pts;
};
// end a hill road inside the lot at the top (instead of stopping short of it)
const arrive = (H, pts, r) => { const [x, z] = pts[pts.length - 1], d = Math.hypot(x - H.x, z - H.z); return [...pts, [H.x + ((x - H.x) / d) * (d + r) / 2, H.z + ((z - H.z) / d) * (d + r) / 2], [H.x + ((x - H.x) / d) * r, H.z + ((z - H.z) / d) * r]]; };
const ramblaPts = []; for (let z = -320; z <= 250; z += 19) ramblaPts.push([ramblaX(z), z]);
const ew = (z, x1 = 160) => [[ramblaX(z), z], [x1, z]];

export const ROADS = [
  { name: 'La Rambla', kind: 'rambla', spline: true, pts: ramblaPts },
  { name: 'Av. del Puerto', kind: 'avenue4', pts: [[-318, -320], [160, -320]] },
  { name: 'Muelle', kind: 'narrow', pts: [[-318, -320], [-318, -470]] },
  { name: 'Calle Dársena', kind: 'narrow', pts: [[-318, -470], [160, -470]] },
  { name: 'Calle Grúa', kind: 'narrow', pts: [[-200, -320], [-200, -470]] },
  { name: 'Calle Marea', kind: 'street', pts: [[-200, -320], [-200, 220]] },
  { name: 'Calle Neón', kind: 'street', pts: [[-110, -320], [-110, 220]] },
  { name: 'Av. Independencia', kind: 'avenue', pts: [[-20, -470], [-20, 220]] },
  { name: 'Calle Jacarandá', kind: 'street', pts: [[70, -470], [70, 220]] },
  { name: 'Calle Ladera', kind: 'street', pts: [[160, -470], [160, 220]] },
  { name: 'Calle Colorida', kind: 'narrow', pts: ew(-230) },
  { name: 'Pasaje Chapa', kind: 'narrow', pts: [[-155, -320], [-155, -230]] },
  { name: 'Pasaje Farol', kind: 'narrow', pts: [[-65, -320], [-65, -230]] },
  { name: 'Pasaje Tango', kind: 'narrow', pts: [[25, -320], [25, -230]] },
  { name: 'Calle Florida', kind: 'street', pts: ew(-140) },
  { name: 'Pasaje Luna', kind: 'narrow', pts: [[-200, -95], [-20, -95]] },
  { name: 'Av. del Mar', kind: 'avenue', pts: ew(-50) },
  { name: 'Calle Fuente', kind: 'street', pts: ew(40) },
  { name: 'Pasaje Estrella', kind: 'narrow', pts: [[-110, 85], [70, 85]] },
  { name: 'Calle Casino', kind: 'street', pts: ew(130) },
  { name: 'Av. del Sur', kind: 'avenue', pts: ew(220) },
  { name: 'Diagonal del Sol', kind: 'avenue', pts: [[-20, -50], [160, -230]] },
  { name: 'Camino del Mirador', kind: 'hill', spline: true, pts: [[160, -50], ...arrive(HILLS.mirador, spiral(HILLS.mirador, 186, -48, 1.08, -1, 44, 16).slice(1), 18)] },
  { name: 'Subida Barrio Alto', kind: 'hill', spline: true, pts: [[160, 220], ...arrive(HILLS.alto, spiral(HILLS.alto, 182, 236, 0.82, 1, 40, 12).slice(1), 16)] },
  { name: 'Camino del Faro', kind: 'hill', spline: true, pts: [[ramblaX(250), 250], [-322, 300], [-352, 345], [-375, 385], [-382, 425], [-360, 465], [-310, 482], [-250, 458], [-214, 400], [-202, 330], [-200, 270], [-200, 220]] },
];
// Camino de las Lomas links the two hills; its ends are picked at build time where both roads are at similar heights.
export const CONNECTOR = { name: 'Camino de las Lomas', kind: 'hill', a: 'Camino del Mirador', b: 'Subida Barrio Alto' };

/* ---------- landmarks ---------- */
export const PLAZA = { x: -20, z: -50, r: 26, island: 14.5 };
export const STRIP = { x: -110, z0: -134, z1: -61, half: 12 };          // Pasaje Neón, the covered casino strip
export const MIRADOR = { x: HILLS.mirador.x, z: HILLS.mirador.z };
export const ALTO = { x: HILLS.alto.x, z: HILLS.alto.z };   // top of Barrio Alto: FM Bolinha's antenna
export const FARO = { x: -404, z: 402 };
export const SHOP = { x: PLAZA.x + 31, z: PLAZA.z + 31, name: 'CAR AUDIO' };
export const SPAWN = { x: ramblaX(-20) + 2.6, z: -20, heading: 0.06 };
export const MAP = { x0: -480, x1: 680, z0: -540, z1: 560 };
export const BOUNDS = { x0: -470, x1: 660, z0: -520, z1: 545 };

/* ---------- what the HUD needs to know about the places (shared interface with plan2.js) ---------- */
// named spots for the street label (checked before the street name)
export const PLACES = [
  { name: 'Plaza de la Fuente', at: (x, z) => Math.hypot(x - PLAZA.x, z - PLAZA.z) < PLAZA.r + 6 },
  { name: 'Pasaje Neón', at: (x, z) => Math.abs(x - STRIP.x) < 12 && z > STRIP.z0 && z < STRIP.z1 },
  { name: 'El Mirador', at: (x, z) => Math.hypot(x - MIRADOR.x, z - MIRADOR.z) < 40 },
  { name: 'El Faro', at: (x, z) => Math.hypot(x - FARO.x, z - FARO.z) < 40 },
];
// little landmark dots on the minimap
export const MAP_DOTS = [{ ...MIRADOR, color: '#b070ff' }, { ...FARO, color: '#ffffff' }];
// extra shapes drawn into the minimap's base image (g: canvas 2d, X/Z: world → map px, s: px per meter)
export function drawMapExtras(g, X, Z, s) {
  g.fillStyle = '#e4d8f0'; g.beginPath(); g.arc(X(PLAZA.x), Z(PLAZA.z), PLAZA.r * s, 0, 7); g.fill();
  g.fillStyle = '#3aa0a0'; g.beginPath(); g.arc(X(PLAZA.x), Z(PLAZA.z), PLAZA.island * s, 0, 7); g.fill();
  g.fillStyle = '#ff4fa3'; g.fillRect(X(STRIP.x - 6), Z(STRIP.z0), 12 * s, (STRIP.z1 - STRIP.z0) * s);
}
// the minimap's ground tint per district
export const MAP_TINT = { sea: [24, 34, 96], beach: [150, 120, 100], port: [70, 70, 84], barrio: [120, 60, 90], downtown: [62, 48, 88], seafront: [74, 54, 96], hills: [40, 66, 44], headland: [56, 70, 46] };
// the title screen's camera glides along this line (x at a given z)
export const titleX = ramblaX;
