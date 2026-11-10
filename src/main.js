/* main.js — boots the game and runs the state machine: title → onboarding → garage → drive (+ pause). */
import './style.css';
import * as THREE from 'three';
import { PS1 } from './engine/ps1.js';
import { buildAssets } from './engine/assets.js';
import { buildCars, CARS } from './engine/cars.js';
import { buildCity, SPAWN as SPAWN1 } from './world/city.js';
import { buildCity2 } from './world/city2.js';
import { ARC, SPAWN as SPAWN_PLAN } from './world/plan.js';
import { heightAt, surface } from './world/terrain.js';
import { ramblaX } from './world/plan.js';
import { buildGarage, garageLayout } from './world/garage.js';
import { FreeCam } from './game/freecam.js';
import { Input } from './game/input.js';
import { Vehicle } from './game/vehicle.js';
import { ChaseCam } from './game/camera.js';
import { Traffic } from './game/traffic.js';
import { AudioSys } from './audio/audio.js';
import { Radio } from './audio/radio.js';
import { HUD } from './ui/hud.js';
import { Stereo } from './ui/stereo.js';
import { Dialogue, CrowdTags } from './ui/dialogue.js';
import { buildCrowds, DIFFICULTY, CORTES } from './world/people.js';
import * as UI from './ui/screens.js';
import { loadProfile, saveProfile } from './profile.js';
import { makeDebug, flash, recordError } from './game/debug.js';
import { PARTS, newBuild, cleanBuild, power, grime, buy, canBuy, nextGoal, presetBuild, isLoudest } from './game/parts.js';
import { makeFinale } from './game/finale.js';
import { fmtW, money } from './game/loud.js';
import { openShop } from './ui/shop.js';
import { openMapView } from './ui/mapview.js';
import { openRadio } from './ui/radio.js';
import { START_CASH2, cleanHyd, canBuy2, buy2, MILESTONES2, isMaxed2, flow as flow2, batteries, hopInches, PARTS2 } from './game/hydro.js';
import { makeArc2 } from './game/arc2.js';
import { drawWall } from './ui/trunk.js';

const $ = (s) => document.querySelector(s);
const DEBUG = new URLSearchParams(location.search).has('debug'); // ?debug: B (debug report) and F (free camera)

