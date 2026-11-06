/* dialogue.js — PS2-style subtitles with mumbled gibberish voices, loudness tags over nearby crowds, and "+$" popups. */
import * as THREE from 'three';
import { fmtW, money, niceMoney, atDistance, NEAR } from '../game/loud.js';
import { REVISIT, CORTES, CORTES_TIP } from '../world/people.js';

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

// tags over the nearest crowds: what they need, and whether you're loud enough from where you are
export class CrowdTags {
  constructor(root, hype = 6, isFan = () => false) {
    this.root = root; this.hype = hype; this.isFan = isFan; this.tags = []; this.v = new THREE.Vector3();
    for (let i = 0; i < 4; i++) {
      const el = document.createElement('div'); el.className = 'ctag'; el.style.display = 'none'; el.innerHTML = '<b></b><span></span><i></i><em></em><u></u>';
      root.appendChild(el); this.tags.push(el);
    }
  }
  update(groups, camera, t, reach) {
    const near = groups.filter((g) => g.dist < 60).sort((a, b) => a.dist - b.dist).slice(0, 4);
    this.tags.forEach((el, i) => {
      const g = near[i]; if (!g) { el.style.display = 'none'; return; }
      this.v.set(g.x, g.y + 2.7, g.z).project(camera);
      if (this.v.z > 1 || Math.abs(this.v.x) > 1.1 || Math.abs(this.v.y) > 1.1) { el.style.display = 'none'; return; }
      el.style.display = 'grid';
      const m = innerHeight * 0.09; // keep the whole pill on screen
      el.style.left = Math.max(m, Math.min(innerWidth - m, ((this.v.x + 1) / 2) * innerWidth)) + 'px';
      el.style.top = Math.max(m * 0.7, ((1 - this.v.y) / 2) * innerHeight) + 'px';
      if (g.tag) { // the FM crew (game/finale.js) writes its own tag
        const o = g.tag, bar = el.querySelector('u'); el.className = 'ctag ' + (o.cls || 'no');
        el.querySelector('b').textContent = o.b; el.querySelector('span').textContent = o.span; el.querySelector('i').textContent = o.i || ''; el.querySelector('em').textContent = o.em || '';
        bar.style.display = o.p != null ? 'block' : 'none'; if (o.p != null) bar.style.setProperty('--p', Math.round(o.p * 100) + '%');
        g.tagX = el.style.left; g.tagY = el.style.top; return;
      }
      const paid = t < g.paidUntil, ok = g.heard >= g.need, fan = this.isFan(g.id);
      const filling = g.state === 'dance' && !g.done, daring = !filling && paid && g.dare; // after the payout: they dare you to do cortes for a tip
      el.className = 'ctag ' + (filling ? 'dance' : daring ? 'tip' : g.state === 'dance' ? 'dance' : ok ? 'ok' : 'no') + (paid && !daring ? ' paid' : '');
      el.querySelector('b').textContent = daring ? `tirá cortes! · ${g.cortes}/${CORTES}` : `needs ${fmtW(g.need)}`;
      el.querySelector('span').textContent = daring ? `${g.K.name} · ${money(niceMoney(g.reward * CORTES_TIP))} tip`
        : paid ? `${g.K.name} · paid ✓` : fan ? `${g.K.name} · fans · ${money(niceMoney(g.reward * REVISIT))}` : `${g.K.name} · ${money(g.reward)}`;
      el.querySelector('i').textContent = !g.inRange ? 'come closer' : daring ? '' : g.heard > 0 ? `you: ${fmtW(g.heard)}` : '';
      el.querySelector('em').textContent = daring ? (g.inRange ? 'stop + hold Space + tap W' : '') : g.inRange && !ok && reach && !paid ? coach(g, reach) : '';
      // the bar: how long until they pay (green), then the cortes they want (gold)
      const bar = el.querySelector('u'), p = filling ? g.hype / this.hype : daring ? g.cortes / CORTES : null;
      bar.style.display = p != null ? 'block' : 'none'; if (p != null) bar.style.setProperty('--p', Math.round(p * 100) + '%');
      g.tagX = el.style.left; g.tagY = el.style.top;
    });
  }
  // "+$40" floating up from a group's tag
  money(g, amount, kind) {
    const el = document.createElement('div'); el.className = 'money' + (kind === 'tip' ? ' tip' : ''); el.textContent = '+' + money(amount) + (kind === 'tip' ? ' tip' : '');
    el.style.left = g.tagX || '50%'; el.style.top = g.tagY || '40%'; this.root.appendChild(el);
    setTimeout(() => el.remove(), 1500);
  }
}
