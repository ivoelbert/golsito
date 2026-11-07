/* finale2.js — arc 2's ending: win La Gran Exhibición and the Pistón Cohete does what it says.
     crouch (the pumps spool up) → the hop → it doesn't come down: the car rockets up past the palms, the clouds, the blue
     → the sky goes black, the stars come out, the coast becomes a planet → the little car floats up there, still dancing
     → the end screen. reset() puts everything back (Keep cruising). */
import * as THREE from 'three';
import { PS1 } from '../engine/ps1.js';
import { stars } from '../world/sky.js';

const T = THREE;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function makeFinale2({ city, camera, player, vehicle, hyd, audio, onStart, onEnd }) {
  const e = city.env, sky = city.sky;
  // space: a black shell + stars riding with the sky (they follow the camera), and the planet under you
  const space = new T.Group(); space.visible = false;
  const shellMat = PS1.mat(e, { color: 0x03030c, lit: false, fog: 0, side: T.BackSide, transparent: true, opacity: 0, depthWrite: false });
  const shell = new T.Mesh(new T.SphereGeometry(300, 16, 12), shellMat); shell.renderOrder = -8; shell.frustumCulled = false; space.add(shell);
  const st = stars(600, 288, 9); st.material.opacity = 0; space.add(st);
  sky.far.add(space);
  const R = 9000, planet = new T.Mesh(new T.SphereGeometry(R, 64, 40), PS1.mat(e, { color: 0x2f74b0, lit: false, fog: 0 }));
  const halo = new T.Mesh(new T.SphereGeometry(R * 1.012, 64, 40), PS1.mat(e, { color: 0x6ab8ff, lit: false, fog: 0, side: T.BackSide, transparent: true, opacity: 0.35, depthWrite: false }));
  planet.visible = halo.visible = false; city.scene.add(planet, halo);
  const title = document.createElement('div'); title.className = 'space-title'; title.innerHTML = '¡BRINCO ESPACIAL!<small>Santa Llanta, we have a hop.</small>'; title.hidden = true; document.getElementById('ui').appendChild(title);

  let phase = 'off', t = 0, x0 = 0, z0 = 0, y0 = 0, hd = 0, y = 0, vy = 0, fog = null, nextMove = 0, away = 0;
  const api = {
    get phase() { return phase; },
    get active() { return phase !== 'off'; },
    // from: the judges (the camera starts on the other side of the car, so they're in the shot)
    start(from) {
      phase = 'crouch'; t = 0; x0 = vehicle.x; z0 = vehicle.z; y0 = vehicle.y; hd = vehicle.heading; y = y0; vy = 0;
      away = from ? Math.atan2(z0 - from.z, x0 - from.x) : hd + 1.2;
      fog = { near: e.u.uFogNear.value, far: e.u.uFogFar.value };
      planet.position.set(x0, -R - 0.6, z0); halo.position.copy(planet.position);
      camera.far = 40000; camera.updateProjectionMatrix(); // (the planet is kilometers away)
      onStart?.(); audio.horn(false);
    },
    // the camera is on rails while this plays
    cine(dt) {
      t += dt;
      const P = player;
      if (phase === 'crouch') {
        // the pumps spool up: the car squats and shakes
        P.root.position.set(x0, y0, z0); P.root.rotation.y = hd; P.tilt.rotation.set((Math.random() - 0.5) * 0.02, 0, (Math.random() - 0.5) * 0.02); P.tilt.position.y = -0.08 * Math.min(1, t);
        P.flame(0.6 + Math.random() * 0.6); audio.quake(Math.min(0.5, t * 0.4));
        const a = 0.25 * t; camera.position.set(x0 + Math.cos(away + a) * 11, y0 + 3.2, z0 + Math.sin(away + a) * 11); camera.lookAt(x0, y0 + 1, z0);
        if (t > 1.6) { phase = 'rise'; t = 0; vy = 14; audio.boom(); hyd.kick('H', 1.5); }
        return;
      }
      if (phase === 'rise') {
        vy += (t < 9 ? 22 : -vy * 0.9) * dt; y += vy * dt;                                   // a rocket, then it eases off up there
        P.root.position.set(x0, y, z0); P.root.rotation.y = hd + t * 0.15; P.tilt.rotation.set(Math.sin(t * 2) * 0.05, 0, Math.sin(t * 1.3) * 0.06); P.tilt.position.y = 0;
        P.flame(1.3 + Math.random() * 0.5); audio.quake(Math.max(0, 0.6 - t * 0.04));
        // first you watch it go from the ground, then you chase it up
        const h = y - y0, cy = t < 1.8 ? y0 + 2.5 : y - 5 - 6 * smooth(2, 8, t), ca = away + 0.4 + t * 0.1, cr = t < 1.8 ? 13 : 16;
        camera.position.set(x0 + Math.cos(ca) * cr, cy, z0 + Math.sin(ca) * cr); camera.lookAt(x0, y + 0.8, z0);
        // the blue goes black, the coast curves into a planet
        const k = smooth(150, 1400, h); space.visible = k > 0.01; shellMat.uniforms.uOpacity.value = k; st.material.opacity = k;
        if (sky.clouds) sky.clouds.visible = k < 0.45;
        if (sky.sea) sky.sea.visible = h < 380; planet.visible = halo.visible = h > 300;
        e.u.uFogNear.value = fog.near + h * 1.2; e.u.uFogFar.value = fog.far + h * 5;
        if (t > 12.5) { phase = 'space'; t = 0; audio.quake(0); nextMove = 0; title.hidden = false; }
        return;
      }
      if (phase === 'space') {
        // floating up there, still hitting switches
        y += Math.sin(t * 0.8) * 0.02; P.root.position.set(x0, y, z0); P.root.rotation.y += dt * 0.35; P.tilt.rotation.set(0, 0, 0); P.tilt.position.y = 0;
        if ((nextMove -= dt) < 0) { nextMove = 0.45; hyd.kick('UDLR'[Math.floor(Math.random() * 4)], 1); }
        hyd.update(dt); hyd.apply(P); P.flame(0.25);
        const ca = hd + 2 + t * 0.25; camera.position.set(x0 + Math.cos(ca) * 9, y + 2.5, z0 + Math.sin(ca) * 9); camera.lookAt(x0, y + 0.5, z0);
        if (t > 6.5) { phase = 'end'; title.hidden = true; onEnd?.(); }
      }
    },
    reset(place) {
      phase = 'off'; space.visible = false; planet.visible = halo.visible = false; title.hidden = true;
      if (sky.clouds) sky.clouds.visible = true; if (sky.sea) sky.sea.visible = true;
      if (fog) { e.u.uFogNear.value = fog.near; e.u.uFogFar.value = fog.far; }
      audio.quake(0); player.flame(0); hyd.reset(); player.root.rotation.y = hd; camera.far = 900; camera.updateProjectionMatrix();
      if (place) vehicle.place(place.x, place.z, place.heading); else vehicle.place(x0, z0, hd);
    },
  };
  return api;
}
