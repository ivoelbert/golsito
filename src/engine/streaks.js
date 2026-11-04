/* streaks.js — all wet-road light reflections in ONE dynamic mesh (one draw call).
   Every frame, the streaks near the camera are written as quads lying on the road, stretched toward the camera. */
import * as THREE from 'three';
import { PS1 } from './ps1.js';

export function makeStreakBatch(e, tex, specs, max = 400) {
  const N = Math.min(max, specs.length), pos = new Float32Array(N * 12), col = new Float32Array(N * 12), uv = new Float32Array(N * 8), idx = [];
  for (let i = 0; i < N; i++) { uv.set([0, 1, 1, 1, 0, 0, 1, 0], i * 8); const a = i * 4; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * 12).map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
  const mesh = new THREE.Mesh(geo, PS1.mat(e, { map: tex, lit: false, additive: true, vertexColors: true, boost: 1, side: THREE.DoubleSide }));
  mesh.frustumCulled = false;
  const tmp = new THREE.Color(), near = [];
  return {
    mesh,
    update(cam, range = 140) {
      const cx = cam.position.x, cz = cam.position.z, r2 = range * range; near.length = 0;
      for (const s of specs) { const d = (s.x - cx) ** 2 + (s.z - cz) ** 2; if (d < r2) near.push(s); }
      let n = 0;
      for (const s of near) {
        if (n >= N) break;
        let dx = cx - s.x, dz = cz - s.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        const px = -dz * s.w / 2, pz = dx * s.w / 2, o = n * 12;
        pos[o] = s.x - px; pos[o + 1] = s.y; pos[o + 2] = s.z - pz;
        pos[o + 3] = s.x + px; pos[o + 4] = s.y; pos[o + 5] = s.z + pz;
        pos[o + 6] = s.x + dx * s.len - px; pos[o + 7] = s.y; pos[o + 8] = s.z + dz * s.len - pz;
        pos[o + 9] = s.x + dx * s.len + px; pos[o + 10] = s.y; pos[o + 11] = s.z + dz * s.len + pz;
        tmp.set(s.color).multiplyScalar(s.boost);
        for (let k = 0; k < 4; k++) { col[o + k * 3] = tmp.r; col[o + k * 3 + 1] = tmp.g; col[o + k * 3 + 2] = tmp.b; }
        n++;
      }
      geo.setDrawRange(0, n * 6);
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
    },
  };
}
