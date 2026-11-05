/* screens.js — title, onboarding, garage picker, pause menu, controls card. Plain DOM, keyboard first. */
import { CARS } from '../engine/cars.js';
import { STATS } from '../game/vehicle.js';
import { plateFrom } from '../profile.js';
import { DIFFICULTY } from '../world/people.js';

const root = () => document.getElementById('ui');
function mount(html, cls) {
  const el = document.createElement('div'); el.className = 'screen ' + cls; el.innerHTML = html; root().appendChild(el);
  const keys = []; let gone = false;
  const api = {
    el, q: (s) => el.querySelector(s), qa: (s) => [...el.querySelectorAll(s)],
    onKey(fn) { const h = (e) => fn(e); addEventListener('keydown', h); keys.push(h); },
    destroy() { if (gone) return; gone = true; keys.forEach((h) => removeEventListener('keydown', h)); el.classList.add('out'); setTimeout(() => el.remove(), 250); },
  };
  return api;
}
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// Up/Down arrows move focus through a vertical menu of buttons.
function menuNav(s, sel) {
  s.onKey((e) => {
    const items = s.qa(sel); if (!items.length) return;
    const i = items.indexOf(document.activeElement);
    if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
      e.preventDefault(); const d = e.code === 'ArrowDown' ? 1 : -1;
      items[(i + d + items.length) % items.length].focus();
    }
  });
}

export function title({ profile, onPress, onContinue, onNew }) {
  const s = mount(`
    <div class="logo-wrap"><div class="logo">Golsito</div><div class="tag">Bass · Neon · A barely legal hatchback</div></div>
    <div class="press">Press Enter</div>
    <div class="menu" hidden>
      ${profile ? `<button id="t-cont">Continue as <b>${esc(profile.name)}</b></button>` : ''}
      <button id="t-new">${profile ? 'New driver' : 'Start'}</button>
    </div>
    <div class="foot">v0.1 · keyboard · best with headphones</div>`, 'title');
  let pressed = false;
  const press = () => {
    if (pressed) return; pressed = true; onPress();
    s.q('.press').hidden = true; s.q('.menu').hidden = false;
    (s.q('#t-cont') || s.q('#t-new')).focus();
  };
  s.onKey((e) => { if (!pressed && (e.code === 'Enter' || e.code === 'Space')) { e.preventDefault(); press(); } });
  s.el.addEventListener('pointerdown', (e) => { if (!pressed) { e.preventDefault(); press(); } });
  s.q('#t-cont')?.addEventListener('click', () => { press(); onContinue(); });
  s.q('#t-new').addEventListener('click', () => { press(); onNew(); });
  menuNav(s, '.menu button');
  return s;
}

