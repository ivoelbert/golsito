/* plan2.js — arc 2's city: SANTA LLANTA, a sunny Southern-California beach town where people love lowriders.
   The master plan as data and pure functions (no rendering). Same interface as plan1.js (see plan.js).
   Order of thinking: coastline → terrain → the dry river → districts → streets.

   x = east, z = south (north is -z). The Pacific is to the west.
     west:        a wide sand beach, PASEO DEL PACÍFICO behind it, and EL MUELLE (the pier, with a Ferris wheel) going out to sea
     middle:      BULEVAR BAJITO, the cruising strip: dead straight from the pier inland, super-tall palms both sides
     the river:   EL RÍO SECO, a concrete flood channel cutting the town from the hills down to the beach (drive down its banks)
     north:       EL CERRO, the big hill with the town's name in giant letters and a winding road up to the observatory
     around:      flat grid neighborhoods of little stucco houses (Las Palmas north, El Barrio south), a small Centro
     east:        the oil field (pumpjacks, dirt roads) and the industrial zone with the car-show lot
     far:         dry golden mountains all around the inland side */

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/* ---------- coastline ---------- */
export const coastX = (z) => -440 + 16 * Math.sin((z + 120) / 230);
export const coastRoadX = (z) => coastX(z) + 100;        // Paseo del Pacífico, behind the sand
export const titleX = (z) => coastRoadX(z) - 14;          // the title camera glides along the beach

/* ---------- the dry river (a concrete flood channel) ---------- */
export const RIVER = [[330, -720], [300, -470], [250, -230], [195, 20], [160, 200], [60, 330], [-140, 410], [-300, 455], [-500, 470]];
export const CHANNEL = { floor: 11, bank: 16, depth: 6.5 }; // half-width of the flat floor, width of each sloped bank (≈ 22°), depth
function segDist(x, z, P) {
  let best = 1e9, bs = 0, acc = 0;
  for (let i = 0; i < P.length - 1; i++) {
    const [ax, az] = P[i], [bx, bz] = P[i + 1], sx = bx - ax, sz = bz - az, L2 = sx * sx + sz * sz, L = Math.sqrt(L2);
    const t = clamp(((x - ax) * sx + (z - az) * sz) / L2, 0, 1), d = Math.hypot(x - (ax + sx * t), z - (az + sz * t));
    if (d < best) { best = d; bs = acc + t * L; }
    acc += L;
  }
  return { d: best, s: bs };
}
export const riverDist = (x, z) => segDist(x, z, RIVER).d;

/* ---------- terrain ---------- */
export const HILLS = {
  cerro: { x: 40, z: -520, h: 80, r: 300, top: 0.12 },      // El Cerro: the sign, the winding road, the observatory
  gaviota: { x: -470, z: -640, h: 38, r: 230, top: 0.15 },  // the bluffs at the north end of the beach
  pozos: { x: 610, z: -270, h: 15, r: 280, top: 0.2 },      // the oil field's rolling hill (gentle: Av. del Sol climbs it)
};
const hillF = (x, z, H) => H.h * (1 - smooth(H.r * H.top, H.r, Math.hypot(x - H.x, z - H.z)));
const noise = (x, z) => Math.sin(x * 0.009 + 0.4) * Math.cos(z * 0.011 - 1.1) * 0.7 + Math.sin((x - z) * 0.015 + 0.9) * 0.3;

// the pier: a deck on pilings, straight out from the boulevard (the ground under it isn't drawn: you see water and sand)
export const PIER = { z: 0, x0: coastX(0) - 175, x1: coastRoadX(0) - 9, half: 6, deck: 4.2 };
PIER.plat = { x0: PIER.x0 - 2, x1: PIER.x0 + 50, z0: PIER.half - 0.5, z1: PIER.half + 42 }; // the platform at the end (south side): the Ferris wheel
const inPlat = (x, z, m = 0) => x > PIER.plat.x0 - m && x < PIER.plat.x1 + m && z > PIER.plat.z0 - m && z < PIER.plat.z1 + m;
export const onPier = (x, z) => (x > PIER.x0 - 1 && x < PIER.x1 && Math.abs(z - PIER.z) < PIER.half + 0.5) || inPlat(x, z);
export const hideGround = (x, z) => (x > PIER.x0 - 2 && x < PIER.x1 - 1 && Math.abs(z - PIER.z) < PIER.half + 1) || inPlat(x, z, 1);

