/* merge.js — bake a static group of meshes into one mesh per material (fewer draw calls).
   Sprites, Points and anything with userData.keep (and their children) are kept as separate objects.
   With { bld: true }, meshes under a group tagged userData.bld = [lowest y, center x, center z, seed] get an aBld
   attribute and a USE_BLD variant of their material, so the finale's earthquake can knock each building down on its own. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PS1 } from './ps1.js';

const ATTRS = ['position', 'normal', 'uv', 'color'], ATTRS_BLD = [...ATTRS, 'aBld'];

function slice(geo, start, count) {
  const g = new THREE.BufferGeometry();
  for (const k of Object.keys(geo.attributes)) {
    const a = geo.attributes[k];
    g.setAttribute(k, new THREE.BufferAttribute(a.array.slice(start * a.itemSize, (start + count) * a.itemSize), a.itemSize));
  }
  return g;
}

function prep(mesh, rel, bld) {
  let geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  geo.applyMatrix4(rel);
  if (!geo.attributes.normal) geo.computeVertexNormals();
  if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
  if (!geo.attributes.color || geo.attributes.color.itemSize !== 3) geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(1), 3));
  if (bld) { const n = geo.attributes.position.count, a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set(bld, i * 4); geo.setAttribute('aBld', new THREE.BufferAttribute(a, 4)); }
  const keepAttrs = bld ? ATTRS_BLD : ATTRS;
  for (const k of Object.keys(geo.attributes)) if (!keepAttrs.includes(k)) geo.deleteAttribute(k);
  return geo;
}
const canQuake = (m) => m.isShaderMaterial && m.vertexShader.includes('USE_BLD');

export function mergeStatic(group, opt = {}) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const buckets = new Map(), keep = [];
  const push = (m, g) => { if (!buckets.has(m)) buckets.set(m, []); buckets.get(m).push(g); };
  const visit = (o, bld) => {
    for (const c of o.children) {
      const b = opt.bld ? c.userData.bld || bld : null;
      if (c.userData.keep || c.userData.streak || c.isSprite || c.isPoints) { if (b) c.userData.bldOf = b; keep.push(c); continue; }
      if (c.isMesh) {
        const rel = new THREE.Matrix4().multiplyMatrices(inv, c.matrixWorld);
        const mats = Array.isArray(c.material) ? c.material : [c.material];
        const tagged = b && mats.every(canQuake), geo = prep(c, rel, tagged ? b : null);
        const M = (m) => (tagged ? PS1.variant(m, 'bld', { USE_BLD: '' }) : m);
        if (Array.isArray(c.material)) {
          if (geo.groups.length) for (const gr of geo.groups) push(M(c.material[gr.materialIndex]), slice(geo, gr.start, Math.min(gr.count, geo.attributes.position.count - gr.start)));
          else push(M(c.material[0]), geo);
        } else push(M(c.material), geo);
      }
      visit(c, b);
    }
  };
  visit(group, null);
  for (const k of keep) {
    const rel = new THREE.Matrix4().multiplyMatrices(inv, k.matrixWorld);
    k.removeFromParent(); rel.decompose(k.position, k.quaternion, k.scale);
  }
  group.clear();
  for (const [m, geos] of buckets) {
    const merged = mergeGeometries(geos.map((g) => { g.clearGroups(); return g; }), false);
    if (merged) group.add(new THREE.Mesh(merged, m));
  }
  for (const k of keep) group.add(k);
  return group;
}