export function onboard({ profile, audio, onDone }) {
  const name0 = profile?.name || '';
  const s = mount(`
    <div class="card">
      <div class="steps"><b>1 · Driver</b><span>2 · Ride</span><span>3 · Street</span></div>
      <label class="h" for="ob-name">What do they call you on the street?</label>
      <input id="ob-name" maxlength="16" autocomplete="off" spellcheck="false" placeholder="${['Turbo', 'Bajo Profundo', 'Mr. Woofer', 'Rayo Bass', 'Subwoofer Kid'][Math.floor(Math.random() * 5)]}" value="${esc(name0)}">
      <div class="row2">
        <div>
          <label class="h2" for="ob-plate">Your plate</label>
          <div class="plate"><span class="band">REPÚBLICA ARGENTINA</span><input id="ob-plate" maxlength="9" autocomplete="off" spellcheck="false"></div>
          <button id="ob-roll" class="small">New number</button>
        </div>
        <div>
          <label class="h2" for="ob-vol">Volume check</label>
          <p class="p">This game is about pushing a car stereo way past what it can handle. Set a comfortable level here, then crank the <i>stereo</i> in-game, not your speakers.</p>
          <div class="volrow"><input id="ob-vol" type="range" min="0" max="1" step="0.05" value="${profile?.volume ?? 0.7}"><button id="ob-test" class="small">Test the bass</button></div>
        </div>
      </div>
      <label class="h2">How picky is the city?</label>
      <div class="diff" role="radiogroup">${Object.entries(DIFFICULTY).map(([id, d]) => `<button class="dbtn" data-d="${id}" role="radio"><b>${d.name}</b><small>${d.blurb}</small></button>`).join('')}</div>
      <div class="err" id="ob-err" hidden>Give yourself a name first.</div>
      <button id="ob-next" class="primary">Pick your ride →</button>
    </div>`, 'onboard');
  const name = s.q('#ob-name'), plate = s.q('#ob-plate'), vol = s.q('#ob-vol');
  let diff = DIFFICULTY[profile?.difficulty] ? profile.difficulty : 'normal';
  const syncDiff = () => s.qa('.dbtn').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.d === diff)));
  s.qa('.dbtn').forEach((b) => b.addEventListener('click', () => { diff = b.dataset.d; syncDiff(); })); syncDiff();
  let plateEdited = !!profile?.plate;
  plate.value = profile?.plate || plateFrom(name0);
  name.addEventListener('input', () => { if (!plateEdited) plate.value = plateFrom(name.value); s.q('#ob-err').hidden = true; });
  plate.addEventListener('input', () => { plateEdited = true; plate.value = plate.value.toUpperCase().replace(/[^A-Z0-9 ]/g, ''); });
  s.q('#ob-roll').addEventListener('click', () => { plateEdited = false; plate.value = plateFrom(name.value); });
  vol.addEventListener('input', () => audio.setVolume(+vol.value));
  s.q('#ob-test').addEventListener('click', () => audio.bassHit());
  const next = () => {
    const n = name.value.trim();
    if (!n) { s.q('#ob-err').hidden = false; name.focus(); return; }
    onDone({ name: n, plate: plate.value.trim() || plateFrom(n), volume: +vol.value, difficulty: diff });
  };
  s.q('#ob-next').addEventListener('click', next);
  name.addEventListener('keydown', (e) => { if (e.code === 'Enter') next(); });
  plate.addEventListener('keydown', (e) => { if (e.code === 'Enter') next(); });
  setTimeout(() => name.focus(), 50);
  return s;
}

const PAINTS = [['Lilac pearl', 0x9b7bff], ['Rosso', 0xd8202c], ['Lime', 0x9be22d], ['Arctic white', 0xe8eef2], ['Midnight', 0x1c2a6a], ['Hot pink', 0xff5fb0], ['Gold', 0xd8a838], ['Black', 0x1a1820]];
const GLOWS = [['Pink', 0xff3fb4], ['Cyan', 0x2de2e6], ['Green', 0x4dff7a], ['Purple', 0x8a4dff], ['Off', null]];

