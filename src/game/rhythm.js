/* rhythm.js — a show, Pump It Up style: one lane per switch (◀ ▼ ▲ ▶, and ● for the hop), arrows rising from the bottom
   to the targets at the top on the beat of whatever is playing. Hit the matching switch as each one reaches its target.
   Timing runs on the audio clock (key presses are stamped with audioContext.currentTime as they happen, and the output
   latency is taken into account), so it stays in sync with the music.
     PERFECT ±75 ms → 100 · GOOD ±150 ms → 50 · a press with nothing to hit (mashing) → −25 · score shown = points × FLOW */
import { MOVES, PERFECT, GOOD, SLOPPY, fmtPts } from './hydro.js';

const KEYMAP = { ArrowUp: 'U', KeyW: 'U', ArrowDown: 'D', KeyS: 'D', ArrowLeft: 'L', KeyA: 'L', ArrowRight: 'R', KeyD: 'R', Space: 'H' };
const LANE_ORDER = 'LDHUR'; // left to right, like a dance pad (← ↓ ↑ →), the hop in the middle
const W_PERFECT = 0.075, W_GOOD = 0.15, LEAD = 2.1; // seconds of notes visible below the targets
export const keyOf = (code) => KEYMAP[code];

export function makeRhythm(root, audio) {
  const el = document.createElement('div'); el.className = 'rhy'; el.hidden = true;
  el.innerHTML = `<div class="rhy-field"><div class="rhy-ticks"></div><div class="rhy-lanes"></div><div class="rhy-notes"></div><div class="rhy-pop"></div><div class="rhy-count"></div></div>
    <div class="rhy-foot"><span class="rhy-score"><b>0</b> <em></em></span><span class="rhy-keys"></span></div>`;
  root.appendChild(el);
  const q = (s) => el.querySelector(s), field = q('.rhy-field'), lanesEl = q('.rhy-lanes'), notesEl = q('.rhy-notes'), ticksEl = q('.rhy-ticks'), countEl = q('.rhy-count'), popEl = q('.rhy-pop');
  let S = null, popT = 0, hideT = 0;
  const flashT = {};

  function pop(text, cls) { popEl.textContent = text; popEl.className = 'rhy-pop on ' + cls; popT = 0.45; }
  // the target of a lane lights up when you hit its switch (gold on a perfect)
  function flash(k, cls) { const r = S?.rcp[k]; if (!r) return; r.className = 'rhy-rcp k' + k + ' ' + cls; flashT[k] = 0.12; }
  function judge(k, p) {
    // the closest not-yet-judged note of that key inside the window
    let best = null, bd = Infinity;
    for (const n of S.notes) { if (n.j || n.k !== k) continue; const d = Math.abs(p - (n.t + S.lat)); if (d < bd) { bd = d; best = n; } }
    if (best && bd <= W_GOOD) {
      const perfect = bd <= W_PERFECT; best.j = perfect ? 'perfect' : 'good'; best.el.style.display = 'none'; // hit: gone (the target flashes instead)
      S.base += perfect ? PERFECT : GOOD; S[perfect ? 'perfects' : 'goods']++;
      pop(perfect ? 'PERFECT' : 'GOOD', best.j); flash(k, best.j); S.onHit(k, perfect ? 1 : 0.7, best.j);
    } else { S.base = Math.max(0, S.base - SLOPPY); S.sloppy++; pop('SLOPPY', 'miss'); flash(k, 'press'); S.onHit(k, 0.45, 'sloppy'); }
    S.onScore(Math.round(S.base * S.flow));
  }
  function onKey(e) {
    if (!S || e.repeat) return; const k = KEYMAP[e.code]; if (!k) return;
    e.preventDefault();
    if (!S.moves.includes(k)) return; // a switch you don't have
    const p = audio.ctx.currentTime;
    if (p < S.firstT + S.lat - 0.4) return; // during the count-in
    judge(k, p);
  }

  const api = {
    get active() { return !!S; },
    get score() { return S ? Math.round(S.base * S.flow) : 0; },
    // chart: { bars, notes: [{ b, k }] } · clock: { t0 (audio time of a bar start), spb } · moves: 'UD…' · flow: the multiplier
    start({ chart, clock, moves, flow, need, onHit = () => {}, onScore = () => {}, onEnd = () => {}, autoplay = false }) {
      const ctx = audio.ctx, now = ctx.currentTime, spb = clock.spb, bar = spb * 4;
      // the next bar start at least 0.5 s away is the count-in; the chart starts one bar later
      let t = clock.t0; while (t < now + 0.5) t += bar; while (t - bar > now + 0.5) t -= bar;
      const start = t + bar, lat = Math.min(0.12, ctx.outputLatency || ctx.baseLatency || 0);
      // a lane for every switch the chart uses
      const lanes = [...LANE_ORDER].filter((k) => chart.notes.some((n) => n.k === k)), lane = Object.fromEntries(lanes.map((k, i) => [k, i]));
      el.style.setProperty('--lanes', lanes.length);
      S = { chart, moves, flow, need, spb, lat, countT: t, firstT: start, endT: start + chart.bars * bar + spb, base: 0, perfects: 0, goods: 0, misses: 0, sloppy: 0, onHit, onScore, onEnd, autoplay, rcp: {},
        notes: chart.notes.map((n) => ({ ...n, t: start + n.b * spb, j: null, el: null, lane: lane[n.k] })) };
      lanesEl.innerHTML = lanes.map((k) => `<div class="rhy-lane"><i class="rhy-rcp k${k}">${MOVES[k]}</i></div>`).join('');
      lanes.forEach((k, i) => { S.rcp[k] = lanesEl.children[i].firstChild; });
      notesEl.innerHTML = ''; ticksEl.innerHTML = '';
      for (const n of S.notes) { const d = document.createElement('i'); d.className = 'rhy-note k' + n.k; d.textContent = MOVES[n.k]; d.style.setProperty('--lane', n.lane); notesEl.appendChild(d); n.el = d; }
      S.ticks = []; for (let b = -4; b <= chart.bars * 4; b++) { const d = document.createElement('i'); d.className = b % 4 === 0 ? 'bar' : ''; ticksEl.appendChild(d); S.ticks.push({ t: start + b * spb, el: d }); }
      q('.rhy-keys').innerHTML = (moves.includes('H') ? '<small>Space = ●</small> ' : '') + '<small>arrows or WASD</small>';
      q('.rhy-score b').textContent = '0'; q('.rhy-score em').textContent = `/ ${fmtPts(need)}`;
      el.hidden = false; el.classList.remove('done', 'pass', 'fail'); hideT = 0;
      addEventListener('keydown', onKey, true);
    },
    update(dt) {
      if (popT > 0 && (popT -= dt) <= 0) popEl.className = 'rhy-pop';
      for (const k in flashT) if (flashT[k] > 0 && (flashT[k] -= dt) <= 0 && S?.rcp[k]) S.rcp[k].className = 'rhy-rcp k' + k;
      if (!S) { if (hideT > 0 && (hideT -= dt) <= 0) el.hidden = true; return; }
      const now = audio.ctx.currentTime, H = field.clientHeight, hitY = H * 0.1, pxs = (H - hitY) / LEAD;
      const y = (t) => hitY + (t + S.lat - now) * pxs; // rising: notes below the target are still to come
      for (const n of S.notes) {
        if (S.autoplay && !n.j && now >= n.t + S.lat - 0.004) judge(n.k, n.t + S.lat);
        if (!n.j && now > n.t + S.lat + W_GOOD) { n.j = 'miss'; n.el.classList.add('missed'); S.misses++; pop('MISS', 'miss'); S.onHit(n.k, 0, 'miss'); }
        const py = y(n.t), vis = py > -60 && py < H + 60 && !(n.j && n.j !== 'miss');
        n.el.style.display = vis ? 'grid' : 'none'; if (vis) n.el.style.transform = `translateY(${py.toFixed(1)}px)`;
      }
      for (const k of S.ticks) { const py = y(k.t), on = py > 0 && py < H; k.el.style.display = on ? 'block' : 'none'; if (on) k.el.style.transform = `translateY(${py.toFixed(1)}px)`; }
      // the count-in: 3 · 2 · 1 · ¡DALE!
      const cb = Math.floor((now + S.lat - S.countT) / S.spb), txt = now + S.lat < S.countT ? '' : cb === 0 ? '3' : cb === 1 ? '2' : cb === 2 ? '1' : cb === 3 ? '¡DALE!' : '';
      if (countEl.textContent !== txt) countEl.textContent = txt;
      q('.rhy-score b').textContent = fmtPts(Math.round(S.base * S.flow));
      el.classList.toggle('pass', S.base * S.flow >= S.need);
      if (now > S.endT + S.lat) api.finish();
    },
    finish(cancelled = false) {
      if (!S) return; const s = S; S = null; removeEventListener('keydown', onKey, true);
      const score = Math.round(s.base * s.flow), pass = !cancelled && score >= s.need;
      countEl.textContent = cancelled ? '' : pass ? '¡ESO!' : 'BOOO…'; el.classList.add('done', pass ? 'pass' : 'fail'); hideT = cancelled ? 0.01 : 2.2;
      s.onEnd({ score, need: s.need, pass, cancelled, perfects: s.perfects, goods: s.goods, misses: s.misses, sloppy: s.sloppy, notes: s.notes.length });
    },
    cancel() { api.finish(true); },
  };
  return api;
}
