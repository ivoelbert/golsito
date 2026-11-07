/* arc2.js — Santa Llanta's game: the switch box, the shows, the goal line and the finale, on top of the shared driving game.
     X (stopped, with a kit)  → the switch box: arrows / WASD work the pumps (hold for poses), Space hops (hopper). X again: drive.
     X next to a crowd        → their show (game/rhythm.js) with their chart; beat their score → paid (people.js), else booed.
     X at La Gran Exhibición  → the final show, once the car is maxed and the whole town are fans → finale2.js.
   main.js owns the save (hyd = the car's parts) and calls in here from its loop. */
import { PARTS2, SHOPS2, canBuy2, nextGoal2, isMaxed2, flow, movesOf, punch, batteries, hopInches, statLine2, owned2, MOVES, fmtPts } from './hydro.js';
import { makeHydraulics } from './hydraulics.js';
import { makeRhythm } from './rhythm.js';
import { makeFinale2 } from './finale2.js';
import { LOT } from '../world/plan2.js';

const SWITCHES = { U: ['ArrowUp', 'KeyW'], D: ['ArrowDown', 'KeyS'], L: ['ArrowLeft', 'KeyA'], R: ['ArrowRight', 'KeyD'] };
const GROUPS2 = [['kit', 'Pumps & kits', 'the moves your car can do'], ['bats', 'Battery racks', 'FLOW: every hit scores more, the car jumps higher'], ['style', 'Style', 'FLOW: the crowd claps with their eyes'], ['cohete', 'Out of this world', '']];
const groupOf2 = (p) => (p.slot === 'kit' ? 'kit' : p.slot === 'bats' ? 'bats' : p.slot === 'cohete' ? 'cohete' : 'style');