// the land without the river: what streets follow (they cross the channel on embankments, with culverts under)
export function roadBase(x, z) {
  const d = x - coastX(z);
  if (onPier(x, z)) return PIER.deck;
  if (d < 0) return Math.max(-7, d * 0.12);             // the sea floor shelves gently off a sand beach
  let h = Math.min(1.6, d * 0.03);                      // the sand slopes up from the water
  h += 7 * smooth(60, 760, d);                          // the coastal plain rises gently inland
  h += noise(x, z) * 1.2 * smooth(120, 300, d);
  for (const k in HILLS) h += hillF(x, z, HILLS[k]);
  // far: dry golden mountains inland (east and north), seen through the haze
  return h + 130 * smooth(760, 1200, x) + 110 * smooth(-760, -1150, z) * smooth(-500, 0, x);
}
export function baseHeight(x, z) {
  const h = roadBase(x, z);
  const c = CHANNEL, dr = riverDist(x, z); if (dr > c.floor + c.bank) return h;
  // the floor follows the land down toward the beach, but stays dry (above the sea) until the last stretch before the sand
  const mouth = smooth(150, 40, x - coastX(z)), floor = Math.max(h - c.depth, 0.5 - 2.5 * mouth);
  return h + (floor - h) * (1 - smooth(c.floor, c.floor + c.bank, dr));
}

/* ---------- districts ---------- */
export const CENTRO = { x0: -10, x1: 175, z0: -175, z1: -40 };
export const LOT = { x: 530, z: 190, w: 130, d: 90 };     // the car-show lot (flat asphalt)
export const SUMMIT = { x: HILLS.cerro.x, z: HILLS.cerro.z, r: 30, island: 11 }; // the roundabout on top of El Cerro (the reward up there)
// the lookouts on the road up El Cerro (Club Llanta de Oro hangs out there, with the town behind them): flat pull-outs on the
// downhill side, level with the road. terrain.js places them once the road exists (fills in x, z, y and nx, nz: outward)
export const LOOKOUTS = [205, 590, 955].map((s) => ({ road: 'Camino del Cerro', s, side: 'down', off: 3.2, r: 8.5, blend: 6 }));
export const FLATS = [...LOOKOUTS, LOT, SUMMIT, { x: (PIER.plat.x0 + PIER.plat.x1) / 2, z: (PIER.plat.z0 + PIER.plat.z1) / 2, w: PIER.plat.x1 - PIER.plat.x0, d: PIER.plat.z1 - PIER.plat.z0, blend: 0.5 }]; // (the pier's platform: a deck at deck height)
// streets cross the channel on embankments: no soft shoulder slope inside the channel (a culvert headwall stands there)
export const stampBlend = (x, z) => riverDist(x, z) > CHANNEL.floor + CHANNEL.bank + 1;
export function districtAt(x, z) {
  const d = x - coastX(z);
  if (onPier(x, z)) return 'pier';
  if (d < 0) return 'sea';
  if (d < 92) return 'beach';                                          // sand right up to Paseo del Pacífico
  if (riverDist(x, z) < CHANNEL.floor + CHANNEL.bank + 2) return 'rio';
  if (x > 360 && z < 90) return 'oil';
  if (z < -262) return 'cerro';                                       // north of Av. del Sol: the dry golden hillside
  if (x > 215 && z >= 90) return 'industrial';
  if (Math.abs(z) < 42 && x > coastRoadX(z)) return 'bulevar';
  if (x > CENTRO.x0 && x < CENTRO.x1 && z > CENTRO.z0 && z < CENTRO.z1) return 'downtown';
  if (d < 175) return 'costanera';
  if (z > 262) return 'parque';                                       // along the river, south of Av. Paloma
  return z < 0 ? 'norte' : 'sur';
}
export const DISTRICT_NAMES = { beach: 'Playa Santa Llanta', pier: 'El Muelle', rio: 'Río Seco', cerro: 'El Cerro', oil: 'Los Pozos', industrial: 'Zona Industrial',
  bulevar: 'Bulevar Bajito', downtown: 'Centro', costanera: 'La Costanera', norte: 'Las Palmas', sur: 'El Barrio', parque: 'Parque del Río' };

/* ---------- streets ----------
   kinds: boulevard (20 m, 4 lanes, palms both sides), coast (15 m), avenue4 (14 m), street (12 m, parked cars both sides),
          narrow (7 m alleys behind the boulevard), hill (9 m winding), dirt (7 m oil-field tracks), pier (12 m wood deck) */
