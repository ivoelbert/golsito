/* dialogue.js — PS2-style subtitles with mumbled gibberish voices, loudness tags over nearby crowds, and "+$" popups. */
import * as THREE from 'three';
import { fmtW, money, niceMoney, atDistance, NEAR } from '../game/loud.js';
import { REVISIT, CORTES, CORTES_TIP } from '../world/people.js';
import { ARC } from '../world/plan.js';
import { MOVES, maxBase, fmtPts } from '../game/hydro.js';
const baseTip = (g) => niceMoney(g.reward * CORTES_TIP);

const CPS = 32; // typewriter speed (characters per second); the mumble is spread over the same time

export class Dialogue {
  constructor(root, audio) {
    this.a = audio; this.cur = null; this.queue = [];
    this.el = document.createElement('div'); this.el.className = 'subs'; this.el.innerHTML = '<b class="who"></b><span class="line"></span>'; root.appendChild(this.el);
    this.who = this.el.querySelector('.who'); this.line = this.el.querySelector('.line');
  }
  say(msg) {
    if (this.cur && this.cur.t < this.cur.text.length / CPS + 0.4) { if (this.queue.length < 2) this.queue.push(msg); return; }
    this.start(msg);
  }
  start(msg) {
    this.cur = { ...msg, t: 0 }; this.who.textContent = msg.who; this.who.style.color = msg.color || '#ff4fa3';
    this.el.classList.add('on'); this.cur.mouth = this.a.mumble(msg.text, msg.text.length / CPS, msg.voice);
  }
  update(dt) {
    const c = this.cur; if (!c) return;
    c.t += dt; this.line.textContent = c.text.slice(0, Math.floor(c.t * CPS));
    if (c.t > c.text.length / CPS + 2.4 || (c.valid && !c.valid())) { // done, or no longer true (the dare once they've tipped): next
      c.mouth?.stop(); this.cur = null; this.el.classList.remove('on');
      while (this.queue.length && this.queue[0].valid && !this.queue[0].valid()) this.queue.shift(); // no longer true: skip it
      if (this.queue.length) this.start(this.queue.shift());
    }
  }
  clear() { this.cur?.mouth?.stop(); this.cur = null; this.queue.length = 0; this.el.classList.remove('on'); }
}

// what it would take to win a crowd over from here (the yellow line under its tag). s = Stereo.reach()
function coach(g, s) {
  if (s.kind === 'none') return 'no source · SRC or a preset 1–6';
  if (s.kind === 'static') return 'no signal · Q / E for another station';
  if (atDistance(s.all, 0) < g.need) return 'too loud for your gear · upgrade first';
  const closer = atDistance(s.all, g.dist) < g.need, d = closer ? 0 : g.dist, out = [];
  if (closer) out.push('park closer');
  const trunk = s.canOpen && atDistance(s.knob, d) < g.need; // even with the knob maxed it takes the trunk
  if (trunk) out.push('open the trunk (T)');
  if (!s.volMax && atDistance(trunk ? s.nowOpen : s.now, d) < g.need) out.push('turn the knob up');
  return out.join(' + ');
}

/* Crowds on screen, two ways:
   - a small floating marker over each nearby group (name + what they need / the cortes count / ✓), kept fully on screen
   - the group you're parked at (in earshot) moves into one card at the top center: status, the bar, what they say
     (the Dialogue subtitles live inside it) and the yellow hint. A little ▼ over their heads shows who it is. */