export function garage({ cfg, onChange, onDone, onDrag, doneLabel = 'Hit the street ↵' }) {
  const bar = (v) => `<span class="bar"><i style="width:${Math.round(v * 100)}%"></i></span>`;
  const list = CARS.ORDER.map((id) => {
    const sp = CARS.SPECS[id], st = STATS[id];
    return `<button class="model" data-id="${id}" role="radio">
      <b>${sp.name}</b><small>Inspired by the ${sp.like}</small>
      <span class="stats"><em>Accel</em>${bar(st.accel / 5.6)}<em>Top</em>${bar(st.top / 48)}<em>Grip</em>${bar(st.grip / 10.8)}<em>Trunk</em>${bar(st.trunk / 5)}</span>
    </button>`;
  }).join('');
  const sw = (arr, key) => arr.map(([n, v]) => `<button class="sw${v === null ? ' off' : ''}" data-key="${key}" data-v="${v}" title="${n}" aria-label="${n}" ${v !== null ? `style="background:${hex(v)}"` : ''}></button>`).join('');
  const s = mount(`
    <div class="g-head"><div class="steps"><span>1 · Driver</span><b>2 · Ride</b><span>3 · Street</span></div><h2>Pick your ride</h2></div>
    <div class="g-panel">
      <div class="models">${list}</div>
      <div class="opt"><span>Paint</span><div class="sws">${sw(PAINTS, 'paint')}</div></div>
      <div class="opt"><span>Underglow</span><div class="sws">${sw(GLOWS, 'glow')}</div></div>
      <button id="g-go" class="primary">${doneLabel}</button>
    </div>
    <div class="g-blurb"></div>
    <div class="g-hint">← → change car · drag to spin · Enter to drive</div>`, 'garage');
  const sync = () => {
    s.qa('.model').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.id === cfg.model)));
    s.qa('.sw').forEach((b) => { const v = b.dataset.v === 'null' ? null : +b.dataset.v; b.setAttribute('aria-pressed', String(cfg[b.dataset.key] === v)); });
    const sp = CARS.SPECS[cfg.model]; s.q('.g-blurb').innerHTML = `<b>${sp.name}</b> ${esc(sp.blurb)}`;
  };
  s.qa('.model').forEach((b) => b.addEventListener('click', () => { cfg.model = b.dataset.id; onChange(); sync(); }));
  s.qa('.sw').forEach((b) => b.addEventListener('click', () => { cfg[b.dataset.key] = b.dataset.v === 'null' ? null : +b.dataset.v; onChange(); sync(); }));
  s.q('#g-go').addEventListener('click', onDone);
  s.onKey((e) => {
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      e.preventDefault(); const i = CARS.ORDER.indexOf(cfg.model), d = e.code === 'ArrowRight' ? 1 : -1;
      cfg.model = CARS.ORDER[(i + d + CARS.ORDER.length) % CARS.ORDER.length]; onChange(); sync();
    }
    if (e.code === 'Enter' && document.activeElement?.tagName !== 'BUTTON') { e.preventDefault(); onDone(); }
  });
  const canvas = document.getElementById('game'); let x0 = null;
  const down = (e) => { x0 = e.clientX; }, move = (e) => { if (x0 !== null) { onDrag((e.clientX - x0) * 0.012); x0 = e.clientX; } }, up = () => { x0 = null; };
  canvas.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up);
  const d0 = s.destroy;
  s.destroy = () => { canvas.removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('pointerup', up); d0(); };
  sync(); setTimeout(() => s.q('#g-go').focus({ preventScroll: true }), 50);
  s.layout = ({ carX, panelLeft }) => {
    s.el.style.setProperty('--car-x', carX + 'px');
    s.el.classList.toggle('stacked', panelLeft === null);
    if (panelLeft !== null) s.el.style.setProperty('--panel-left', panelLeft + 'px');
  };
  return s;
}

export function pause({ lookName, diffName, volume, onResume, onGarage, onTrunk, onLook, onDifficulty, onControls, onFree, onTitle, onVolume }) {
  const s = mount(`
    <div class="card small">
      <h2>Paused</h2>
      <div class="menu">
        <button id="p-res">Resume</button>
        <button id="p-trunk">Trunk layout</button>
        <button id="p-gar">Garage (car &amp; paint)</button>
        <button id="p-look">Look: <b>${lookName}</b></button>
        <button id="p-diff">Difficulty: <b>${diffName}</b></button>
        <button id="p-free">Free camera</button>
        <button id="p-ctl">Controls</button>
        <button id="p-title">Quit to title</button>
      </div>
      <label class="h2" for="p-vol">Volume</label>
      <input id="p-vol" type="range" min="0" max="1" step="0.05" value="${volume}">
    </div>`, 'pause');
  s.q('#p-res').addEventListener('click', onResume);
  s.q('#p-gar').addEventListener('click', onGarage);
  s.q('#p-trunk').addEventListener('click', onTrunk);
  s.q('#p-look').addEventListener('click', () => { s.q('#p-look b').textContent = onLook(); });
  s.q('#p-diff').addEventListener('click', () => { s.q('#p-diff b').textContent = onDifficulty(); });
  s.q('#p-ctl').addEventListener('click', onControls);
  s.q('#p-free').addEventListener('click', onFree);
  s.q('#p-title').addEventListener('click', onTitle);
  s.q('#p-vol').addEventListener('input', (e) => onVolume(+e.target.value));
  s.onKey((e) => { if (e.code === 'Escape') { e.preventDefault(); onResume(); } });
  menuNav(s, '.menu button');
  setTimeout(() => s.q('#p-res').focus(), 30);
  return s;
}

