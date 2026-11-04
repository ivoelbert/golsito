/* garage.js — the car picker set: your hatch on a wet corner outside the car audio shop. */
import * as THREE from 'three';
import { PS1 } from '../engine/ps1.js';
import { ASSETS } from '../engine/assets.js';
import { CARS } from '../engine/cars.js';
import { makeStreakBatch } from '../engine/streaks.js';

const T = THREE;
const uvScale = (geo, su, sv) => { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv); return geo; };

// Car + panel are laid out as one centered group. Returns the car's screen x (px) and the panel's left edge (px).
export function garageLayout(vw = innerWidth, vh = innerHeight) {
  if (vw < 900) return { carX: vw / 2, panelLeft: null };
  const half = 0.3 * vh, gap = 28, panelW = 380;
  let carX = Math.max(16 + half, (vw - (2 * half + gap + panelW)) / 2 + half), panelLeft = carX + half + gap;
  if (panelLeft + panelW > vw - 16) { panelLeft = vw - 16 - panelW; carX = Math.min(carX, panelLeft - gap - half); }
  return { carX, panelLeft };
}

export function buildGarage(cfg) {
  const A = ASSETS, TX = A.TX;
  const e = PS1.env({ ambient: 0x1e1236, sky: 0x4a3470, ground: 0x160a1a, fogColor: 0x1a0c26, fogNear: 14, fogFar: 60 });
  const scene = new T.Scene(), streaks = []; scene.background = new T.Color(0x1a0c26);
  const camera = new T.PerspectiveCamera(26, 16 / 9, 0.2, 200);
  scene.add(new T.Mesh(A.plane(60, 60, 30, 30, 6, 6), PS1.mat(e, { map: TX.asphalt })));
  const wall = new T.Mesh(A.boxGeo(34, 9, 1, 12), PS1.mat(e, { color: 0x3a2440 })); wall.position.set(0, 0, -9); scene.add(wall);
  const shop = new T.Mesh(uvScale(new T.PlaneGeometry(18, 4.5, 6, 2), 1.5, 0.75), PS1.mat(e, { map: TX.store, emap: TX.store, emBoost: 0.28, color: 0x6a5468 }));
  shop.position.set(0, 2.25, -8.45); scene.add(shop);
  const s1 = A.neonSign(e, 'Car Audio', '#ff3fa4', 10, { boost: 2.2 }); s1.position.set(0, 6.4, -8.4); scene.add(s1);
  const s2 = A.neonSign(e, 'SUBS · AMPS · 12V', '#2de2e6', 7, { font: '"Russo One", sans-serif', fill: true, scale: 0.5 }); s2.position.set(0, 5.05, -8.4); scene.add(s2);
  e.pool.push({ pos: new T.Vector3(0, 5.5, -5), color: new T.Color(0xff3fa4), range: 16, intensity: 0.9 });
  e.pool.push({ pos: new T.Vector3(0, 2, -6), color: new T.Color(0xffb070), range: 8, intensity: 0.4 });
  e.pool.push({ pos: new T.Vector3(5, 3, 4), color: new T.Color(0x2de2e6), range: 10, intensity: 0.35 });
  const st1 = A.streak(e, 0xff3fa4, 14, 4, 0.8); st1.position.set(0, 0.03, -8); scene.add(st1); streaks.push(st1);
  const st2 = A.streak(e, 0x2de2e6, 12, 3, 0.6); st2.position.set(0.5, 0.03, -8); scene.add(st2); streaks.push(st2);
  const L = A.lamp(e); L.g.position.set(-7.5, 0, -2); L.g.rotation.y = Math.PI; scene.add(L.g);
  L.g.updateMatrixWorld(); e.pool.push({ pos: L.head.clone().applyMatrix4(L.g.matrixWorld), color: new T.Color(0xffa040), range: 20, intensity: 0.8 });
  const p = A.palm(e, 8.5, 901); p.position.set(9, 0, -6); scene.add(p);
  const car = CARS.slot(e, cfg); scene.add(car.root); e.fixed.push(car.light);
  scene.updateMatrixWorld(true);
  const batch = makeStreakBatch(e, TX.streak, streaks.map((s) => { const v = new T.Vector3(); s.getWorldPosition(v); s.removeFromParent(); return { x: v.x, y: v.y, z: v.z, ...s.userData.streak }; })); scene.add(batch.mesh);
  const focus = new T.Vector3(0, 0, -2);
  let spin = 2.4, screenX = 0.5;
  return {
    scene, camera, env: e, focus, car,
    drag(dx) { spin += dx; },
    // where on screen (0..1) the car should sit; the projection is shifted so the UI can sit right next to it
    setScreenX(fx) { screenX = fx; },
    update(t, dt) {
      spin += dt * 0.3; car.root.rotation.y = spin; car.sync();
      camera.position.set(10.3, 2.6 + Math.sin(t * 0.4) * 0.05, 12.4); camera.lookAt(0, 0.62, 0);
      camera.updateProjectionMatrix(); camera.projectionMatrix.elements[8] = -2 * (screenX - 0.5);
      batch.update(camera);
    },
  };
}