const STATE_COLOR = { no: '#ff4fa3', ok: '#8dff9a', dance: '#8dff9a', tip: '#ffd23f' };
export class CrowdTags {
  constructor(root, hype = 6, isFan = () => false, dialogue = null, tipFor = baseTip) {
    this.root = root; this.hype = hype; this.isFan = isFan; this.tipFor = tipFor; this.marks = []; this.v = new THREE.Vector3();
    for (let i = 0; i < 4; i++) {
      const el = document.createElement('div'); el.className = 'cmark'; el.style.display = 'none'; el.innerHTML = '<b></b><span></span>';
      root.appendChild(el); this.marks.push(el);
    }
    const c = this.card = document.createElement('div'); c.className = 'ccard';
    c.innerHTML = '<div class="cc-top"><b class="cc-pill"></b><span class="cc-name"></span><i class="cc-you"></i></div><u class="cc-bar"></u><em class="cc-hint"></em>';
    root.appendChild(c);
    this.q = { pill: c.querySelector('.cc-pill'), name: c.querySelector('.cc-name'), you: c.querySelector('.cc-you'), bar: c.querySelector('.cc-bar'), hint: c.querySelector('.cc-hint') };
    if (dialogue) c.insertBefore(dialogue.el, this.q.hint); // the subtitles are part of the card
  }
  // arc 2: what a crowd wants (moves + score), your best possible score with your gear, and what's missing. i = arc2.tagInfo()
  describe2(g, t, i) {
    const need = g.need, want = [...new Set(g.chart.notes.map((n) => n.k))].sort((a, b) => 'UDLRH'.indexOf(a) - 'UDLRH'.indexOf(b)).join('');
    const moves = [...want].map((k) => MOVES[k]).join(''), missing = [...want].filter((k) => !i.moves.includes(k)), best = Math.round(maxBase(g.chart) * i.flow);
    if (i.show === g) { const live = i.live, ok = live >= need;
      return { cls: ok ? 'tip' : 'dance', b: `${fmtPts(live)} / ${fmtPts(need)}`, name: `${g.K.name} · the show`, you: '', hint: ok ? '¡ya! keep going' : '', p: Math.min(1, live / need), short: fmtPts(live) }; }
    const kitFor = missing.includes('H') ? 'the hopper kit' : missing.includes('L') || missing.includes('R') ? 'the 4-pump kit' : 'a 2-pump kit';
    if (g.special) {
      const hint = !i.maxed ? 'needs the Pistón Cohete · Talleres Órbita (green, Los Pozos)' : !i.allFans ? `win over the whole town first · ${i.fans}/${i.total}` : !i.music ? 'needs music · put on a station' : g.engaged ? 'X · the final show' : 'stop next to them';
      return { cls: i.maxed && i.allFans ? 'tip' : 'no', b: 'LA GRAN EXHIBICIÓN', name: `wants ${fmtPts(need)} · ${moves}`, you: i.beaten ? 'you hopped into orbit ✓' : '', hint: g.inRange || g.engaged ? hint : '', p: null, short: 'GRAN EXHIBICIÓN' };
    }
    const paid = t < g.paidUntil, fan = this.isFan(g.id), can = !missing.length && best >= need;
    const hint = !g.inRange ? '' : missing.length ? `needs ${missing.map((k) => MOVES[k]).join('')} · ${kitFor} (Hidráulica El Brinco)` : !i.music ? 'needs music · put on a station'
      : best < need ? 'your best is too low · more batteries or style' : g.engaged ? 'X · start the show' : 'stop next to them';
    return {
      cls: (paid ? 'ok' : can ? 'ok' : 'no') + (paid ? ' paid' : ''),
      b: `wants ${fmtPts(need)} · ${moves}`,
      name: paid ? `${g.K.name} · paid ✓` : fan ? `${g.K.name} · fans · ${money(niceMoney(g.reward * REVISIT))}` : `${g.K.name} · ${money(g.reward)}`,
      you: missing.length || !i.moves ? '' : `your best: ${fmtPts(best)}`, hint, p: null, short: paid ? '✓' : `${fmtPts(need)} ${moves}`,
    };
  }
  // everything a group's tag says right now
  describe(g, t, reach) {
    if (ARC === 2) return this.describe2(g, t, reach);
    if (g.tag) { const o = g.tag; return { cls: o.cls || 'no', b: o.b, name: o.span, you: o.i || '', hint: o.em || '', p: o.p ?? null, short: o.b }; } // the FM crew (game/finale.js)
    const paid = t < g.paidUntil, ok = g.heard >= g.need, fan = this.isFan(g.id);
    const filling = g.state === 'dance' && !g.done, daring = !filling && paid && g.dare; // after the payout they dare you to do cortes
    const cls = filling ? 'dance' : daring ? 'tip' : g.state === 'dance' ? 'dance' : ok ? 'ok' : 'no';
    return {
      cls: cls + (paid && !daring ? ' paid' : ''),
      b: daring ? `tirá cortes! · ${g.cortes}/${CORTES}` : filling || (paid && g.state === 'dance') ? 'dancing!' : paid ? 'paid ✓' : `needs ${fmtW(g.need)}`,
      name: daring ? `${g.K.name} · ${money(this.tipFor(g))} tip` : paid ? (g.state === 'dance' ? `${g.K.name} · paid ✓` : g.K.name) : fan ? `${g.K.name} · fans · ${money(niceMoney(g.reward * REVISIT))}` : `${g.K.name} · ${money(g.reward)}`,
      you: !g.inRange ? 'come closer' : daring ? '' : g.heard > 0 ? `you: ${fmtW(g.heard)}` : '',
      hint: daring ? (g.inRange ? 'stop + hold Space + tap W' : '') : g.inRange && !ok && reach && !paid ? coach(g, reach) : '',
      p: filling ? g.hype / this.hype : daring ? g.cortes / CORTES : null, // how long until they pay (green), then the cortes they want (gold)
      short: daring ? `cortes ${g.cortes}/${CORTES}` : paid ? '✓' : fmtW(g.need),
    };
  }
  update(groups, camera, t, reach) {
    const near = groups.filter((g) => g.dist < 60).sort((a, b) => a.dist - b.dist).slice(0, 4);
    const active = near.find((g) => g.engaged) || null, c = this.card, q = this.q; // the card: only the group you've stopped next to
    c.classList.toggle('active', !!active);
    if (active) {
      const d = this.describe(active, t, reach), set = (el, txt) => { if (el.textContent !== txt) el.textContent = txt; };
      c.dataset.cls = d.cls; c.style.setProperty('--c', STATE_COLOR[d.cls.split(' ')[0]] || '#ff4fa3'); c.style.setProperty('--g', active.K?.color || '#ff4fa3');
      set(q.pill, d.b); set(q.name, d.name); set(q.you, d.you); set(q.hint, d.hint);
      q.bar.style.display = d.p != null ? 'block' : 'none'; if (d.p != null) q.bar.style.setProperty('--p', Math.round(Math.min(1, d.p) * 100) + '%');
      const r = q.pill.getBoundingClientRect(); active.tagX = r.left + r.width / 2 + 'px'; active.tagY = r.top + 'px'; // "+$" pops out of the card
    }
    const cr = c.offsetParent ? c.getBoundingClientRect() : null; // (hidden: no card to dodge)
    this.marks.forEach((el, i) => {
      const g = near[i]; if (!g) { el.style.display = 'none'; return; }
      this.v.set(g.x, g.y + 2.7, g.z).project(camera);
      if (this.v.z > 1 || Math.abs(this.v.x) > 1.05 || Math.abs(this.v.y) > 1.05) { el.style.display = 'none'; return; }
      el.style.display = 'block';
      const here = g === active, d = here ? null : this.describe(g, t, reach), cls = 'cmark ' + (here ? 'here' : d.cls);
      if (el.className !== cls) el.className = cls;
      const name = here ? '▼' : g.K?.name || g.tag?.span || '', val = here ? '' : d.short;
      if (el.firstChild.textContent !== name) el.firstChild.textContent = name;
      if (el.lastChild.textContent !== val) el.lastChild.textContent = val;
      if (!here) el.style.setProperty('--c', STATE_COLOR[d.cls.split(' ')[0]] || '#ff4fa3');
      el.style.setProperty('--g', g.K?.color || '#ff4fa3');
      // anchored at its bottom center over their heads, clamped so the whole marker stays on screen (and above the stereo)
      const w = el.offsetWidth, h = el.offsetHeight, pad = 8;
      const x = Math.max(w / 2 + pad, Math.min(innerWidth - w / 2 - pad, ((this.v.x + 1) / 2) * innerWidth));
      const y = Math.max(h + pad, Math.min(innerHeight * 0.78, ((1 - this.v.y) / 2) * innerHeight));
      el.style.left = x + 'px'; el.style.top = y + 'px';
      // a marker under the card would fight with it: hide it (the card says more anyway)
      const under = cr && x + w / 2 > cr.left && x - w / 2 < cr.right && y > cr.top && y - h < cr.bottom;
      el.style.visibility = under ? 'hidden' : 'visible';
      if (!here) { g.tagX = el.style.left; g.tagY = (y - h) + 'px'; }
    });
  }
  // not driving (paused, a cutscene...): no markers, no group in the card (lines still show)
  idle() { this.card.classList.remove('active'); this.marks.forEach((el) => (el.style.display = 'none')); }
  // "+$40" floating up from a group's tag
  money(g, amount, kind) {
    const el = document.createElement('div'); el.className = 'money' + (kind === 'tip' ? ' tip' : ''); el.textContent = '+' + money(amount) + (kind === 'tip' ? ' tip' : '');
    el.style.left = g.tagX || '50%'; el.style.top = g.tagY || '40%'; this.root.appendChild(el);
    setTimeout(() => el.remove(), 1500);
  }
}