export function controls({ name, onClose }) {
  const k = (keys, what) => `<div class="k"><span>${keys.map((x) => `<kbd>${x}</kbd>`).join('')}</span><em>${what}</em></div>`;
  const s = mount(`
    <div class="card small">
      ${name ? `<div class="steps"><span>1 · Driver</span><span>2 · Ride</span><b>3 · Street</b></div><h2>Welcome to the street, ${esc(name)}</h2>` : '<h2>Controls</h2>'}
      <div class="keys">
        ${k(['W', '↑'], 'Gas')}${k(['S', '↓'], 'Brake / reverse')}${k(['A', 'D'], 'Steer')}${k(['Space'], 'Handbrake (drift)')}
        ${k(['Q', 'E'], 'Radio preset')}${k(['T'], 'Open / close trunk (parked)')}${k(['Enter'], 'Enter a shop (on its pad)')}${k(['H'], 'Horn')}${k(['C'], 'Camera')}${k(['F'], 'Free camera')}${k(['B'], 'Copy debug info')}${k(['R'], 'Back to Ocean Drive')}${k(['Esc'], 'Pause')}
      </div>
      <p class="p">The stereo under your car is point and click: <b class="cy">drag or scroll the knob</b> for volume (click it to mute), and try <b class="pk">EQ → MEGA BASS</b>. Past volume 30 it starts to clip.</p>
      <p class="p">Everyone here loves loud bass. Park next to a crowd with your music loud enough and they'll dance, then pay. Spend it on gear: the <b class="cy">cyan</b> shop by the fountain sells speakers, subs and amps, the <b class="pk">pink</b> one in Barrio Color builds trunks, the <b class="yl">yellow</b> one at the port sells batteries. Rumor says there's a <b style="color:#9bff6a">green</b> one behind the containers. The hint under your cash says what to buy next.</p>
      <button id="c-ok" class="primary">Let's go ↵</button>
    </div>`, 'controls');
  s.q('#c-ok').addEventListener('click', onClose);
  s.onKey((e) => { if (e.code === 'Enter' || e.code === 'Escape') { e.preventDefault(); onClose(); } });
  setTimeout(() => s.q('#c-ok').focus(), 30);
  return s;
}

// the end: after the earth dances
export function ending({ name, plate, car, stats, onKeep, onTitle }) {
  const s = mount(`
    <div class="end-wrap">
      <div class="kick">FM Bolinha 97.3 · Breaking news</div>
      <div class="logo end">You made the earth dance</div>
      <p class="end-sub">Seismologists measured a <b>9.7 on the bass scale</b>. The epicenter: a ${esc(car)} with plate <b>${esc(plate)}</b>, parked under the antenna with the trunk open.</p>
      <div class="end-stats">${stats.map(([k, v]) => `<div><em>${esc(k)}</em><b>${esc(v)}</b></div>`).join('')}</div>
      <div class="menu"><button id="e-keep" class="primary">Keep cruising ↵</button><button id="e-title">Quit to title</button></div>
      <div class="end-name">Thanks for playing, ${esc(name || 'driver')}.</div>
    </div>`, 'ending');
  s.q('#e-keep').addEventListener('click', onKeep);
  s.q('#e-title').addEventListener('click', onTitle);
  menuNav(s, '.menu button');
  setTimeout(() => s.q('#e-keep').focus(), 1200);
  return s;
}