export const KINDS = {
  boulevard: { w: 20, lane: 4.6, tex: 'road4', lamps: 'both', park: false },
  coast: { w: 15, lane: 5.0, tex: 'road4', lamps: 'east', park: false },
  avenue4: { w: 14, lane: 5.25, tex: 'road4', lamps: 'both', park: false },
  street: { w: 12, lane: 1.75, tex: 'street', lamps: 'one', park: true },
  narrow: { w: 7, lane: 1.9, tex: 'cobble', lamps: 'none', park: false, traffic: false },
  hill: { w: 9, lane: 2.2, tex: 'hill', lamps: 'one', park: false },
  dirt: { w: 7, lane: 1.8, tex: 'dirt', lamps: 'none', park: false, traffic: false, blend: 6 },
  pier: { w: 12, lane: 2.5, tex: 'pier', lamps: 'both', park: false, traffic: false, blend: 0, edge: 0 },
};

const spiral = (H, x0, z0, turns, dir, rEnd, wiggle = 0) => {
  const r0 = Math.hypot(x0 - H.x, z0 - H.z), th0 = Math.atan2(z0 - H.z, x0 - H.x), pts = [], n = Math.round(turns * 24);
  for (let k = 0; k <= n; k++) {
    const f = k / n, th = th0 + dir * f * turns * Math.PI * 2, r = r0 + (rEnd - r0) * f + Math.sin(f * Math.PI * turns * 5) * wiggle * Math.sin(f * Math.PI);
    pts.push([H.x + Math.cos(th) * r, H.z + Math.sin(th) * r]);
  }
  return pts;
};
// the hill road up El Cerro (ends at the summit roundabout) and where the coast road's north end joins it (its west side)
const cerroPts = spiral(HILLS.cerro, 40, -268, 1.15, 1, SUMMIT.r + 2, 14).slice(1);
const gaviotaJoin = cerroPts.reduce((a, p) => (p[0] < a[0] ? p : a));
const coastPts = []; for (let z = -480; z <= 500; z += 20) coastPts.push([coastRoadX(z), z]);
const W = (z) => coastRoadX(z);                                      // a street's west end: at the coast road

// No dead ends: every street joins another at both ends (the summit and the pier are destinations, not dead ends)
export const ROADS = [
  { name: 'Paseo del Pacífico', kind: 'coast', spline: true, pts: coastPts },
  { name: 'Camino de la Gaviota', kind: 'hill', spline: true, pts: [[W(-480), -480], [W(-500) + 30, -505], [-260, -520], [gaviotaJoin[0] - 30, gaviotaJoin[1] + 4], gaviotaJoin] },
  { name: 'Camino del Estero', kind: 'avenue4', pts: [[W(500), 500], [420, 500]] },
  { name: 'Bulevar Bajito', kind: 'boulevard', pts: [[W(0), 0], [640, 0]] },
  { name: 'El Muelle', kind: 'pier', pts: [[PIER.x1 + 8, 0], [PIER.x0 + 4, 0]] },
  // the avenues
  { name: 'Av. del Sol', kind: 'avenue4', pts: [[W(-250), -250], [380, -250]] },
  { name: 'Av. Paloma', kind: 'avenue4', pts: [[W(255), 255], [640, 255]] },
  { name: 'Av. Central', kind: 'avenue4', pts: [[40, -250], [40, 500]] },
  { name: 'Av. de las Fábricas', kind: 'avenue4', pts: [[420, 0], [420, 500]] },
  { name: 'Calle Oriente', kind: 'street', pts: [[640, 255], [640, 0], [650, -220]] },
  // Las Palmas (north of the boulevard)
  { name: 'Calle Palmera', kind: 'street', pts: [[-260, -250], [-260, 0]] },
  { name: 'Calle Cometa', kind: 'street', pts: [[-170, -250], [-170, 0]] },
  { name: 'Calle Nopal', kind: 'street', pts: [[-80, -250], [-80, 0]] },
  { name: 'Calle Sauce', kind: 'street', pts: [[W(-170), -170], [40, -170]] },
  { name: 'Calle Brisa', kind: 'street', pts: [[W(-90), -90], [40, -90]] },
  { name: 'Calle Limón', kind: 'street', pts: [[40, -110], [300, -110]] },
  // across the river, east bank
  { name: 'Calle Olivo', kind: 'street', pts: [[300, 0], [300, -250]] },
  // El Barrio (south of the boulevard)
  { name: 'Calle Mural', kind: 'street', pts: [[-250, 0], [-250, 255]] },
  { name: 'Calle Gallo', kind: 'street', pts: [[-150, 0], [-150, 255]] },
  { name: 'Calle Taco', kind: 'street', pts: [[-55, 0], [-55, 255]] },
  { name: 'Calle Rosa', kind: 'street', pts: [[W(85), 85], [40, 85]] },
  { name: 'Calle Luna', kind: 'street', pts: [[W(170), 170], [40, 170]] },
  // alleys behind the boulevard's shops
  { name: 'Callejón Norte', kind: 'narrow', pts: [[W(-36), -36], [40, -36]] },
  { name: 'Callejón Sur', kind: 'narrow', pts: [[W(36), 36], [40, 36]] },
  // east of the river: the industrial zone and the oil field
  { name: 'Calle del Taller', kind: 'street', pts: [[40, 120], [640, 120]] },
  { name: 'Calle Tornillo', kind: 'street', pts: [[320, 0], [320, 255]] },
  { name: 'Camino de los Pozos', kind: 'dirt', spline: true, pts: [[380, -250], [440, -300], [520, -330], [610, -300], [650, -220], [620, -120], [540, -70], [490, -40], [480, 0]] },
  { name: 'Camino del Bombeo', kind: 'dirt', spline: true, pts: [[520, -330], [540, -230], [600, -170], [650, -220]] },
  // up El Cerro: the winding road to the summit roundabout
  { name: 'Camino del Cerro', kind: 'hill', spline: true, pts: [[40, -250], ...cerroPts] },
];
export const CONNECTOR = null;

