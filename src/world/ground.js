/* ground.js — the terrain mesh: tiles over the heightfield, each triangle textured by what it is
   (pavement in town, grass on the hills, sand on the beach, rock on cliffs). */
import * as THREE from 'three';
import { heightAt, slopeAt, districtAt, roadAt } from './terrain.js';
import { MAP } from './plan.js';

const T = THREE;
export function buildGround(ctx) {
  const { e, A } = ctx, TX = A.TX, cm = (k, o) => A.cm(e, k, o), rnd = A.rng(31);
  // two materials: town pavement (paver texture) and "nature" (one neutral grain, tinted per vertex: grass / sand / rock)
  const grain = ctx.PS1.tex(A.cv(64, 64, (q) => { q.fillStyle = '#b0b0b0'; q.fillRect(0, 0, 64, 64); for (let i = 0; i < 1800; i++) { const v = 140 + ((rnd() * 90) | 0); q.fillStyle = `rgb(${v},${v},${v})`; q.fillRect((rnd() * 64) | 0, (rnd() * 64) | 0, 1 + (rnd() < 0.25), 1); } }));
  // a city can bring its own ground (arc 2: ctx.ground = { zone, tints, pave, hide }); zone 0 = pavement, the rest = tinted nature
  const G = ctx.ground || {};
  const mats = [cm('g_pave', { map: G.pave || TX.sidewalk, rx: 1 / 2.5, ry: 1 / 2.5 }), cm('g_nature', { map: grain, rx: 1 / 6, ry: 1 / 6, vertexColors: true, fog: 0.9 })];
  const TINTS = G.tints ? G.tints.map((c) => c && new T.Color(c)) : [null, new T.Color('#5a8a4c'), new T.Color('#c8a888'), new T.Color('#6a5a5e')]; // grass, sand, rock
  const zone = G.zone || ((x, z, h) => {
    const d = districtAt(x, z);
    if (h < 0.4 || d === 'beach' || d === 'sea') return 2;
    if (slopeAt(x, z) > 0.8) return 3;
    if (d === 'hills' || d === 'headland') return 1;
    return 0;
  });
  const group = new T.Group(), TILE = 320;
  for (let tx = MAP.x0 - 320; tx < MAP.x1 + 480; tx += TILE) for (let tz = MAP.z0 - 320; tz < MAP.z1 + 320; tz += TILE) {
    const inside = tx + TILE > MAP.x0 && tx < MAP.x1 && tz + TILE > MAP.z0 && tz < MAP.z1;
    const step = inside ? 4 : 10, n = Math.round(TILE / step), pos = [], uv = [], cols = [], groups = [[], []];
    const tc = new T.Color();
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const x = tx + i * step, z = tz + j * step, h = heightAt(x, z), e = inside ? roadAt(x, z).edge : 99;
      pos.push(x, h - (e < 0.5 ? 0.3 : e < 2.5 ? 0.3 * (1 - (e - 0.5) / 2) : 0), z); uv.push(x, z); // tuck the ground under the asphalt
      const zn = zone(x, z, h); tc.copy(TINTS[zn] || TINTS[1]).multiplyScalar(0.9 + ((i * 7 + j * 13) % 5) * 0.05); cols.push(tc.r, tc.g, tc.b);
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1;
      const cx = tx + (i + 0.5) * step, cz = tz + (j + 0.5) * step, zn = zone(cx, cz, (pos[a * 3 + 1] + pos[d * 3 + 1]) / 2);
      if (G.hide && G.hide(cx, cz)) continue; // (arc 2: no ground under the pier's deck)
      groups[zn === 0 ? 0 : 1].push(a, c, b, b, c, d);
    }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
    const idx = []; let start = 0;
    groups.forEach((g, k) => { if (g.length) { geo.addGroup(start, g.length, k); idx.push(...g); start += g.length; } });
    geo.setIndex(idx); geo.computeVertexNormals();
    group.add(new T.Mesh(geo, mats));
  }
  return group;
}
