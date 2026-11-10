/* spots2.js — where Santa Llanta's crowds hang out. They're part of the city plan, not scattered around it: every group
   stands on a sidewalk right by a street (pull up to the curb next to them and stop), except the skaters, who skate the
   Río Seco right by the bridges. Their kinds go where they belong: the abuelitos play dominoes in the park and the old
   neighborhoods, the paleteros sell ice cream at the Ferris wheel, the beach and the park, the surfers hang by the sand,
   the quinceañeras throw yard parties, the mariachis play at the taco stands and the Centro's kiosco, Los Bajitos show
   their cars at the car-show lot and on their boulevard, Club Llanta de Oro lines the road up El Cerro to their golden
   wheel, and the judges of La Gran Exhibición wait up there, in front of it.

   Pure math on the road network (after buildTerrain), so the city can keep each patch of curb clear (no palm, lamp,
   parked car or house in the way) and dress it (a domino table, an ice-cream cart, a party tent, lowriders...). */
import { roads, roadPoint } from './terrain.js';
import { PIER, SUMMIT, LOOKOUTS } from './plan2.js';

const CURB = 3.2; // a group's middle: this far past the road's edge (its ring of people starts right at the curb)

// [kind, where, dressing] — the kinds keep the old order (a group's id is its index, and saves remember fans by id)
// where: { road, near: [x, z] (the closest point of that road), side: N S E W }
//        { lookout: i }: one of El Cerro's pull-outs (plan2's LOOKOUTS) · { river: [x, z], toward: [x, z] }: on the channel floor,
//        facing the bridge · { summit: true }: on La Llanta de Oro's island
export const CROWDS2 = [
  ['abuelitos', { road: 'Calle Mural', near: [-250, 128], side: 'E' }, 'dominoes'],          // El Barrio, a block from the boulevard
  ['abuelitos', { road: 'Calle Cometa', near: [-170, -128], side: 'W' }, 'dominoes'],        // Las Palmas
  ['abuelitos', { road: 'Av. Paloma', near: [-92, 255], side: 'S' }, 'dominoes'],            // the park's front, on the avenue
  ['paleteros', { road: 'El Muelle', near: [PIER.x0 + 38, 0], side: 'S' }, 'cart'],          // at the Ferris wheel, end of the pier
  ['paleteros', { road: 'Paseo del Pacífico', near: [-346, -210], side: 'W' }, 'cart'],      // on the beach
  ['paleteros', { road: 'Av. Central', near: [40, 420], side: 'W' }, 'cart'],                // in the park
  ['surfistas', { road: 'Paseo del Pacífico', near: [-332, 128], side: 'W' }, 'boards'],     // by the sand, boards stuck in it
  ['surfistas', { road: 'Paseo del Pacífico', near: [-341, -128], side: 'W' }, 'boards'],
  ['surfistas', { road: 'Paseo del Pacífico', near: [-352, -370], side: 'W' }, 'boards'],    // the north beach, under the bluffs
  ['skaters', { river: [207, -34], toward: [199, 0] }, 'ramp'],                              // down in the Río Seco, by the boulevard's bridge
  ['skaters', { river: [143, 222], toward: [118, 255] }, 'ramp'],                            // by Av. Paloma's bridge
  ['skaters', { river: [247, -214], toward: [254, -250] }, 'ramp'],                          // by Av. del Sol's bridge
  ['quince', { road: 'Calle Rosa', near: [-200, 85], side: 'N' }, 'party'],                  // yard parties
  ['quince', { road: 'Calle Nopal', near: [-80, -206], side: 'E' }, 'party'],
  ['quince', { road: 'Calle Taco', near: [-55, 212], side: 'E' }, 'party'],
  ['mariachis', { road: 'Bulevar Bajito', near: [-106, 0], side: 'S' }, 'tacos'],            // on the cruising strip
  ['mariachis', { road: 'Av. Central', near: [40, -140], side: 'E' }, 'kiosco'],             // the Centro's plaza
  ['mariachis', { road: 'Av. del Sol', near: [150, -250], side: 'S' }, 'tacos'],
  ['bajitos', { road: 'Bulevar Bajito', near: [560, 0], side: 'N' }, 'cars'],                // their boulevard, out by the oil field
  ['bajitos', { road: 'Calle del Taller', near: [530, 120], side: 'S' }, 'show'],            // the car-show lot behind them
  ['bajitos', { road: 'Av. de las Fábricas', near: [420, 380], side: 'E' }, 'cars'],
  ['llanta', { lookout: 0 }, 'gold'],                                                        // the lookouts up El Cerro, on the way to their golden wheel
  ['llanta', { lookout: 1 }, 'gold'],
  ['llanta', { lookout: 2 }, 'gold'],
  ['jueces', { summit: true }, 'judges'],                                                    // La Gran Exhibición
];

