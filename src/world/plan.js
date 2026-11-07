/* plan.js — the active city's plan (arc 1: plan1.js, the neon coast at night · arc 2: plan2.js, the sunny coast).
   Everything that builds or reads the world imports from here. Landmarks one city doesn't have are null in the other. */
import { ARC } from './arc.js';
import * as P1 from './plan1.js';
import * as P2 from './plan2.js';

const P = ARC === 2 ? P2 : P1;
export { ARC };
export const { smooth } = P1;
export const { coastX, baseHeight, districtAt, DISTRICT_NAMES, KINDS, ROADS, CONNECTOR, MAP, BOUNDS, SPAWN, HILLS, PLACES, MAP_DOTS, drawMapExtras, MAP_TINT, titleX } = P;
// arc 1's landmarks (null in arc 2)
export const PLAZA = P.PLAZA ?? null, STRIP = P.STRIP ?? null, MIRADOR = P.MIRADOR ?? null, ALTO = P.ALTO ?? null, FARO = P.FARO ?? null, SHOP = P.SHOP ?? null;
export const ramblaX = P.ramblaX ?? titleX;
// arc 2's extras that shared code uses: the land streets follow (no river channel), ground not drawn (under the pier)
export const roadBase = P.roadBase ?? P.baseHeight, hideGround = P.hideGround ?? null, FLATS = P.FLATS ?? [], stampBlend = P.stampBlend ?? null;