/* ---------- landmarks ---------- */
export const SIGN = { x: 40, z: -380, text: 'SANTA LLANTA' };          // the giant letters on El Cerro's south face
export const OBSERVATORY = { x: HILLS.cerro.x, z: HILLS.cerro.z - 50 };  // at the north edge of the summit
export const SPAWN = { x: coastRoadX(0) + 70, z: 3.4, heading: Math.PI / 2 };   // on the boulevard, facing the pier and the sea
export const MAP = { x0: -620, x1: 720, z0: -820, z1: 560 };
export const BOUNDS = { x0: -605, x1: 700, z0: -805, z1: 545 };

/* ---------- what the HUD needs ---------- */
export const PLACES = [
  { name: 'El Muelle', at: (x, z) => onPier(x, z) },
  { name: 'La Llanta de Oro', at: (x, z) => Math.hypot(x - SUMMIT.x, z - SUMMIT.z) < SUMMIT.r + 2 },
  { name: 'El Observatorio', at: (x, z) => Math.hypot(x - OBSERVATORY.x, z - OBSERVATORY.z) < 22 },
  { name: 'Río Seco', at: (x, z) => riverDist(x, z) < CHANNEL.floor + 4 },
];
export const MAP_DOTS = [{ ...OBSERVATORY, color: '#ffffff' }, { x: PIER.x0 + 14, z: PIER.z, color: '#ff4fa3' }];
export function drawMapExtras(g, X, Z, s) {
  // the river: a pale concrete band
  g.strokeStyle = '#9aa4b0'; g.lineWidth = (CHANNEL.floor + CHANNEL.bank) * 2 * s; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); RIVER.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.stroke();
  g.strokeStyle = '#c8d0d8'; g.lineWidth = CHANNEL.floor * 2 * s; g.stroke();
  g.fillStyle = '#5a5a66'; g.fillRect(X(LOT.x - LOT.w / 2), Z(LOT.z - LOT.d / 2), LOT.w * s, LOT.d * s);
  g.fillStyle = '#e4d8f0'; g.beginPath(); g.arc(X(SUMMIT.x), Z(SUMMIT.z), SUMMIT.r * s, 0, 7); g.fill();
  g.fillStyle = '#f2c440'; g.beginPath(); g.arc(X(SUMMIT.x), Z(SUMMIT.z), SUMMIT.island * s, 0, 7); g.fill();
}
export const MAP_TINT = { sea: [40, 110, 170], beach: [214, 196, 150], pier: [150, 110, 80], rio: [150, 156, 166], cerro: [170, 150, 90], oil: [160, 136, 96],
  industrial: [120, 116, 120], bulevar: [150, 130, 120], downtown: [130, 120, 130], costanera: [180, 160, 140], norte: [110, 140, 90], sur: [150, 130, 100], parque: [90, 150, 80] };
