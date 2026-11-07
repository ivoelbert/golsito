/* traffic.js — cars driving the real street graph: right-hand lanes, a random way out at each junction
   (straight is likelier), counter-clockwise around the roundabout, U-turns at dead ends, red lights,
   and they stop (and honk) for you. */
import * as THREE from 'three';
import { ASSETS } from '../engine/assets.js';
import { mergeStatic } from '../engine/merge.js';
import { roads, nodes, roadPoint, heightAt } from '../world/terrain.js';
import { PLAZA } from '../world/plan.js';

const COLORS = [[0xffc233, true], [0x3a6bd5], [0xe4e0ea], [0xc8242c], [0x2a8a5a], [0x18161c], [0xffc233, true], [0x8a8a96], [0xd8c8a0]];
// a traffic car in two draw calls: everything lit shares one vertex-colored material, the lamps another
function lightSedan(e, color, taxi) {
  const A = ASSETS, lit = A.cm(e, 'carLit', { vertexColors: true, emap: A.TX.gloss, emBoost: 0.3, ry: 1 / 1.5 }), glow = A.cm(e, 'carGlow', { vertexColors: true, lit: false, boost: 2 });
  const parts = [[1.8, 0.62, 4.6, 0, 0.62, 0, color, lit], [1.6, 0.5, 2.3, 0, 1.18, 0.2, 0x0b0a18, lit], [1.62, 0.05, 2.0, 0, 1.44, 0.25, color, lit]];
  for (const s of [-1, 1]) parts.push([0.4, 0.14, 0.05, s * 0.6, 0.78, 2.31, 0xff1f2a, glow], [0.4, 0.14, 0.05, s * 0.6, 0.72, -2.31, 0xfff2d0, glow]);
  for (const [x, z] of [[-0.85, 1.4], [0.85, 1.4], [-0.85, -1.4], [0.85, -1.4]]) parts.push([0.2, 0.66, 0.66, x, 0.33, z, 0x111015, lit]);
  if (taxi) parts.push([0.7, 0.2, 0.25, 0, 1.56, 0.3, 0xfff3a0, glow]);
  const g = new THREE.Group();
  for (const m of [lit, glow]) {
    const geos = parts.filter((p) => p[7] === m).map(([sx, sy, sz, x, y, z, c]) => A.tint(new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z), c).toNonIndexed());
    g.add(new THREE.Mesh(mergeGeos(geos), m));
  }
  return g;
}
function mergeGeos(geos) {
  const out = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv', 'color']) {
    const size = geos[0].attributes[k].itemSize, arr = new Float32Array(geos.reduce((n, g) => n + g.attributes[k].array.length, 0)); let o = 0;
    for (const g of geos) { arr.set(g.attributes[k].array, o); o += g.attributes[k].array.length; }
    out.setAttribute(k, new THREE.BufferAttribute(arr, size));
  }
  return out;
}
const lanePoint = (r, s, dir, lane) => { const p = roadPoint(r, s); return { x: p.x - p.tz * dir * lane, z: p.z + p.tx * dir * lane, tx: p.tx * dir, tz: p.tz * dir }; };

