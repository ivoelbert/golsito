/* merge.js — bake a static group of meshes into one mesh per material (fewer draw calls).
   Sprites, Points and anything with userData.keep (and their children) are kept as separate objects. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const ATTRS = ['position', 'normal', 'uv', 'color'];

function slice(geo, start, count) {
  const g = new THREE.BufferGeometry();
  for (const k of ATTRS) {
    const a = geo.attributes[k];
    g.setAttribute(k, new THREE.BufferAttribute(a.array.slice(start * a.itemSize, (start + count) * a.itemSize), a.itemSize));
  }
  return g;
}

function prep(mesh, rel) {
  let geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  geo.applyMatrix4(rel);
  if (!geo.attributes.normal) geo.computeVertexNormals();
  if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
  if (!geo.attributes.color || geo.attributes.color.itemSize !== 3) geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(1), 3));
  for (const k of Object.keys(geo.attributes)) if (!ATTRS.includes(k)) geo.deleteAttribute(k);
  return geo;
}

export function mergeStatic(group) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const buckets = new Map(), keep = [];
  const push = (m, g) => { if (!buckets.has(m)) buckets.set(m, []); buckets.get(m).push(g); };
  const visit = (o) => {
    for (const c of o.children) {
      if (c.userData.keep || c.userData.streak || c.isSprite || c.isPoints) { keep.push(c); continue; }
      if (c.isMesh) {
        const rel = new THREE.Matrix4().multiplyMatrices(inv, c.matrixWorld);
        const geo = prep(c, rel);
        if (Array.isArray(c.material)) {
          if (geo.groups.length) for (const gr of geo.groups) push(c.material[gr.materialIndex], slice(geo, gr.start, Math.min(gr.count, geo.attributes.position.count - gr.start)));
          else push(c.material[0], geo);
        } else push(c.material, geo);
      }
      visit(c);
    }
  };
  visit(group);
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
