/* people.js — little crowds around the city. Everyone here loves loud, saturated bass:
   park next to a group with your music loud enough and they dance, cheer and pay. Each group has a minimum loudness;
   the louder they want it, the more they pay. All people are drawn with 5 instanced meshes (one per body part). */
import * as THREE from 'three';
import { PS1 } from '../engine/ps1.js';
import { ASSETS } from '../engine/assets.js';
import { heightAt, roadAt, slopeAt, districtAt, roads } from './terrain.js';
import { PLAZA, MIRADOR, FARO, STRIP, ALTO, coastX } from './plan.js';

const T = THREE;
export const GROUP_KINDS = {
  surfers: { name: 'Surfers', range: [104, 110], roles: ['Surfer', 'Lifeguard', 'Beach kid'], color: '#2de2e6',
    shirts: ['#2de2e6', '#ffd23a', '#ff8a3a', '#f4f0ea'], pants: ['#2e86de', '#e84393', '#27ae60'], hair: ['#3a2418', '#d8b060', '#1a1418'] },
  turistas: { name: 'Tourists', range: [108, 114], roles: ['Tourist', 'Tourist', 'Photographer'], color: '#ffd23a',
    shirts: ['#ff9ad5', '#a8e6cf', '#ffd2b0', '#f6f1e7'], pants: ['#d8c8a0', '#5a6a8a'], hair: ['#d8b060', '#8a5a3a', '#1a1418'] },
  abuelas: { name: 'Abuelas', range: [112, 118], roles: ['Grandma', 'Grandpa', 'Neighbor'], color: '#c89af0', old: true,
    shirts: ['#b07ae8', '#c8242c', '#6a8a5a', '#e8c8d8'], pants: ['#4a4458', '#2a2236'], hair: ['#d8d8e0', '#b8b8c4'] },
  kiosco: { name: 'Kiosk crew', range: [121, 126], roles: ['Kiosk girl', 'Delivery guy', 'Student'], color: '#9bff6a',
    shirts: ['#27ae60', '#f2c12e', '#e8452c', '#2e86de'], pants: ['#2a2236', '#3a4a6a', '#5a4a3a'], hair: ['#1a1418', '#3a2418', '#8a3a2a'] },
  cumbia: { name: 'Cumbia kids', range: [124, 132], roles: ['Cumbia fan', 'Dancer', 'Hype man'], color: '#ff8a3a',
    shirts: ['#6ab8ff', '#f4f0ea', '#e8452c', '#ffd23a'], pants: ['#1a1a22', '#2a2236'], hair: ['#1a1418', '#2a1810'] },
  bailanta: { name: 'Bailanta crew', range: [128, 136], roles: ['Bouncer', 'Dancer', 'Promoter'], color: '#ff4fa3',
    shirts: ['#18161c', '#ff4fa3', '#b070ff', '#2de2e6'], pants: ['#18161c', '#2a2236'], hair: ['#1a1418', '#d8b060', '#ff4fa3'] },
  mirador: { name: 'Car meet', range: [132, 140], roles: ['Car meet guy', 'Tuner', 'Couple'], color: '#b070ff',
    shirts: ['#18161c', '#c8242c', '#f4f0ea', '#2a2a3a'], pants: ['#3a4a6a', '#18161c'], hair: ['#1a1418', '#3a2418'] },
  puerto: { name: 'Port workers', range: [136, 144], roles: ['Port worker', 'Crane operator', 'Forklift guy'], color: '#ffa53a',
    shirts: ['#ff8a1a', '#f2e21a', '#ff8a1a'], pants: ['#2a3a5a', '#3a3a44'], hair: ['#1a1418', '#5a5a64', '#3a2418'] },
  antena: { name: 'FM Bolinha crew', range: [145, 150], roles: ['DJ', 'Radio host', 'Sound tech'], color: '#ff4fa3',
    shirts: ['#18161c', '#ff4fa3', '#18161c'], pants: ['#18161c'], hair: ['#1a1418', '#ff4fa3', '#2de2e6'] },
};
const SKIN = ['#f1c8a8', '#e0b090', '#c8906a', '#a86a48', '#7a4a32'];

