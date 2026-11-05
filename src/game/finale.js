/* finale.js — the endgame.
   1. Your car becomes the loudest in the city → the FM Bolinha DJ gives you a mission: make every crowd dance.
   2. Then the FM crew up at the antenna wants it MAXED (full volume + trunk open), so the whole city can hear.
   3. Hold it for FINALE_HOLD seconds (the big green bar) and the earth starts to dance: the camera flies back and up,
      waves roll through the ground, buildings come down one by one (shader side: engine/ps1.js quake()), dust,
      lights failing, and a fade to white → the end screen. */
import * as THREE from 'three';
import { PLAZA } from '../world/plan.js';
import { heightAt } from '../world/terrain.js';

export const FINALE_HOLD = 14; // seconds (the crews' bars are 6)
const LEN = 25, FADE = 3.2;    // the earthquake; the fade to white starts at LEN - FADE
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const pick = (a) => a[Math.floor(Math.random() * a.length)];
// when a building gives up, and how long it takes to come down: the same formula as quake() in ps1.js
const collapseStart = (b, ep) => 1.5 + Math.hypot(b.x - ep.x, b.z - ep.z) / 70 + b.seed * 2.5;
const collapseLen = (b) => 1.8 + b.seed * 1.6;

const LINES = {
  notLoud: ['Nice ride. But FM Bolinha only puts the LOUDEST car in the city on the air. Come back maxed out.',
    "Cute. When yours is the loudest car in town, we'll talk.", "We only play the loudest car in the city. That's not you. Yet."],
  notAll: ['Loud, yes! But {N} crowds in this city still haven\'t danced for you. The WHOLE city first.',
    'Almost! Make the whole city dance first. {N} to go!', 'We go on air when every crowd in town is dancing. {N} left!'],
  vol: ['Turn it ALL the way up! The whole city has to hear this!', 'More! The knob goes further than that!', 'Volume! ALL of it!'],
  trunk: ['Open the trunk! Let those subs breathe!', 'The trunk! Open the trunk! (T)'],
  music: ['Music! Put a station on!', "Silence? Here? Put some music on!"],
  go: ["THAT'S IT! Hold it right there... the whole city is listening!"],
  feel: ['Can you feel that?! The ground is moving!'],
  drop: ["Don't stop now!! MAX IT!"],
};
const DJ = { who: 'DJ · FM Bolinha 97.3', color: '#ff4fa3', voice: { pitch: 125, bright: 1.15 } };

function dustLayer(scene) {
  const N = 260, pos = new Float32Array(N * 3), size = new Float32Array(N), alpha = new Float32Array(N), live = [];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1)); geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
  for (let i = 0; i < 9; i++) { // a lumpy puff
    const x = 32 + (Math.random() - 0.5) * 22, y = 32 + (Math.random() - 0.5) * 16, r = 12 + Math.random() * 14, gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(cv);
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: tex }, uColor: { value: new THREE.Color(0xa8889a) }, uScale: { value: 400 } },
    vertexShader: `attribute float aSize; attribute float aAlpha; uniform float uScale; varying float vA;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aSize * uScale / max(1.0, -mv.z); vA = aAlpha; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 uColor; varying float vA;
      void main() { float a = texture2D(map, gl_PointCoord).a * vA; if (a < 0.01) discard; gl_FragColor = vec4(uColor, a); }`,
    transparent: true, depthWrite: false,
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 5; scene.add(pts);
  let next = 0;
  return {
    spawn(x, y, z, s) { const i = next++ % N; live[i] = { x, y, z, s, age: 0, life: 4.5 + Math.random() * 2.5, rise: 1 + Math.random() * 2 }; },
    update(dt, camera) {
      mat.uniforms.uScale.value = 480 / (2 * Math.tan((camera.fov * Math.PI) / 360));
      for (let i = 0; i < N; i++) {
        const p = live[i]; if (!p) { alpha[i] = 0; continue; }
        p.age += dt; const k = p.age / p.life; if (k >= 1) { live[i] = null; alpha[i] = 0; continue; }
        pos[i * 3] = p.x; pos[i * 3 + 1] = p.y + p.age * p.rise; pos[i * 3 + 2] = p.z;
        size[i] = p.s * (0.5 + k * 1.3); alpha[i] = Math.min(1, p.age * 3) * (1 - k) ** 1.4 * 0.75;
      }
      geo.attributes.position.needsUpdate = geo.attributes.aSize.needsUpdate = geo.attributes.aAlpha.needsUpdate = true;
    },
    dispose() { scene.remove(pts); geo.dispose(); mat.dispose(); tex.dispose(); },
  };
}