export class Traffic {
  constructor(city, count = 24) {
    this.cars = []; this.lights = city.lights || []; this.lightState = city.lightState; const e = city.env, rnd = ASSETS.rng(31337);
    for (const r of roads) r.stops = nodes.flatMap((n) => n.members.filter((m) => m.r === r).map((m) => ({ s: m.s, n }))).sort((a, b) => a.s - b.s);
    const pool = roads.filter((r) => r.kind !== 'narrow' && r.K.traffic !== false && r.len > 120);
    for (let i = 0; i < count; i++) {
      const r = pool[i % pool.length], [color, taxi] = COLORS[i % COLORS.length];
      const g = lightSedan(e, color, taxi); city.scene.add(g);
      const cruise = r.kind === 'hill' ? 9 + rnd() * 3 : 10 + rnd() * 5;
      const c = { g, r, dir: rnd() < 0.5 ? 1 : -1, s: 20 + rnd() * (r.len - 40), v: cruise, cruise, x: 0, z: 0, h: 0, wait: 0, honk: 0, turn: null,
        shapes: [{ type: 'circle', r: 1.05, x: 0, z: 0, car: null }, { type: 'circle', r: 1.05, x: 0, z: 0, car: null }] };
      c.shapes.forEach((s) => (s.car = c)); this.cars.push(c); this.place(c);
    }
    const n = this.cars.length * 2, mk = (color, size) => {
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      const p = new THREE.Points(geo, new THREE.PointsMaterial({ map: ASSETS.TX.halo, size, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
      p.frustumCulled = false; city.scene.add(p); return geo.attributes.position;
    };
    this.tails = mk(0xff2a30, 1.2); this.heads = mk(0xfff0c0, 2.4); this.v = new THREE.Vector3(); this.rnd = rnd;
  }
  lane(r) { return r.K.lane; }
  // the next junction ahead of a car on its road
  nextStop(c) { const st = c.r.stops; if (c.dir > 0) { for (const q of st) if (q.s > c.s + 0.5) return q; } else for (let i = st.length - 1; i >= 0; i--) if (st[i].s < c.s - 0.5) return st[i]; return null; }
  // build a path through junction n from the current lane to (exit road, dir)
  turnPath(c, n, ex, edir, sIn, sOut) {
    const a = lanePoint(c.r, sIn, c.dir, this.lane(c.r)), b = lanePoint(ex.r, sOut, edir, this.lane(ex.r)), pts = [];
    if (n.round) {
      const R = (PLAZA?.r ?? 26) - 5.5, t0 = Math.atan2(a.z - n.z, a.x - n.x); let t1 = Math.atan2(b.z - n.z, b.x - n.x);
      while (t1 > t0 - 0.3) t1 -= Math.PI * 2; // counter-clockwise on the map = decreasing angle here
      pts.push([a.x, a.z]);
      for (let k = 1; k < 24; k++) { const t = t0 + ((t1 - t0) * k) / 24; pts.push([n.x + Math.cos(t) * R, n.z + Math.sin(t) * R]); }
      pts.push([b.x, b.z]);
    } else {
      const cx = n.x, cz = n.z;
      for (let k = 0; k <= 12; k++) { const t = k / 12, u = 1 - t; pts.push([u * u * a.x + 2 * u * t * cx + t * t * b.x, u * u * a.z + 2 * u * t * cz + t * t * b.z]); }
    }
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return { pts, cum, total: cum[cum.length - 1], d: 0, ex, edir, sOut };
  }
  chooseExit(c, q) {
    const n = q.n, opts = [];
    for (const m of n.members) for (const d of [1, -1]) {
      if (m.r === c.r && d === -c.dir) continue;                      // no U-turn
      const sOut = m.s + d * (n.clear + 1); if (sOut < 2 || sOut > m.r.len - 2) continue;
      if (m.r.kind === 'narrow') continue;
      const straight = m.r === c.r ? 3 : 1;
      for (let k = 0; k < straight; k++) opts.push({ m, d, sOut });
    }
    if (!opts.length) return null;
    return opts[Math.floor(this.rnd() * opts.length)];
  }
  place(c) {
    let x, z, tx, tz;
    if (c.turn) {
      const T_ = c.turn, s = Math.min(T_.d, T_.total); let i = 1; while (i < T_.cum.length - 1 && T_.cum[i] < s) i++;
      const a = T_.pts[i - 1], b = T_.pts[i], t = (s - T_.cum[i - 1]) / Math.max(1e-6, T_.cum[i] - T_.cum[i - 1]);
      x = a[0] + (b[0] - a[0]) * t; z = a[1] + (b[1] - a[1]) * t; tx = b[0] - a[0]; tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    } else ({ x, z, tx, tz } = lanePoint(c.r, c.s, c.dir, this.lane(c.r)));
    const h = Math.atan2(-tx, -tz); let d = h - c.h; d = Math.atan2(Math.sin(d), Math.cos(d)); c.h += d * 0.5; c.x = x; c.z = z;
    const fx = -Math.sin(c.h), fz = -Math.cos(c.h);
    const pitch = Math.atan((heightAt(x + fx * 1.4, z + fz * 1.4) - heightAt(x - fx * 1.4, z - fz * 1.4)) / 2.8);
    c.g.position.set(x, heightAt(x, z), z); c.g.rotation.set(pitch, c.h, 0, 'YXZ');
    c.shapes[0].x = x + fx * 1.3; c.shapes[0].z = z + fz * 1.3; c.shapes[1].x = x - fx * 1.3; c.shapes[1].z = z - fz * 1.3;
  }
  shapes() { const out = []; for (const c of this.cars) out.push(...c.shapes); return out; }
  update(dt, player, t = 0) {
    let honk = null; const L = this.lightState ? this.lightState(t) : null;
    for (const c of this.cars) {
      const fx = -Math.sin(c.h), fz = -Math.cos(c.h);
      const ahead = (x, z, len) => { const dx = x - c.x, dz = z - c.z, al = dx * fx + dz * fz, lat = Math.abs(dx * -fz + dz * fx); return al > 0 && al < len && lat < 2.4; };
      let block = player && ahead(player.x, player.z, 11);
      if (block) { c.honk += dt; if (c.honk > 1.6) { honk = c; c.honk = -2.5; } } else c.honk = Math.max(0, c.honk - dt);
      if (!block && c.wait < 3) for (const o of this.cars) if (o !== c && ahead(o.x, o.z, 8.5)) { block = true; break; }
      let target = block ? 0 : c.turn ? Math.min(c.cruise, 6.5) : c.cruise;
      if (!c.turn) {
        const q = this.nextStop(c);
        if (q) {
          const dist = (q.s - c.s) * c.dir - q.n.clear;
          if (dist < 22) target = Math.min(target, 4 + dist * 0.4);
          // red light: stop at the line
          const lit = L && this.lights.find((l) => Math.hypot(l.x - q.n.x, l.z - q.n.z) < 2);
          if (lit) { const axis = Math.abs(roadPoint(c.r, c.s).tz) > 0.7 ? L.ns : L.ew; if (axis !== 'g' && dist > 1.5 && dist < 30) target = Math.min(target, Math.max(0, (dist - 2) * 0.6)); }
          if (dist <= 0.3) {
            const ex = this.chooseExit(c, q);
            if (ex) c.turn = this.turnPath(c, q.n, ex.m, ex.d, q.s - c.dir * q.n.clear, ex.sOut);
            else c.turn = this.turnPath(c, q.n, { r: c.r, s: q.s }, -c.dir, q.s - c.dir * q.n.clear, q.s - c.dir * (q.n.clear + 2)); // dead end: U-turn
          }
        } else if ((c.dir > 0 && c.s > c.r.len - 6) || (c.dir < 0 && c.s < 6)) { // road ends with nothing: turn around
          c.turn = this.turnPath(c, { x: roadPoint(c.r, c.s).x, z: roadPoint(c.r, c.s).z }, { r: c.r }, -c.dir, c.s, c.s - c.dir * 4);
        }
      }
      c.wait = block ? c.wait + dt : 0;
      c.v += Math.max(-9 * dt, Math.min(2.5 * dt, target - c.v));
      if (c.turn) { c.turn.d += c.v * dt; if (c.turn.d >= c.turn.total) { c.r = c.turn.ex.r; c.dir = c.turn.edir; c.s = c.turn.sOut; c.turn = null; } }
      else c.s += c.v * dt * c.dir;
      this.place(c);
    }
    this.cars.forEach((c, i) => {
      c.g.updateMatrixWorld();
      for (const s of [0, 1]) {
        this.v.set(s ? 0.6 : -0.6, 0.78, 2.42).applyMatrix4(c.g.matrixWorld); this.tails.setXYZ(i * 2 + s, this.v.x, this.v.y, this.v.z);
        this.v.set(s ? 0.6 : -0.6, 0.72, -2.47).applyMatrix4(c.g.matrixWorld); this.heads.setXYZ(i * 2 + s, this.v.x, this.v.y, this.v.z);
      }
    });
    this.tails.needsUpdate = true; this.heads.needsUpdate = true;
    return honk;
  }
}