export function makeArc2({ hud, stereo, audio, crowds, player, vehicle, camera, city, Input, getHyd, getFans, getRun, getWheelbase, onFinaleStart, onFinaleEnd }) {
  const hydro = makeHydraulics(audio), root = document.getElementById('hud');
  const rhythm = makeRhythm(root, audio);
  const panel = document.createElement('div'); panel.className = 'swbox'; panel.hidden = true; root.appendChild(panel);
  let box = false, show = null, live = 0, msgT = 0, panelHTML = '', camBlend = 0, camT = 0;
  const cp = { x: 0, y: 0, z: 0 }, lp = { x: 0, y: 0, z: 0 };
  const finale = makeFinale2({ city, camera, player, vehicle, hyd: hydro, audio, onStart: onFinaleStart, onEnd: onFinaleEnd });
  const groups = () => crowds.groups.filter((g) => !g.special);
  const judges = () => crowds.groups.find((g) => g.special);
  const music = () => stereo.beatClock();
  const toast = (text, s = 2.6) => hud.toast(text, s);

  function startShow(g, t) {
    const h = getHyd(), have = movesOf(h), want = [...new Set(g.chart.notes.map((n) => n.k))];
    if (!have) { crowds.locked(g); toast('No pumps yet · Hidráulica El Brinco (red) on Bulevar Bajito'); return; }
    if (want.some((k) => !have.includes(k))) { crowds.locked(g); toast(`They want ${want.map((k) => MOVES[k]).join('')} · your car does ${[...have].map((k) => MOVES[k]).join('')}`); return; }
    if (g.special && !(isMaxed2(h) && groups().every((q) => getFans().has(q.id)))) { toast('La Gran Exhibición: win over the whole town and bring the Pistón Cohete'); return; }
    const clock = music(); if (!clock) { toast('They need a beat · put on a station (Q / E or 1–6)'); return; }
    box = false; hydro.release(); live = 0;
    show = { g, src: clock.src, spb: clock.spb };
    crowds.showStart(g);
    rhythm.start({
      chart: g.chart, clock, moves: have, flow: flow(h), need: g.need,
      autoplay: !!api.autoplay,
      onHit: (k, q, kind) => { if (kind !== 'miss') hydro.kick(k, q); crowds.showHit(g, kind); },
      onScore: (s) => { live = s; },
      onEnd: (r) => {
        show = null; crowds.showEnd(g, r.pass, api.now, r.cancelled);
        if (r.cancelled) return;
        toast(`${r.pass ? '¡APROBADO!' : 'BOOED'} · ${fmtPts(r.score)} / ${fmtPts(r.need)} · perfect ${r.perfects} · good ${r.goods} · miss ${r.misses}${r.sloppy ? ` · sloppy ${r.sloppy}` : ''}${r.pass ? '' : ' · X to try again'}`, 4.5);
        if (r.pass && g.special) setTimeout(() => finale.start(g), 1200);
      },
    });
  }

  const api = {
    hydro, rhythm, finale, now: 0, autoplay: false,
    get locked() { return box || rhythm.active || finale.active; },
    get box() { return box; },
    get showing() { return !!show; },
    // the shop catalog for openShop()
    cat: { PARTS: PARTS2, SHOPS: SHOPS2, canBuy: canBuy2, nextGoal: nextGoal2, statLine: statLine2, owned: owned2, groups: GROUPS2, groupOf: groupOf2, trunk: false,
      info: (h) => `Your car: <b>FLOW ×${flow(h)}</b> · moves <b>${[...movesOf(h)].map((k) => MOVES[k]).join(' ') || 'none yet'}</b> · ${batteries(h)} batteries${hopInches(h) ? ` · hops <b>${hopInches(h)} in</b>` : ''}` },
    // the car's parts changed
    applyHyd() { const h = getHyd(); hydro.setPower(punch(h)); player.setStyle({ rims: !!h.rims, candy: !!h.paint, chrome: !!h.chrome }); },
    // what the crowd card needs to know (dialogue.js describe2)
    tagInfo() {
      const h = getHyd(), fans = getFans(), gs = groups(), n = gs.filter((g) => fans.has(g.id)).length;
      return { moves: movesOf(h), flow: flow(h), show: show?.g || null, live, music: !!music(), maxed: isMaxed2(h), allFans: n === gs.length, fans: n, total: gs.length, beaten: (getRun().beaten || 0) > 0 };
    },
    // X: the show of the crowd you've stopped next to, or the switch box
    pressX(t) {
      if (rhythm.active || finale.active) return;
      const g = crowds.groups.find((q) => q.engaged);
      if (g) return startShow(g, t);
      if (box) { box = false; hydro.release(); return; }
      if (!movesOf(getHyd())) { toast('No pumps yet · Hidráulica El Brinco (red) on Bulevar Bajito'); return; }
      if (Math.abs(vehicle.vLong) > 1.5) { toast('Stop the car to hit the switches', 1.6); return; }
      box = true;
    },
    cancelShow() { if (rhythm.active) rhythm.cancel(); },
    update(dt, t) {
      api.now = t; rhythm.update(dt);
      // the music changed or stopped mid-show: it's off
      if (show) { const c = music(); if (!c || c.src !== show.src || Math.abs(c.spb - show.spb) > 1e-3) { rhythm.cancel(); toast('The music changed · the show is off', 2.4); } }
      if (box && !rhythm.active) {
        const moves = movesOf(getHyd());
        for (const k of 'UDLR') { if (!moves.includes(k)) continue; if (Input.hit(...SWITCHES[k])) hydro.kick(k, 1); hydro.hold(k, Input.down(...SWITCHES[k])); }
        if (moves.includes('H') && Input.hit('Space')) hydro.kick('H', 1);
      }
      hydro.update(dt);
      // the switch-box panel / the X hint
      const h = getHyd(), moves = movesOf(h), stopped = Math.abs(vehicle.vLong) < 1.5, engaged = crowds.groups.some((g) => g.engaged);
      let html = '';
      if (box) html = `<b>SWITCH BOX</b> ${[...moves].map((k) => `<kbd class="k${k}">${MOVES[k]}</kbd>`).join('')}${moves.includes('H') ? ' <small>Space = ●</small>' : ''} <small>tap to bounce · hold for a pose · <kbd>X</kbd> drive</small>`;
      else if (moves && stopped && !rhythm.active && !engaged && !finale.active) html = '<kbd>X</kbd> switch box';
      if (html !== panelHTML) { panelHTML = html; panel.innerHTML = html; panel.hidden = !html; panel.classList.toggle('on', box); }
      if (msgT > 0) msgT -= dt;
    },
    // the show camera: while the switches are in your hands it swings to a 3/4 side view of the car (the crowd behind it),
    // slowly drifting; it blends in and out of the chase camera
    camera(cam, dt) {
      const on = box || rhythm.active; camBlend += ((on ? 1 : 0) - camBlend) * Math.min(1, dt * (on ? 2.2 : 3)); if (camBlend < 0.002) { camBlend = 0; return; }
      camT += dt; const h = vehicle.heading, fx = -Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = -Math.sin(h), y = vehicle.y;
      let ax = rx, az = rz; // which side: away from the crowd, so they're in the background
      const g = show?.g; if (g) { const dx = vehicle.x - g.x, dz = vehicle.z - g.z, L = Math.hypot(dx, dz) || 1; ax = dx / L; az = dz / L; }
      const sw = Math.sin(camT * 0.22) * 0.45, c = Math.cos(sw), s = Math.sin(sw), ox = ax * c - az * s, oz = ax * s + az * c;
      const tx = vehicle.x + ox * 7.2 + fx * 2.2, tz = vehicle.z + oz * 7.2 + fz * 2.2, ty = y + 2.1;
      const k = Math.min(1, dt * 3); cp.x += (tx - cp.x) * k; cp.y += (ty - cp.y) * k; cp.z += (tz - cp.z) * k;
      if (camBlend < 0.05 && on) { cp.x = cam.position.x; cp.y = cam.position.y; cp.z = cam.position.z; }
      const lx = g ? vehicle.x * 0.75 + g.x * 0.25 : vehicle.x, lz = g ? vehicle.z * 0.75 + g.z * 0.25 : vehicle.z; lp.x = lx; lp.y = y + 0.9 + hydro.hopY * 0.6; lp.z = lz;
      const d = cam.getWorldDirection(new cam.position.constructor()), b = camBlend * camBlend * (3 - 2 * camBlend);
      const chaseLook = { x: cam.position.x + d.x * 10, y: cam.position.y + d.y * 10, z: cam.position.z + d.z * 10 };
      cam.position.set(cam.position.x + (cp.x - cam.position.x) * b, cam.position.y + (cp.y - cam.position.y) * b, cam.position.z + (cp.z - cam.position.z) * b);
      cam.lookAt(chaseLook.x + (lp.x - chaseLook.x) * b, chaseLook.y + (lp.y - chaseLook.y) * b, chaseLook.z + (lp.z - chaseLook.z) * b);
    },
    // pose the car (after main has synced the body and added the bass bounce)
    applyPose() { hydro.apply(player, getWheelbase()); if (hydro.landed > 2) api.landBump = hydro.landed; },
    landBump: 0,
    // the line under the cash
    refreshGoal() {
      const h = getHyd(), fans = getFans(), gs = groups(), left = gs.filter((g) => !fans.has(g.id)), J = judges();
      if (!isMaxed2(h)) { const ng = nextGoal2(h); hud.setGoal(ng ? { id: ng.id, p: ng.p, shop: ng.shop } : null); hud.marks = []; return; }
      if (left.length) {
        hud.setGoal({ html: `MISSION ▸ <b>Win over all of Santa Llanta</b> · ${gs.length - left.length}/${gs.length} <span style="color:var(--lime)">(blinking on the map)</span>` });
        hud.marks = left.map((g) => ({ x: g.x, z: g.z, color: g.K.color }));
      } else {
        hud.setGoal({ html: (getRun().beaten || 0) > 0 ? '<b style="color:var(--lime)">You hopped into orbit ✓</b> · encore at La Gran Exhibición, anytime'
          : 'FINALE ▸ <b style="color:#ffd23a">La Gran Exhibición</b> · the car-show lot, Zona Industrial' });
        hud.marks = J ? [{ x: J.x, z: J.z, color: '#ffd23a', big: true }] : [];
      }
    },
    // the lot, for "Keep cruising" after the ending
    get lotSpot() { return { x: LOT.x - 20, z: LOT.z + 10, heading: Math.PI / 2 }; },
    // the trunk display: chrome pumps, batteries and braided lines (drawn into the same canvases as arc 1's sub wall)
    drawTrunk(g, em, W = 256, H = 160) {
      const h = getHyd(), n = batteries(h), pumps = h.kit === 'hopper' ? 6 : h.kit === 'kit4' ? 4 : h.kit ? 2 : 0;
      g.fillStyle = em ? '#000' : '#1c1822'; g.fillRect(0, 0, W, H);
      if (!em) { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#3a1018'); gr.addColorStop(1, '#1a0810'); g.fillStyle = gr; g.fillRect(0, 0, W, H); for (let i = 0; i < 60; i++) { g.fillStyle = '#5a1a28'; g.fillRect((i * 37) % W, (i * 53) % H, 3, 1); } }
      // batteries along the bottom (chrome tops), pumps standing behind them (chrome cylinders + gold valves)
      const bw = Math.min(26, (W - 20) / n);
      for (let i = 0; i < n; i++) { const x = 10 + i * bw; if (!em) { g.fillStyle = '#18161c'; g.fillRect(x, H - 52, bw - 3, 44); g.fillStyle = '#d8d8e0'; g.fillRect(x, H - 56, bw - 3, 6); g.fillStyle = '#c8242c'; g.fillRect(x + 3, H - 60, 4, 4); } else { g.fillStyle = '#ffd23a'; g.fillRect(x + 2, H - 40, bw - 7, 2); } }
      for (let i = 0; i < pumps; i++) { const x = 20 + i * ((W - 40) / Math.max(1, pumps - 1 || 1)), y = 18;
        if (!em) { const gr = g.createLinearGradient(x - 9, 0, x + 9, 0); gr.addColorStop(0, '#8a8a96'); gr.addColorStop(0.45, '#ffffff'); gr.addColorStop(1, '#6a6a78'); g.fillStyle = gr; g.fillRect(x - 9, y, 18, 60); g.fillStyle = '#f2c440'; g.fillRect(x - 6, y + 62, 12, 8); g.strokeStyle = '#c8c8d0'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y + 70); g.quadraticCurveTo(x + 14, y + 90, x + 4, H - 56); g.stroke(); }
        else { g.fillStyle = '#ff5a4a'; g.fillRect(x - 1, y + 4, 2, 52); } }
      if (em) { g.strokeStyle = '#ff5a4a'; g.lineWidth = 4; g.strokeRect(2, 2, W - 4, H - 4); }
    },
  };
  return api;
}