// o: { city, crowds, camera, audio, hud, dialogue, player, vehicle, chase, onStart(), onEnd() }
export function makeFinale(o) {
  const { city, crowds, camera, audio, hud } = o, U = city.env.u;
  const fm = crowds.groups.find((g) => g.kind === 'antena');
  const glow0 = city.glowMats.map((m) => m.opacity);
  let phase = 'off', hold = 0, nagT = 0, said = {}, armed = true, q = 0, ep = null, away = null, dust = null, crashT = 0, queue = [], qi = 0, fade = null, base = null;
  const cam0 = new THREE.Vector3(), path = new THREE.Vector3(), look = new THREE.Vector3();

  function start() {
    phase = 'quake'; q = 0; qi = 0; crashT = 0;
    ep = { x: o.vehicle.x, y: o.vehicle.y, z: o.vehicle.z };
    const dx = ep.x - PLAZA.x, dz = ep.z - PLAZA.z, L = Math.hypot(dx, dz) || 1; away = { x: dx / L, z: dz / L };
    cam0.copy(camera.position);
    base = { near: U.uFogNear.value, far: U.uFogFar.value, camFar: camera.far, camNear: camera.near, fov: camera.fov };
    queue = city.buildings.map((b) => ({ b, at: collapseStart(b, ep) + collapseLen(b) * 0.35 })).sort((a, b) => a.at - b.at);
    dust = dustLayer(city.scene);
    fade = document.createElement('div'); fade.className = 'whiteout'; const ui = document.getElementById('ui'); if (ui) ui.before(fade); else document.body.appendChild(fade); // under the end screen
    crowds.everyone = true; hud.setBigBar(null); fm.tag = null;
    audio.boom(); o.onStart?.();
  }

  function cine(dt) {
    q += dt;
    const I = smooth(0, 14, q); // it keeps getting stronger
    U.uQuake.value.set(q, Math.max(0.001, I), ep.x, ep.z);
    // the camera flies back and up, faster and faster, swinging round a little; the city comes into view behind the car
    const qc = q < 15 ? q : 15 + (q - 15) * 0.5; // past 15 s it keeps going back, just slower (the city stays in frame)
    const D = 6 + 12 * (Math.exp(qc * 0.2) - 1), H = 2.4 + D * 0.7, ang = 0.5 * smooth(0, 22, q), ca = Math.cos(ang), sa = Math.sin(ang);
    path.set(ep.x + (away.x * ca - away.z * sa) * D, ep.y + H, ep.z + (away.x * sa + away.z * ca) * D);
    path.y = Math.max(path.y, heightAt(path.x, path.z) + 4);
    camera.position.lerpVectors(cam0, path, smooth(0, 2.5, q));
    const lk = smooth(1.5, 14, q) * 0.78;
    look.set(ep.x + (PLAZA.x - ep.x) * lk, ep.y + 1.2 + (heightAt(PLAZA.x, PLAZA.z) - ep.y) * lk, ep.z + (PLAZA.z - ep.z) * lk);
    const sh = I * (0.08 + D * 0.005);
    camera.position.x += Math.sin(q * 37) * sh; camera.position.y += Math.sin(q * 43 + 1) * sh; camera.position.z += Math.sin(q * 31 + 2) * sh;
    look.x += Math.sin(q * 29) * sh * 2; look.y += Math.sin(q * 41) * sh * 2;
    camera.lookAt(look);
    camera.fov = base.fov + (60 - base.fov) * smooth(0, 2, q); camera.far = Math.max(base.camFar, D * 2.4 + 1500); camera.near = Math.max(base.camNear, D * 0.02); camera.updateProjectionMatrix();
    U.uFogNear.value = base.near + D * 1.1; U.uFogFar.value = base.far + D * 2.8; city.sky.follow = smooth(0, 3, q); city.sky.seaDrop = 5 * I;
    // the power fails: street lights flicker and sag, signs blink out
    const flick = q > 3 && Math.random() < 0.12 * I ? 0.3 : 1, sag = 1 - smooth(9, 20, q) * 0.6;
    city.env.poolMul = flick * sag; U.uGlowMul.value = (q > 5 && Math.random() < 0.07 * I ? 0.45 : 1) * (1 - smooth(10, 21, q) * 0.4);
    city.glowMats.forEach((m, i) => (m.opacity = glow0[i] * flick * sag));
    // buildings coming down: dust, crashes, rooftop signs gone
    while (qi < queue.length && queue[qi].at <= q) {
      const { b } = queue[qi++]; dust.spawn(b.x, b.base + b.h * 0.3, b.z, 12 + b.h * 0.9);
      if (crashT <= 0) { audio.crash(5 + Math.random() * 9); crashT = 0.1 + Math.random() * 0.22; }
    }
    crashT -= dt;
    for (const k of city.kept) if (k.visible) { const [y, x, z, seed] = k.userData.bldOf, b = { x, z, seed }; if (q > collapseStart(b, ep) + collapseLen(b) * 0.25) k.visible = false; void y; }
    dust.update(dt, camera);
    // the car rattles on its springs
    o.player.tilt.position.y = Math.abs(Math.sin(q * 21)) * 0.09 * I; o.player.tilt.rotation.z = Math.sin(q * 17) * 0.025 * I;
    audio.quake(0.35 + 0.65 * I);
    const f = smooth(LEN - FADE, LEN, q); fade.style.opacity = f;
    if (q > LEN - FADE && !said.fade) { said.fade = true; audio.fadeTo(0, FADE); }
    if (q >= LEN) { phase = 'end'; audio.quake(0); o.onEnd?.(); }
  }

  return {
    get phase() { return phase; },
    get q() { return q; }, get hold() { return hold; },
    get fm() { return fm; },
    start, cine,
    // the DJ on the radio
    announce(kind, left) {
      const text = kind === 'loudest'
        ? `Attention, city! The loudest car in town is out there right now. Make EVERY crowd dance (${left} to go), then come up to the antenna on Barrio Alto.`
        : 'The WHOLE city is dancing! Now come up to the antenna on Barrio Alto. And bring it MAXED.';
      o.dialogue.say({ ...DJ, text });
    },
    // every frame while driving. s: { loudest, done, total, maxed, volOk, trunkOk, playing, maxVol }
    drive(dt, s) {
      if (!fm || phase !== 'off') return;
      const unlocked = s.loudest && s.done >= s.total, near = fm.inRange, hearing = near && s.playing;
      nagT -= dt;
      if (!unlocked) {
        hold = 0; fm.state = near && s.playing ? 'listen' : 'idle';
        fm.tag = { b: 'needs EVERYTHING', span: 'FM Bolinha crew · the finale', i: !s.loudest ? 'only the loudest car in the city' : `make the whole city dance · ${s.done}/${s.total}` };
        if (hearing && nagT < 0) { nagT = 12; crowds.talk(fm, !s.loudest ? pick(LINES.notLoud) : pick(LINES.notAll).replace('{N}', s.total - s.done)); }
        hud.setBigBar(null); return;
      }
      // right after an ending you're still parked there maxed out: turn it down (or drive off) before an encore
      if (!armed) {
        if (!s.maxed || !near) armed = true;
        else { fm.state = 'dance'; fm.tag = { b: 'LEGEND ✓', cls: 'dance', span: 'FM Bolinha crew', i: 'turn it down, then go again' }; hud.setBigBar(null); return; }
      }
      const why = !s.playing ? 'Music on!' : !s.volOk ? `Volume all the way up · ${s.maxVol}` : !s.trunkOk ? 'Open the trunk · T' : '';
      fm.tag = { b: s.maxed ? 'MAXED ✓' : 'MAX IT', cls: s.maxed ? 'dance' : near ? 'no' : 'no', span: 'FM Bolinha crew · the finale', i: !near ? 'come closer' : s.maxed ? 'hold it...' : why, p: near && hold > 0 ? hold / FINALE_HOLD : null };
      if (!near) { fm.state = 'idle'; hold = Math.max(0, hold - dt * 2); crowds.everyone = false; audio.quake(0); hud.setBigBar(null); return; }
      if (s.maxed) {
        fm.state = 'dance'; hold += dt;
        if (!said.go) { said.go = true; crowds.talk(fm, LINES.go[0]); }
        if (hold > FINALE_HOLD * 0.55 && !said.feel) { said.feel = true; crowds.talk(fm, LINES.feel[0]); }
        crowds.everyone = hold > 1.5; // the whole city joins in
        audio.quake(smooth(0.25, 1, hold / FINALE_HOLD) * 0.3);
        o.chase.bump(dt * (hold / FINALE_HOLD) * 0.5);
        hud.setBigBar(hold / FINALE_HOLD, 'THE WHOLE CITY IS LISTENING', 'hold it...', true);
        if (hold >= FINALE_HOLD) start();
      } else {
        fm.state = s.playing ? 'listen' : 'idle'; crowds.everyone = false; audio.quake(0);
        if (hold > 1 && !said.drop) { said.drop = true; crowds.talk(fm, LINES.drop[0]); }
        hold = Math.max(0, hold - dt * 2); if (hold === 0) said = {};
        if (nagT < 0) { nagT = 7; crowds.talk(fm, pick(!s.playing ? LINES.music : !s.volOk ? LINES.vol : LINES.trunk)); }
        hud.setBigBar(hold / FINALE_HOLD, 'MAX IT', why, false);
      }
    },
    // back to normal (after the end screen): the city stands again
    reset() {
      phase = 'off'; hold = 0; said = {}; nagT = 3; armed = false;
      U.uQuake.value.set(0, 0, 0, 0); U.uGlowMul.value = 1; city.env.poolMul = 1; city.sky.follow = 0; city.sky.seaDrop = 0;
      if (base) { U.uFogNear.value = base.near; U.uFogFar.value = base.far; camera.far = base.camFar; camera.near = base.camNear; camera.updateProjectionMatrix(); }
      city.glowMats.forEach((m, i) => (m.opacity = glow0[i]));
      for (const k of city.kept) k.visible = true;
      dust?.dispose(); dust = null; crowds.everyone = false; audio.quake(0); audio.fadeTo(1, 2.5);
      o.player.tilt.position.y = 0; o.player.tilt.rotation.z = 0;
      if (fade) { const f = fade; fade = null; f.style.transition = 'opacity 1.2s'; f.style.opacity = 0; setTimeout(() => f.remove(), 1300); }
      hud.setBigBar(null);
    },
  };
}