async function boot() {
  try {
    await Promise.race([
      Promise.all(['40px "Yellowtail"', '40px "Russo One"', '16px "Chakra Petch"'].map((f) => document.fonts.load(f))),
      new Promise((r) => setTimeout(r, 3000)),
    ]);
  } catch { /* fall back to system fonts */ }
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

  buildAssets(); buildCars();
  let profile = loadProfile();
  const cfg = { model: profile?.model || 'leone', paint: profile?.paint ?? 0x9b7bff, glow: profile ? profile.glow : 0xff3fb4 };
  CARS.setPlate(profile?.plate || 'GO 808 LZ');

  const view = new PS1.View($('#game'));
  const city = ARC === 2 ? buildCity2() : buildCity(); // arc 2: Santa Llanta (?arc=2 for now)
  const SPAWN = ARC === 2 ? SPAWN_PLAN : SPAWN1;
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.3, 900);
  const world = { col: city.col, heightAt, surface };
  const player = CARS.slot(city.env, cfg); city.scene.add(player.root); city.env.fixed.push(player.light);
  const vehicle = new Vehicle(player, CARS.SPECS[cfg.model].wb); vehicle.world = world;
  vehicle.setModel(cfg.model, CARS.SPECS[cfg.model].wb); vehicle.place(SPAWN.x, SPAWN.z, SPAWN.heading);
  const traffic = new Traffic(city, 26);
  const garage = buildGarage(cfg);
  const chase = new ChaseCam(camera);
  const free = new FreeCam(camera, $('#game'));
  let freeHint = null;
  const toggleFree = (on) => {
    if (on) { free.enter(); $('#hud').hidden = true; freeHint = document.createElement('div'); freeHint.className = 'freecam';
      freeHint.innerHTML = '<b>FREE CAMERA</b>WASD move · click + mouse or arrows look · E / Q up / down · Shift fast · F to drive'; document.body.appendChild(freeHint); }
    else { free.exit(); freeHint?.remove(); freeHint = null; if (state === 'drive') { $('#hud').hidden = false; chase.snap(vehicle); } }
  };
  const audio = new AudioSys(), radio = new Radio(audio);
  const hud = new HUD($('#hud'), city.shops.sites);
  if (ARC === 2) hud.minutes = 15 * 60 + 20; // Santa Llanta: mid-afternoon
  const stereo = new Stereo($('#hud'), audio, radio, profile?.stereo || {}, (st) => save({ stereo: st }), () => toggleTrunk());
  let bounce = 0, dbShown = 0, flameK = 0;
  // R: hold it 3 s to go back to Ocean Drive (a tap does nothing, so hitting R instead of T is harmless).
  // Stuck = pressing W or S for 4 s and still within 4 m of where you started: the HUD then suggests it.
  const RESET_HOLD = 3, STUCK_AFTER = 4;
  let resetT = -1; // how long R has been held this press (-1: it isn't)
  const stuck = { x: 0, z: 0, tryT: 0, idleT: 0, on: false };
  const unstick = () => Object.assign(stuck, { x: vehicle.x, z: vehicle.z, tryT: 0, idleT: 0, on: false });

  /* ---------- progression: cash, the build, the crowds you've won over (saved) ---------- */
  const PROG = 2; // bump to reset everyone's progress
  // arc 2 (Santa Llanta): its progress lives in profile.arc2 (arc 1's save is left alone). The arc-1 sound system was sold:
  // stock stereo, no trunk build. hyd = the car's lowrider parts.
  const A2 = ARC === 2, s2 = A2 ? profile?.arc2 || null : null;
  const fresh = A2 ? !s2 : profile?.prog !== PROG, wasPlaying = !A2 && !!profile && fresh;
  let build = A2 ? newBuild() : cleanBuild(fresh ? null : profile.build), fans = new Set(fresh ? [] : (A2 ? s2.fans : profile.fans) || []);
  let hyd = A2 ? cleanHyd(s2?.hyd) : null;
  hud.cash = A2 ? (s2 ? s2.cash ?? 0 : START_CASH2) : fresh ? 0 : profile.cash ?? 0;
  // run stats + which DJ announcements you've heard (mission: 1 = "make the whole city dance", 2 = "come to the antenna")
  let run = { earned: 0, playT: 0, mission: 0, beaten: 0, ...(fresh ? {} : (A2 ? s2.run : profile.run) || {}) };
  let diff = DIFFICULTY[profile?.difficulty] ? profile.difficulty : 'normal';
  const saveProg = () => (A2 ? save({ arc2: { cash: hud.cash, hyd, fans: [...fans], run } }) : save({ prog: PROG, cash: hud.cash, build, fans: [...fans], run }));
  const resetProg = () => { build = newBuild(); fans = new Set(); hud.cash = 0; run = { earned: 0, playT: 0, mission: 0, beaten: 0 }; applyBuild(); saveProg(); };
  // the wall of subs you see with the trunk open: two canvases (colors + glow) redrawn when the build changes
  const wallCv = [document.createElement('canvas'), document.createElement('canvas')]; wallCv.forEach((c) => { c.width = 256; c.height = 160; });
  const wallTex = wallCv.map((c) => PS1.tex(c, { clamp: true }));
  player.setWall(wallTex[0], wallTex[1]);
  const trunk = { open: false, amt: 0 };
  let pw = power(build), gr = grime(build, pw);
  function applyBuild() {
    pw = power(build); gr = grime(build, pw);
    stereo.setUnit(build.head); stereo.setPower(pw); audio.setGrime(gr);
    if (A2) { // the pumps and batteries are what you see with the trunk open
      arc2.applyHyd(); player.setGear({ wall: hyd.kit ? 2 : null, roof: false, gen: false, pipe: false });
      arc2.drawTrunk(wallCv[0].getContext('2d'), false); arc2.drawTrunk(wallCv[1].getContext('2d'), true);
    } else {
      player.setGear({ wall: build.trunk ? PARTS[build.trunk].wall : null, roof: !!build.roof, gen: !!build.seat, pipe: !!build.exhaust });
      crowds.tipMul = build.exhaust ? PARTS[build.exhaust].tipMul : 1;
      drawWall(wallCv[0].getContext('2d'), build, 256, 160); drawWall(wallCv[1].getContext('2d'), build, 256, 160, { em: true, glow: '#ff4fa3' });
    }
    wallTex.forEach((t) => (t.needsUpdate = true));
    if (!(A2 ? hyd.kit : build.trunk) && trunk.open) setTrunk(false);
    refreshGoal();
  }
  function setTrunk(open) { trunk.open = open; audio.trunk(open); stereo.setTrunk(open); }
  function toggleTrunk() {
    if (state !== 'drive' || modal) return;
    if (A2 ? !hyd.kit : !build.trunk) { hud.toast(A2 ? 'Nothing to show in the trunk yet · the pumps go there (Hidráulica El Brinco)' : 'No trunk build yet · Chapa y Bajo (pink dot) can fix that', 2.6); if (!A2) stereo.show('NO TRUNK'); return; }
    if (!trunk.open && Math.abs(vehicle.vLong) > 1.5) { hud.toast('Stop the car to open the trunk', 1.6); return; }
    setTrunk(!trunk.open); if (trunk.open) hud.toast(A2 ? 'Trunk open · look at those pumps' : `Trunk open · trunk power ×2`, 1.6);
  }

  const dialogue = new Dialogue($('#hud'), audio), tags = new CrowdTags($('#hud'), 6, (id) => fans.has(id), dialogue, (g) => crowds.tipFor(g));
  const params0 = new URLSearchParams(location.search);
  if (import.meta.env.DEV && DIFFICULTY[params0.get('diff')]) diff = params0.get('diff'); // ?diff=easy|normal|hard (dev)
  const crowds = buildCrowds(city.scene, city.env, city.col, {
    say: (msg) => dialogue.say(msg),
    pay: (g, amount, kind) => {
      hud.cash += amount; run.earned += amount; tags.money(g, amount, kind); audio.coin(); refreshGoal(); saveProg();
      if (!A2 && kind === 'reward' && !profile?.sawCortes) { save({ sawCortes: true }); hud.toast(`Paid! Now they want cortes: stop, hold Space and tap W (${CORTES} bangs for a tip)`, 5); }
    },
    isFan: (id) => fans.has(id),
    fan: (id) => { fans.add(id); },
  }, city.shops.sites.map((s) => [s.px, s.pz, 10]), diff);
  tags.hype = crowds.HYPE;

  /* ---------- the endgame: loudest car → make the whole city dance → the FM crew → the earth dances ---------- */
  const city30 = crowds.groups.filter((g) => !g.special), total = city30.length;
  const finale = makeFinale({ city, crowds, camera, audio, hud, dialogue, player, vehicle, chase,
    onStart: () => { $('#hud').hidden = true; dialogue.clear(); },
    onEnd: () => { run.beaten++; saveProg(); showEnding(); } });
  const arc2 = A2 ? makeArc2({ hud, stereo, audio, crowds, player, vehicle, camera, city, Input, getHyd: () => hyd, getFans: () => fans, getRun: () => run,
    getWheelbase: () => CARS.SPECS[cfg.model].wb,
    onFinaleStart: () => { $('#hud').hidden = true; dialogue.clear(); },
    onFinaleEnd: () => { run.beaten++; saveProg(); showEnding(); } }) : null;
  // what the line under the cash says: the next part to buy, then the mission, then the finale
  function refreshGoal() {
    if (A2) { arc2.refreshGoal(); return; }
    if (!isLoudest(build)) { hud.setGoal(nextGoal(build)); hud.marks = []; return; }
    const left = city30.filter((g) => !fans.has(g.id));
    if (left.length) {
      hud.setGoal({ html: `MISSION ▸ <b>Make the whole city dance</b> · ${total - left.length}/${total} <span style="color:var(--lime)">(blinking on the map)</span>` });
      hud.marks = left.map((g) => ({ x: g.x, z: g.z, color: g.K.color }));
      if (run.mission < 1) { run.mission = 1; saveProg(); setTimeout(() => { finale.announce('loudest', left.length); hud.toast('MISSION: make the whole city dance', 4); }, 900); }
    } else {
      hud.setGoal({ html: run.beaten ? '<b style="color:var(--lime)">You made the earth dance ✓</b> · encore at the FM Bolinha antenna, anytime'
        : 'FINALE ▸ <b style="color:#ff4fa3">FM Bolinha</b> · the antenna on Barrio Alto · bring it <b>MAXED</b>' });
      hud.marks = finale.fm ? [{ x: finale.fm.x, z: finale.fm.z, color: '#ff4fa3', big: true }] : [];
      if (run.mission < 2) { run.mission = 2; saveProg(); setTimeout(() => { finale.announce('all'); hud.toast('FINALE: the FM Bolinha antenna, Barrio Alto', 4); }, 900); }
    }
  }
  applyBuild();
  if (import.meta.env.DEV) window.__golsito = { get state() { return state; }, get modal() { return modal ? (modal.el?.className || 'modal') : null; }, crowds, stereo, vehicle, player, camera, view, hud, arc2, get hyd() { return hyd; }, set hyd(h) { hyd = h; applyBuild(); }, get build() { return build; }, applyBuild, trunk, city, finale, fans, refreshGoal, get flameK() { return flameK; }, set flameK(v) { flameK = v; } }; // dev console / headless tests
  Input.init();
  $('#loading').remove();

  const defCity = { scene: city.scene, camera, env: city.env, focus: new THREE.Vector3(), bloomThreshold: city.bloomThreshold, lift: city.lift };
  const defGarage = { scene: garage.scene, camera: garage.camera, env: garage.env, focus: garage.focus };
  let state = 'title', screen = null, modal = null, t = 0, last = performance.now(), introSeen = false;
  const IDLE = { throttle: 0, brake: 0, steer: 0, handbrake: false }; // arc 2: no driving while the switches are in your hands

  const setScreen = (s) => { if (screen) screen.destroy(); screen = s; };
  const setModal = (m) => { if (modal) modal.destroy(); modal = m; };
  // SRC on the stereo: the custom radio's window (your songs)
  stereo.onSrc = () => { if (state !== 'drive' || modal) return; arc2?.cancelShow(); audio.horn(false); setModal(openRadio({ stereo, onClose: () => { setModal(null); Input.consume('Escape'); } })); };
  const applyCar = () => {
    for (const s of [player, garage.car]) { s.setModel(cfg.model); s.setPaint(cfg.paint); s.setGlow(cfg.glow); }
    vehicle.setModel(cfg.model, CARS.SPECS[cfg.model].wb); vehicle.sync(0);
  };
  const unlockAudio = () => { audio.init(); audio.setVolume(profile?.volume ?? 0.7); radio.start(); audio.setGrime(gr); stereo.apply(); radio.tune(stereo.st.preset); };
  // dev links skip the title, so start audio on the first click or key instead
  const firstGesture = () => { if (!audio.ctx) unlockAudio(); removeEventListener('pointerdown', firstGesture); removeEventListener('keydown', firstGesture); };
  addEventListener('pointerdown', firstGesture); addEventListener('keydown', firstGesture);
  const save = (patch) => { profile = { ...(profile || {}), ...patch }; saveProfile(profile); };

  function goTitle() {
    if (free.on) toggleFree(false);
    state = 'title'; setModal(null); $('#hud').hidden = true; audio.horn(false);
    setScreen(UI.title({ profile, onPress: unlockAudio, onContinue: () => { applyCar(); goDrive(); }, onNew: A2 ? () => { save({ arc: 1 }); sessionStorage.setItem('golsito.onboard', '1'); location.replace(location.pathname); } : goOnboard }));
  }
  function goOnboard() {
    state = 'onboard';
    setScreen(UI.onboard({
      profile, audio,
      onDone: (d) => {
        save({ ...d, model: cfg.model, paint: cfg.paint, glow: cfg.glow, seenControls: false, arc: 1, arc2: null }); diff = d.difficulty; crowds.setDifficulty(diff); stereo.reset(); resetProg();
        CARS.setPlate(d.plate); player.refresh(); garage.car.refresh(); goGarage('new');
      },
    }));
  }
  function goGarage(from) {
    if (free.on) toggleFree(false);
    state = 'garage'; setModal(null); $('#hud').hidden = true; audio.horn(false);
    setScreen(UI.garage({
      cfg, onChange: applyCar, onDrag: garage.drag,
      doneLabel: from === 'pause' ? 'Back to the street ↵' : 'Hit the street ↵',
      onDone: () => { save({ model: cfg.model, paint: cfg.paint, glow: cfg.glow }); goDrive(); },
    }));
  }
  function goDrive() {
    state = 'drive'; setScreen(null); $('#hud').hidden = false;
    chase.snap(vehicle);
    if (A2 && fresh && !introSeen) { introSeen = true; setModal(UI.intro2({ car: CARS.SPECS[cfg.model].name, plate: profile?.plate || 'GO 808 LZ', cash: money(hud.cash),
      onGo: () => { setModal(null); Input.consume('Enter', 'Escape'); save({ seenControls: true }); saveProg(); } })); return; }
    if (!profile?.seenControls) showControls(true);
    else if (wasPlaying && !profile.sawProg) { save({ sawProg: true }); setTimeout(() => hud.toast('NEW: shops, upgrades & trunk builds · progress starts from $0', 5), 600); }

  }
  function showControls(first) {
    setModal(UI.controls({
      name: first ? profile?.name : null, debug: DEBUG, arc2: A2,
      onClose: () => { setModal(null); Input.consume('Escape', 'Enter'); if (first) save({ seenControls: true }); else openPause(); },
    }));
  }
  function openPause() {
    audio.horn(false);
    setModal(UI.pause({
      diffName: DIFFICULTY[diff].name, volume: audio.volume, debug: DEBUG,
      onResume: () => { setModal(null); Input.consume('Escape'); },
      onGarage: () => goGarage('pause'),
      onTrunk: A2 ? null : () => openShopUI(null),
      chapter: A2 ? { label: 'Chapter 1: the neon coast', go: () => { save({ arc: 1 }); location.replace(location.pathname); } }
        : profile?.arc2 ? { label: 'Chapter 2: Santa Llanta', go: () => { save({ arc: 2 }); location.replace(location.pathname); } } : null,
      onDifficulty: () => {
        const ids = Object.keys(DIFFICULTY); diff = ids[(ids.indexOf(diff) + 1) % ids.length]; crowds.setDifficulty(diff); save({ difficulty: diff });
        hud.toast(`${DIFFICULTY[diff].name}: ${DIFFICULTY[diff].blurb}`, 3.5); return DIFFICULTY[diff].name;
      },
      onControls: () => showControls(false),
      onFree: () => { setModal(null); toggleFree(true); },
      onTitle: goTitle,
      onVolume: (v) => { audio.setVolume(v); save({ volume: v }); },
    }));
  }

  function showEnding() {
    const h = Math.floor(run.playT / 3600), m = Math.floor((run.playT % 3600) / 60);
    if (A2) {
      const back = (title) => { arc2.finale.reset(arc2.finaleSpot); refreshGoal(); if (title) return goTitle(); setModal(null); Input.consume('Escape', 'Enter'); $('#hud').hidden = false; chase.snap(vehicle); hud.toast('Somehow the car came back down. Nobody can explain it.', 5); };
      setModal(UI.ending({ name: profile?.name, kicker: 'Radio Santa Llanta · Breaking news', headline: 'You hopped into orbit',
        sub: `Space agencies confirm an unidentified ${CARS.SPECS[cfg.model].name} with plate <b>${profile?.plate || 'GO 808 LZ'}</b> in low orbit. It is, reportedly, <b>still dancing</b>.`,
        stats: [['FLOW', '×' + flow2(hyd)], ['Crowds', `${total}/${total} + the judges`], ['Cash earned', money(run.earned)], ['On the street', h ? `${h} h ${m} min` : `${m} min`], ['Difficulty', DIFFICULTY[diff].name]],
        onKeep: () => back(false), onTitle: () => back(true) }));
      return;
    }
    setModal(UI.ending({
      onNext: { label: 'Chapter 2: flee to the other coast ▸', go: () => { finale.reset(); save({ arc: 2 }); location.replace(location.pathname); } },
      name: profile?.name, plate: profile?.plate || 'GO 808 LZ', car: CARS.SPECS[cfg.model].name,
      stats: [['Power', fmtW(stereo.rating().watts, 3)], ['Crowds', `${total}/${total} + FM`], ['Cash earned', money(run.earned)],
        ['On the street', h ? `${h} h ${m} min` : `${m} min`], ['Difficulty', DIFFICULTY[diff].name]],
      onKeep: () => { finale.reset(); refreshGoal(); setModal(null); Input.consume('Escape', 'Enter'); $('#hud').hidden = false; chase.snap(vehicle); hud.toast('The city rebuilt itself overnight. Nobody can explain it.', 5); },
      onTitle: () => { finale.reset(); goTitle(); },
    }));
  }
  // inside a shop (or the trunk editor from the pause menu): the game is paused while it's open
  function openShopUI(shopId) {
    audio.horn(false); hud.setPrompt(null);
    if (A2) {
      setModal(openShop({ shopId, build: hyd, getCash: () => hud.cash, cat: arc2.cat,
        onBuy: (id) => { const c = canBuy2(hyd, id, hud.cash); if (!c.ok) return { ok: false, msg: c.why }; const r = buy2(hyd, id); hud.cash -= r.cost; applyBuild(); saveProg(); audio.coin(); return { ok: true, msg: r.msg }; },
        onSell: () => {}, onChange: () => {}, onClose: () => { setModal(null); Input.consume('Escape', 'Enter'); } }));
      return;
    }
    setModal(openShop({
      shopId, build, getCash: () => hud.cash,
      onBuy: (id) => {
        const c = canBuy(build, id, hud.cash); if (!c.ok) return { ok: false, msg: c.why };
        const r = buy(build, id); hud.cash -= r.cost; applyBuild(); saveProg(); audio.coin(); return { ok: true, msg: r.msg };
      },
      onSell: (amount) => { hud.cash += amount; applyBuild(); saveProg(); },
      onChange: () => { applyBuild(); saveProg(); },
      onClose: () => { setModal(null); Input.consume('Escape', 'Enter'); },
    }));
  }
  const fwd = new THREE.Vector3();
  const STATS_ON = new URLSearchParams(location.search).has('stats'); let statT = 0;
  if (STATS_ON) setTimeout(() => { // what is the scene made of? (visible from the current camera)
    const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const by = {}; let n = 0;
    city.scene.traverse((o) => { if (!(o.isMesh || o.isPoints || o.isSprite) || !o.visible) return; if (o.isMesh && o.frustumCulled && o.geometry.boundingSphere === null) o.geometry.computeBoundingSphere();
      if (o.frustumCulled && o.isMesh && !fr.intersectsObject(o)) return; n++;
      const mats = Array.isArray(o.material) ? o.material : [o.material]; for (const mt of mats) { const k = (o.isSprite ? 'sprite:' : o.isPoints ? 'points:' : '') + (mt.userData.key || mt.type); by[k] = (by[k] || 0) + (Array.isArray(o.material) ? 1 : 1); } });
    console.log('[stats] objects in view ' + n + ' :: ' + Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 22).map(([k, v]) => k + '=' + v).join(' | '));
  }, 1500);
  let lastErr = '', lastRaw = performance.now();
  // B = copy a bug report (repro links + state) to the clipboard
  const dbg = makeDebug(() => ({ state, sub: modal ? 'menu open' : free.on ? 'free camera' : '', vehicle, camera: state === 'garage' ? garage.camera : camera,
    chase, free, view, cfg, traffic, radio, audio, hud, col: city.col, crowds, stereo, build, pw, trunk, finale, diff, fans }));
  addEventListener('keydown', (e) => {
    if (!DEBUG || e.code !== 'KeyB' || e.repeat || (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA'))) return;
    const text = dbg.report(); console.log(text);
    const fallback = () => {
      const box = document.createElement('div'); box.className = 'debug-box';
      box.innerHTML = '<p>Couldn\'t reach the clipboard. Copy this (it\'s selected) and paste it in chat:</p><textarea readonly></textarea><button>Close</button>';
      document.body.appendChild(box); const ta = box.querySelector('textarea'); ta.value = text; ta.focus(); ta.select();
      box.querySelector('button').onclick = () => box.remove();
    };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(() => flash('Debug info copied · paste it in chat'), fallback); else fallback();
  });
  if (new URLSearchParams(location.search).has('debugdump')) setTimeout(() => console.log(dbg.report().replace(/\n/g, ' ⏎ ')), 4000); // dev: log a report
  function frame(now) {
    requestAnimationFrame(frame); // schedule first, so one bad frame can never stop the game loop
    dbg.frame(now - lastRaw); lastRaw = now;
    try { step(now); } catch (err) { const msg = String(err && err.stack || err); if (msg !== lastErr) { lastErr = msg; console.error(err); recordError(err); } Input.endFrame(); }
  }
  function step(now) {
    // rAF timestamps can be slightly earlier than performance.now(): never let time run backwards
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = Math.max(last, now);
    const cine = state === 'drive' && !modal && (finale.phase === 'quake' || (A2 && arc2.finale.active));
    const driving = state === 'drive' && !modal && !free.on && !cine;
    if (driving) run.playT += dt;
    if (cine) { // the earth dances (or the car goes to space): no driving, the camera is on rails
      if (A2) arc2.finale.cine(dt); else finale.cine(dt);
      traffic.update(dt, vehicle, t); audio.engine(900, 0, true); audio.skid(0);
      crowds.update(t, dt, vehicle, stereo.rating(), stereo.bpm, camera);
    } else if (state === 'drive' && !modal && free.on) {
      free.update(dt); traffic.update(dt, vehicle, t); audio.engine(900, 0, true); audio.skid(0);
      crowds.update(t, dt, vehicle, stereo.rating(), stereo.bpm, camera); dialogue.update(dt);
      if (Input.hit('KeyF', 'Escape')) toggleFree(false);
    } else if (driving) {
      const inp = A2 && arc2.locked ? IDLE : Input.drive();
      let rem = dt;
      while (rem > 1e-4) { const h = Math.min(rem, 1 / 60); vehicle.update(h, inp, world, traffic.shapes()); rem -= h; }
      if (vehicle.impact > 2.5) { audio.crash(vehicle.impact); chase.bump(Math.min(0.8, vehicle.impact / 14)); }
      if (vehicle.landed > 3) { audio.crash(vehicle.landed * 0.7); chase.bump(Math.min(0.6, vehicle.landed / 16)); }
      vehicle.impact = 0; vehicle.landed = 0;
      if (traffic.update(dt, vehicle, t)) audio.beep(415, 0.25, 0.05);
      chase.update(dt, vehicle);
      audio.engine(vehicle.rpm, inp.throttle, true, vehicle.gear, { free: vehicle.free, limiter: vehicle.limiter }); audio.skid(vehicle.slip);
      // cortes (Space + tapping W, stopped): each lift-off bangs and spits a flame; held at the limiter it crackles and flickers
      if (vehicle.bang) { crowds.corte(vehicle.x, vehicle.z, t); audio.bang(vehicle.bang); flameK = Math.max(flameK, (0.6 + vehicle.bang * 0.5) * (build.exhaust ? 1.35 : 1)); chase.bump(0.02 + vehicle.bang * 0.03); vehicle.bang = 0; }
      if (vehicle.limiter && Math.random() < dt * 5) flameK = Math.max(flameK, 0.35 + Math.random() * 0.25);
      flameK *= Math.exp(-dt * 13); player.flame(Math.min(build.exhaust ? 1.6 : 1.2, flameK));
      audio.horn(Input.down('KeyH'));
      if (Input.hit('KeyC')) { chase.cycle(); hud.toast('Camera: ' + chase.modeName, 1.2); }
      if (Input.hit('KeyQ')) stereo.external(-1);
      if (Input.hit('KeyE')) stereo.external(1);
      if (Math.hypot(vehicle.x - stuck.x, vehicle.z - stuck.z) > 4) unstick();
      else if ((inp.throttle || inp.brake) && !vehicle.free) { stuck.idleT = 0; if ((stuck.tryT += dt) > STUCK_AFTER) stuck.on = true; } // (revving in place for cortes isn't being stuck)
      else if ((stuck.idleT += dt) > 1.5) stuck.tryT = 0; // let go for a bit: start counting again (the hint, once up, stays until you move)
      if (Input.hit('KeyR')) resetT = 0; // the press has to start while driving
      if (resetT >= 0 && !Input.down('KeyR')) resetT = -1;
      else if (resetT >= 0 && (resetT += dt) >= RESET_HOLD) { resetT = -1; vehicle.place(SPAWN.x, SPAWN.z, SPAWN.heading); chase.snap(vehicle); unstick(); hud.toast(A2 ? 'Back on Bulevar Bajito' : 'Back on Ocean Drive', 1.6); }
      if (A2 && Input.hit('KeyX')) arc2.pressX(t);
      if (Input.hit('Escape')) { if (A2 && arc2.showing) arc2.cancelShow(); else openPause(); } // (Esc stops a show)
      if (Input.hit('KeyM')) { arc2?.cancelShow(); audio.horn(false); setModal(openMapView({ base: hud.map, vehicle, sites: hud.sites, marks: hud.marks, onClose: () => { setModal(null); Input.consume('KeyM', 'Escape'); } })); }
      if (DEBUG && Input.hit('KeyF')) toggleFree(true);
      if (Input.hit('KeyT')) toggleTrunk();
      // the trunk: driving off slams it shut; the hatch eases open / closed
      if (trunk.open && Math.abs(vehicle.vLong) > 3) { setTrunk(false); hud.toast('Trunk slammed shut', 1.4); }
      trunk.amt += ((trunk.open ? 1 : 0) - trunk.amt) * Math.min(1, dt * (trunk.open ? 2.2 : 6)); if (trunk.amt < 0.003 && !trunk.open) trunk.amt = 0;
      player.setOpen(trunk.amt); player.smoke(t);
      hud.setLabel(A2 ? 'FLOW · ' + (hyd.kit ? PARTS2[hyd.kit].short.toUpperCase() : 'NO PUMPS YET') : trunk.open ? 'POWER · TRUNK OPEN ×2' : 'POWER · ' + pw.head.short);
      // shops: stop on the glowing pad and press Enter
      const site = city.shops.at(vehicle.x, vehicle.z);
      if (site) {
        const slow = Math.abs(vehicle.vLong) < 2;
        hud.setPrompt(slow ? `<kbd>Enter</kbd> ${site.shop.name}` : `Stop to enter ${site.shop.name}`, site.shop.color);
        if (slow && Input.hit('Enter')) openShopUI(site.id);
      } else hud.setPrompt(null);
      const rating = stereo.rating(), lvl = audio.level();
      const target = rating.db > 0 ? rating.db + (Math.min(1, lvl * 5) - 0.5) * 1.2 : 0; // ±0.6 dB ≈ ±15% watts
      dbShown += (target - dbShown) * Math.min(1, dt * 8);
      hud.update(dt, vehicle, dbShown < 1 ? 0 : dbShown, A2 ? { big: '×' + (flow2(hyd) >= 10 ? flow2(hyd).toFixed(1) : flow2(hyd)), small: `${batteries(hyd)} batteries${hopInches(hyd) ? ` · ${hopInches(hyd)} in hop` : ''}` } : null);
      crowds.update(t, dt, vehicle, rating, stereo.bpm, camera);
      if (A2) arc2.update(dt, t);
      const volOk = stereo.st.vol >= stereo.unit.maxVol, trunkOk = trunk.open && trunk.amt > 0.9, playing = rating.kind === 'music';
      if (!A2) finale.drive(dt, { loudest: isLoudest(build), done: city30.filter((g) => fans.has(g.id)).length, total, volOk, trunkOk, playing, maxed: volOk && trunkOk && playing, maxVol: stereo.unit.maxVol });
      dialogue.update(dt); tags.update(crowds.groups, camera, t, A2 ? arc2.tagInfo() : stereo.reach());
      stereo.update(dt, hud.el.clock.textContent);
      // the car feels the bass: body bounce on kicks, underglow pulse, shake when the stereo clips
      const b = audio.bass(), kick = Math.max(0, b - 0.42) * (stereo.st.mute ? 0 : 1);
      // placeholder: a subtle bounce for now (the full bass-reaction system gets redesigned later). Bigger systems shake more.
      const amp = 0.025 * (1 + gr.tier * 0.5) * (trunk.open ? 1.3 : 1);
      bounce += (kick * amp - bounce) * Math.min(1, dt * (kick * amp > bounce ? 30 : 9));
      player.tilt.position.y = bounce; player.tilt.rotation.x -= bounce * 0.1;
      // your amps pulling more than the electrics give: the underglow browns out on every kick
      const brown = pw.overdraw && kick > 0.05 ? 0.25 + Math.random() * 0.3 : 1;
      if (player.glow.visible) player.glow.material.uniforms.uBoost.value = (1.5 + b * 1.6) * brown;
      player.light.intensity = (cfg.glow === null ? 0 : 0.9) * brown;
      // past ~13 kW the street lights around you sag with the bass; at 200 kW they nearly go out
      const dimAmt = Math.max(0, Math.min(1, (gr.tier - 1.8) / 1.2)) * (stereo.st.mute ? 0 : 1);
      city.env.poolMul = 1 - dimAmt * Math.min(0.8, kick * 3.5);
      if ((stereo.clipLevelNow || 0) > 1.05) chase.bump(Math.min(0.05, ((stereo.clipLevelNow || 0) - 1) * 0.06));
      if (A2) { arc2.applyPose(); arc2.camera(camera, dt); if (arc2.landBump) { chase.bump(Math.min(0.6, arc2.landBump / 10)); arc2.landBump = 0; } } // the pumps pose the car last; the show camera
    } else {
      audio.engine(900, 0, state === 'drive'); audio.skid(0); if (finale.phase === 'off') city.env.poolMul = 1;
      if (state === 'title' || state === 'onboard') {
        traffic.update(dt, null, t);
        crowds.update(t, dt, null, { db: 0, watts: 0, kind: 'silent' }, 100, camera);
        const z = 200 - ((t * 6) % 480), x = ramblaX(z);
        camera.position.set(x + 4, heightAt(x, z) + 7.5, z); camera.lookAt(ramblaX(z - 40) - 2, heightAt(x, z) + 4.5, z - 40);
        if (camera.fov !== 60) { camera.fov = 60; camera.updateProjectionMatrix(); }
      }
    }
    if (!driving) { resetT = -1; tags.idle(); if (flameK) { flameK = 0; player.flame(0); } }
    hud.setHold(driving && resetT >= 0 ? resetT / RESET_HOLD : null, driving && stuck.on);
    if (state !== 'drive' || !modal) t += dt;
    if (state === 'garage') {
      const L = garageLayout(); garage.setScreenX(L.carX / innerWidth); screen?.layout?.(L);
      garage.update(t, dt); view.render(defGarage);
    }
    else {
      camera.getWorldDirection(fwd);
      defCity.focus.copy(camera.position).addScaledVector(fwd, 18);
      city.update(t, dt, camera);
      view.render(defCity);
    }
    Input.endFrame();
    if (STATS_ON && (++statT < 6 || statT % 20 === 0)) { const i = view.stats; console.log(`[stats] calls=${i.calls} tris=${i.tris} frame=${(dt * 1000).toFixed(1)}ms`); }
  }
  // Dev shortcut: ?state=onboard | garage | drive (skips the title). ?auto=1 holds the gas.
  const params = new URLSearchParams(location.search), jump = params.get('state');
  if (params.get('auto')) Input.drive = () => ({ throttle: 1, brake: 0, steer: Math.sin(t * 0.6) > 0.7 ? 1 : 0, handbrake: false });
  if (jump && !profile) save({ name: 'Tester', plate: 'GO 808 LZ', volume: 0.7, model: cfg.model, paint: cfg.paint, glow: cfg.glow, seenControls: jump === 'drive' });
  const at = params.get('at'); // ?at=x,z,headingDegrees — drop the car anywhere (dev)
  if (at) { const [x, z, hd] = at.split(',').map(Number); vehicle.place(x, z, ((hd || 0) * Math.PI) / 180); }
  const volQ = params.get('vol'); // ?vol=40&eq=MEGA BASS&loud=1 — preset the stereo (dev)
  const buildQ = params.get('build'); // ?build=m3 — the recommended build at a milestone (dev); ?cash=5000
  if (buildQ) { build = presetBuild(+buildQ.replace(/\D/g, '')); applyBuild(); }
  if (params.get('cash')) hud.cash = +params.get('cash');
  // ?finale=1 — maxed car, every crowd won over, parked by the FM crew with the trunk open (?finale=go starts the quake). ?mission=1 — maxed, half the city to go
  const finQ = params.get('finale'), misQ = params.get('mission');
  if (finQ || misQ) {
    build = presetBuild(7); city30.forEach((g, i) => { if (finQ || i % 2) fans.add(g.id); }); run.mission = finQ ? 2 : 1; applyBuild();
    const g = finale.fm; if (finQ && g) { const ax = -0.55, az = 0.83; vehicle.place(g.x + ax * 7, g.z + az * 7, Math.atan2(ax, az)); stereo.st.vol = stereo.unit.maxVol; stereo.st.eq = 'MEGA BASS'; stereo.st.loud = true; stereo.apply(); }
  }
  // arc 2 (dev): ?hyd=m5 — the gear at a milestone (m9 = maxed) · ?fans=all · ?finale2=1 — maxed, every crowd a fan, parked at the judges · ?autoplay=1 — perfect shows
  if (A2) {
    const hq = params.get('hyd'); if (hq) { hyd = cleanHyd(JSON.parse(JSON.stringify(MILESTONES2[Math.min(9, +hq.replace(/\D/g, ''))]))); applyBuild(); }
    if (params.get('fans') === 'all' || params.get('finale2')) { crowds.groups.forEach((g) => { if (!g.special) fans.add(g.id); }); }
    if (params.get('finale2')) { hyd = cleanHyd(JSON.parse(JSON.stringify(MILESTONES2[9]))); applyBuild(); const J = crowds.groups.find((g) => g.special); if (J?.stop) vehicle.place(J.stop.x, J.stop.z, J.stop.heading); }
    if (params.get('autoplay')) arc2.autoplay = true;
    refreshGoal();
  }
  if (volQ) { stereo.st.vol = +volQ; if (params.get('eq')) stereo.st.eq = params.get('eq'); stereo.st.loud = params.get('loud') === '1'; stereo.apply(); }
  if (jump === 'drive') {
    applyCar(); goDrive(); if ((params.get('trunk') === '1' || finQ) && build.trunk) { setTrunk(true); trunk.amt = 1; }
    if (params.get('shop')) openShopUI(params.get('shop') === 'trunk' ? null : params.get('shop'));
    if (finQ === 'go') setTimeout(() => finale.start(), 300);
  }
  else if (sessionStorage.getItem('golsito.onboard')) { sessionStorage.removeItem('golsito.onboard'); goOnboard(); } // (New driver from chapter 2: back to chapter 1's start)
  else if (jump === 'garage') goGarage('new');
  else if (jump === 'onboard') goOnboard();
  else goTitle();
  const camQ = params.get('cam'); // ?cam=x,y,z,yawDeg,pitchDeg — start in the free camera (dev / screenshots)
  if (camQ && state === 'drive') { const [x, y, z, yw, pt] = camQ.split(',').map(Number); toggleFree(true); camera.position.set(x, y, z); free.yaw = (yw * Math.PI) / 180; free.pitch = (pt * Math.PI) / 180; }
  requestAnimationFrame(frame);
}

boot().catch((err) => {
  console.error(err);
  const l = $('#loading'); if (l) l.innerHTML = `<div class="logo">Golsito</div><div>Something broke while loading: ${String(err.message || err)}</div>`;
});