export const LINES = {
  accept: ['¡Eso! Now THAT is a sound system!', 'Dale, dale, dale! Turn it up even more!', 'My ribs are vibrating, che! I love it!', '¡Qué temazo! Here, take some money!',
    'Mamá mía, the windows are shaking!', 'OK, you can park here. Forever.', 'This is the loudest car in the barrio!', '¡Ahí está! THAT is how bass should feel!'],
  reject: ['Is the radio even on? We party at {T} dB, minimum.', "My grandma's kitchen radio is louder than that.", 'Eh... come back when it hurts, amigo. {T} dB.',
    'That\'s it? I can still hear my own thoughts. Gross.', "Turn it up! We don't get up for less than {T} dB.", 'Cute. Now make it {T} dB and we talk.'],
  stop: ['Hey! Who killed the party?', 'Noooo, put it back!', "Why'd you stop?! It was perfect!", 'Ehh, the bass! Where did the bass go?'],
  static: ["That's just static, che. Tune a real station.", 'Is that... noise? We love noise, but not THAT noise.', 'Static? Really? Find a station, loco.'],
  again: ['You again! Still sounds amazing.', 'We already paid you, but keep it coming!', 'Free show! Love it.'],
};
const pick = (r, a) => a[Math.floor(r() * a.length)];
export const rewardFor = (thr) => Math.round(((thr - 96) * 3.6) / 5) * 5;