// where the hill road comes into the summit roundabout (the judges face it)
export const summitEntry = () => { const r = roads.find((q) => q.name === 'Camino del Cerro'), p = roadPoint(r, r.len); return Math.atan2(p.z - SUMMIT.z, p.x - SUMMIT.x); };

let cache = null;
/* every spot: { kind, dress, x, z, lift, nx, nz (outward: from the street toward the group), tx, tz (along the street),
   stop: { x, z, heading } (where the car stops to deal with them), road } */
export function crowdSpots2() {
  if (cache) return cache;
  cache = CROWDS2.map(([kind, w, dress]) => {
    if (w.summit) {
      const a = summitEntry(), nx = -Math.cos(a), nz = -Math.sin(a), r = 7; // on the island, toward the entrance (outward = into the island)
      const x = SUMMIT.x - nx * r, z = SUMMIT.z - nz * r, rs = 15.5, tx = -Math.sin(a), tz = Math.cos(a);
      return { kind, dress, x, z, lift: 0.35, nx, nz, tx, tz, stop: { x: SUMMIT.x + Math.cos(a) * rs, z: SUMMIT.z + Math.sin(a) * rs, heading: Math.atan2(Math.cos(a), Math.sin(a)) } }; // (up the red carpet, facing them)
    }
    if (w.river) {
      const [x, z] = w.river, dx = w.toward[0] - x, dz = w.toward[1] - z, L = Math.hypot(dx, dz), tx = dx / L, tz = dz / L;
      return { kind, dress, x, z, lift: 0, nx: -tz, nz: tx, tx, tz, stop: { x: x + tx * 8, z: z + tz * 8, heading: Math.atan2(tx, tz) + Math.PI } };
    }
    const look = w.lookout !== undefined ? LOOKOUTS[w.lookout] : null, at = look || w; // (a pull-out up El Cerro: terrain.js put it beside its road)
    const r = roads.find((q) => q.name === at.road);
    let s = at.s ?? 0;
    if (w.near) { let bd = Infinity; for (let q = 0; q <= r.len; q += 0.5) { const p = roadPoint(r, q), d = Math.hypot(p.x - w.near[0], p.z - w.near[1]); if (d < bd) { bd = d; s = q; } } }
    const p = roadPoint(r, s), L = Math.hypot(p.tx, p.tz) || 1, tx = p.tx / L, tz = p.tz / L;
    let nx = -tz, nz = tx; // the left of the road's direction; flipped to the side asked for
    const want = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[w.side];
    if (look) { nx = look.nx; nz = look.nz; } else if (nx * want[0] + nz * want[1] < 0) { nx = -nx; nz = -nz; }
    const off = r.half + CURB, x = p.x + nx * off, z = p.z + nz * off, lane = r.half * 0.45; // the car: in the lane next to them
    return { kind, dress, x, z, lift: 0, nx, nz, tx, tz, road: r, s, stop: { x: p.x + nx * lane, z: p.z + nz * lane, heading: Math.atan2(-tx, -tz) } };
  });
  return cache;
}
// is (x, z) on a crowd's patch of curb (keep palms, lamps, parked cars off it)
export const nearCrowd = (x, z, r = 7) => crowdSpots2().some((c) => Math.hypot(x - c.x, z - c.z) < r);