export function buildCrowds(scene, env, col, hooks) {
  const A = ASSETS, rnd = A.rng(4321), groups = [], people = [];

  /* ---------- where they hang out (each spot is nudged to the nearest clear sidewalk) ---------- */
  const shore = (z, off) => [coastX(z) + off, z];
  const antennaRoad = roads.find((r) => r.name === 'Subida Barrio Alto'), aEnd = antennaRoad.pts[antennaRoad.pts.length - 1];
  const SPOTS = [
    ['surfers', ...shore(-230, 16)], ['surfers', ...shore(-20, 18)], ['surfers', ...shore(150, 16)],
    ['turistas', ...shore(-150, 31)], ['turistas', ...shore(90, 31)], ['turistas', FARO.x + 14, FARO.z + 12],
    ['abuelas', -150, -240], ['abuelas', -64, -314], ['abuelas', ...shore(-60, 31)],
    ['kiosco', 40, -130], ['kiosco', 80, 30], ['kiosco', -190, 120], ['kiosco', STRIP.x + 18, STRIP.z0 - 10],
    ['cumbia', 30, -240], ['cumbia', -100, -300],
    ['bailanta', PLAZA.x - 34, PLAZA.z + 20], ['bailanta', PLAZA.x - 34, PLAZA.z - 20],
    ['mirador', MIRADOR.x - 8, MIRADOR.z + 10], ['mirador', MIRADOR.x + 6, MIRADOR.z - 12],
    ['puerto', -334, -384], ['puerto', -334, -420],
    ['antena', aEnd.x + (ALTO.x - aEnd.x) * 0.4 + 8, aEnd.z + (ALTO.z - aEnd.z) * 0.4 + 6],
  ];
  const clearOf = (x, z, rad) => {
    for (const s of col.query(x, z, rad + 2)) {
      if (s.type === 'box') { const px = Math.max(s.x0, Math.min(x, s.x1)), pz = Math.max(s.z0, Math.min(z, s.z1)); if (Math.hypot(x - px, z - pz) < rad + 0.6) return false; }
      else if (s.type === 'circle') { if (Math.hypot(x - s.x, z - s.z) < rad + s.r + 0.4) return false; }
      else { const sx = s.x2 - s.x1, sz = s.z2 - s.z1, L2 = sx * sx + sz * sz || 1, t = Math.max(0, Math.min(1, ((x - s.x1) * sx + (z - s.z1) * sz) / L2)); if (Math.hypot(x - s.x1 - sx * t, z - s.z1 - sz * t) < rad + s.r + 0.4) return false; }
    }
    return true;
  };
  const ok = (x, z, rad) => roadAt(x, z).edge > rad + 1.2 && heightAt(x, z) > 0.35 && districtAt(x, z) !== 'sea' && slopeAt(x, z) < 0.18 && clearOf(x, z, rad)
    && groups.every((g) => Math.hypot(g.x - x, g.z - z) > 26); // groups don't share a block of sidewalk
  const findSpot = (x, z, rad) => {
    for (let r = 0; r <= 40; r += 2) {
      const n = r ? Math.max(12, Math.round(r * 1.5)) : 1;
      for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (ok(px, pz, rad)) return [px, pz]; }
    }
    console.warn('crowd spot not found near', Math.round(x), Math.round(z)); return null;
  };

  for (const [kind, x0, z0] of SPOTS) {
    const K = GROUP_KINDS[kind], n = 3 + Math.floor(rnd() * 4), ring = 1.5 + n * 0.18, spot = findSpot(x0, z0, ring + 0.6);
    if (!spot) continue;
    const [x, z] = spot, thr = Math.round(K.range[0] + rnd() * (K.range[1] - K.range[0]));
    const g = { kind, K, x, z, y: heightAt(x, z), ring, threshold: thr, reward: rewardFor(thr), members: [], state: 'idle', hold: 0, low: 0, saidLow: false,
      paidUntil: 0, tips: 0, tipT: 0, cheer: 0, meh: 0, lastLine: '' };
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.4, px = x + Math.cos(a) * ring, pz = z + Math.sin(a) * ring;
      const p = { g, x: px, z: pz, y: heightAt(px, pz), yaw: Math.atan2(x - px, z - pz), ph: rnd() * 10, style: Math.floor(rnd() * 3), role: pick(rnd, K.roles), scale: K.old ? 0.94 : 0.92 + rnd() * 0.14,
        voice: { pitch: K.old ? 120 + rnd() * 60 : 150 + rnd() * 140, bright: 0.85 + rnd() * 0.4 },
        cols: { shirt: pick(rnd, K.shirts), pants: pick(rnd, K.pants), skin: pick(rnd, SKIN), hair: pick(rnd, K.hair), sleeve: rnd() < 0.5 } };
      g.members.push(p); people.push(p);
    }
    col.circle(x, z, ring + 0.5);
    groups.push(g);
  }

  /* ---------- the bodies: one instanced mesh per part ---------- */
  const N = people.length, mat = PS1.mat(env, { color: 0xffffff });
  const part = (geo, count) => { const m = new T.InstancedMesh(geo, mat, count); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.frustumCulled = false; scene.add(m); return m; };
  const legs = part(new T.BoxGeometry(0.17, 0.86, 0.2).translate(0, -0.43, 0), N * 2), arms = part(new T.BoxGeometry(0.12, 0.62, 0.14).translate(0, -0.31, 0), N * 2);
  const torsos = part(new T.BoxGeometry(0.48, 0.62, 0.26).translate(0, 0.31, 0), N), heads = part(new T.BoxGeometry(0.28, 0.3, 0.28).translate(0, 0.15, 0), N);
  const hairs = part(new T.BoxGeometry(0.31, 0.11, 0.31).translate(0, 0.32, -0.01), N);
  const c = new T.Color();
  people.forEach((p, i) => {
    const cl = p.cols;
    torsos.setColorAt(i, c.set(cl.shirt)); heads.setColorAt(i, c.set(cl.skin)); hairs.setColorAt(i, c.set(cl.hair));
    for (const s of [0, 1]) { legs.setColorAt(i * 2 + s, c.set(cl.pants)); arms.setColorAt(i * 2 + s, c.set(cl.sleeve ? cl.shirt : cl.skin)); }
  });
  [legs, arms, torsos, heads, hairs].forEach((m) => (m.instanceColor.needsUpdate = true));

  // pose → matrices
  const M = new T.Matrix4(), B = new T.Matrix4(), TO = new T.Matrix4(), H = new T.Matrix4(), tmp = new T.Matrix4(), q = new T.Quaternion(), e3 = new T.Euler(), v = new T.Vector3(), one = new T.Vector3(1, 1, 1), sc = new T.Vector3();
  const local = (out, x, y, z, rx, ry, rz, order = 'XYZ') => { e3.set(rx, ry, rz, order); q.setFromEuler(e3); return out.compose(v.set(x, y, z), q, one); };
  function pose(i, p, o) {
    e3.set(0, o.yaw, o.sway, 'YXZ'); q.setFromEuler(e3); B.compose(v.set(p.x, p.y + o.bounce, p.z), q, sc.set(p.scale, p.scale, p.scale));
    TO.multiplyMatrices(B, local(tmp, 0, 0.86, 0, o.lean, o.twist, 0));
    torsos.setMatrixAt(i, TO);
    H.multiplyMatrices(TO, local(tmp, 0, 0.62, 0, o.headX, o.headY, 0)); heads.setMatrixAt(i, H); hairs.setMatrixAt(i, H);
    for (const s of [0, 1]) {
      const sd = s ? 1 : -1;
      M.multiplyMatrices(TO, local(tmp, sd * 0.31, 0.58, 0, s ? o.armR : o.armL, 0, sd * (s ? o.outR : o.outL))); arms.setMatrixAt(i * 2 + s, M);
      M.multiplyMatrices(B, local(tmp, sd * 0.1, 0.86, 0, s ? o.legR : o.legL, 0, 0)); legs.setMatrixAt(i * 2 + s, M);
    }
  }
  const O = { yaw: 0, sway: 0, bounce: 0, lean: 0, twist: 0, headX: 0, headY: 0, armL: 0, armR: 0, outL: 0.08, outR: 0.08, legL: 0, legR: 0 };
  const face = (p, tx, tz, k) => { const want = Math.atan2(tx - p.x, tz - p.z); let d = want - p.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); p.yaw += d * k; };

  function animate(p, i, t, dt, carX, carZ, beat) {
    const g = p.g, ph = p.ph; Object.assign(O, { sway: 0, bounce: 0, lean: 0, twist: 0, headX: 0, headY: 0, armL: 0, armR: 0, outL: 0.08, outR: 0.08, legL: 0, legR: 0 });
    if (g.state === 'dance') {
      face(p, carX, carZ, Math.min(1, dt * 2));
      const b = beat * Math.PI + ph, hop = Math.abs(Math.sin(b));
      O.bounce = hop * (g.cheer > 0 ? 0.32 : 0.12); O.sway = Math.sin(b) * 0.12; O.twist = Math.sin(b * 0.5) * 0.35; O.headX = -0.15 + hop * 0.2;
      if (p.style === 0 || g.cheer > 0) { O.armL = -2.7 + Math.sin(b) * 0.35; O.armR = -2.7 - Math.sin(b) * 0.35; O.outL = O.outR = 0.3; }     // raise the roof
      else if (p.style === 1) { O.armL = -1.1 + Math.sin(b) * 0.5; O.armR = -1.1 - Math.sin(b) * 0.5; O.outL = O.outR = 0.25; }               // cumbia arms
      else { O.armR = -2.6 + Math.sin(b * 2) * 0.3; O.outR = 0.2; O.armL = -0.4; }                                                              // point at the sky
      O.legL = Math.sin(b) * 0.35; O.legR = -Math.sin(b) * 0.35;
    } else if (g.state === 'listen') {
      face(p, carX, carZ, Math.min(1, dt * 2.5));
      O.armL = O.armR = -1.05; O.outL = O.outR = -0.55; O.headX = Math.sin(t * 2.2 + ph) * 0.05;                                                // arms crossed, judging
      if (g.meh > 0) O.headY = Math.sin(t * 14 + ph) * 0.35;                                                                                    // shaking their head
    } else {
      face(p, g.x, g.z, Math.min(1, dt * 1.5));
      O.sway = Math.sin(t * 1.3 + ph) * 0.03; O.headY = Math.sin(t * 0.7 + ph) * 0.4;
      const talk = Math.sin(t * 0.9 + ph * 3) > 0.6; if (talk) { O.armR = -0.6 - Math.sin(t * 7 + ph) * 0.25; O.outR = 0.2; }
    }
    O.yaw = p.yaw; pose(i, p, O);
  }
  people.forEach((p, i) => { Object.assign(O, { yaw: 0 }); pose(i, p, { ...O, yaw: p.yaw }); });

  /* ---------- the rules ---------- */
  const say = (g, type) => {
    const pool = LINES[type]; let line = pick(Math.random, pool); if (pool.length > 1) while (line === g.lastLine) line = pick(Math.random, pool);
    g.lastLine = line; const p = pick(Math.random, g.members);
    hooks.say({ who: `${p.role} · ${g.K.name}`, color: g.K.color, text: line.replace('{T}', g.threshold), voice: p.voice });
  };
  return {
    groups,
    // rating: { db, kind: 'music' | 'static' | 'mute' | 'silent' }
    update(t, dt, player, rating, bpm, camera) {
      const beat = (t * (bpm || 100)) / 60, cx = camera.position.x, cz = camera.position.z;
      for (const g of groups) {
        const dx = (player ? player.x : 1e9) - g.x, dz = (player ? player.z : 1e9) - g.z, d = Math.hypot(dx, dz);
        const eff = rating.db > 0 ? rating.db - 20 * Math.log10(Math.max(1, d / 7)) : 0;
        g.eff = eff; g.dist = d; g.cheer = Math.max(0, g.cheer - dt); g.meh = Math.max(0, g.meh - dt);
        const near = d < 24, loudEnough = rating.kind === 'music' && eff >= g.threshold;
        if (near) {
          if (loudEnough) { g.hold += dt; g.low = 0; } else { g.hold = 0; if (rating.kind !== 'silent') g.low += dt; }
          if (g.state !== 'dance' && g.hold > 1.2) { // they're in
            g.state = 'dance'; g.cheer = 1.2;
            if (t > g.paidUntil) { g.paidUntil = t + 240; g.tips = 3; g.tipT = 2.5; hooks.pay(g, g.reward); say(g, 'accept'); } else say(g, 'again');
          } else if (g.state === 'dance' && !loudEnough && g.low > 1.4) { g.state = 'listen'; g.meh = 1.2; say(g, 'stop'); g.saidLow = true; }
          else if (g.state !== 'dance' && g.low > 2.5 && !g.saidLow) { g.state = 'listen'; g.meh = 1.2; g.saidLow = true; say(g, rating.kind === 'static' ? 'static' : 'reject'); }
          else if (g.state === 'idle' && rating.db > 0) g.state = 'listen';
          if (g.state === 'dance' && g.tips > 0 && (g.tipT -= dt) < 0) { g.tips--; g.tipT = 2.5; hooks.pay(g, Math.max(5, Math.round((g.reward * 0.15) / 5) * 5)); }
        } else {
          g.hold = 0; g.low = 0;
          if (d > 34) { if (g.state !== 'idle') g.state = 'idle'; if (d > 45) g.saidLow = false; }
          if (g.state === 'dance' && !loudEnough) g.state = 'idle';
        }
      }
      // animate whoever is near the camera
      people.forEach((p, i) => { if ((p.x - cx) ** 2 + (p.z - cz) ** 2 < 170 * 170) animate(p, i, t, dt, player ? player.x : p.g.x, player ? player.z : p.g.z, beat); });
      [legs, arms, torsos, heads, hairs].forEach((m) => (m.instanceMatrix.needsUpdate = true));
    },
  };
}
