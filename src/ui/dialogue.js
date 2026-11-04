/* dialogue.js — PS2-style subtitles with mumbled gibberish voices, loudness tags over nearby crowds, and "+$" popups. */
import * as THREE from 'three';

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
    this.el.classList.add('on'); this.a.mumble(msg.text, msg.text.length / CPS, msg.voice);
  }
  update(dt) {
    const c = this.cur; if (!c) return;
    c.t += dt; this.line.textContent = c.text.slice(0, Math.floor(c.t * CPS));
    if (c.t > c.text.length / CPS + 2.4) { this.cur = null; this.el.classList.remove('on'); if (this.queue.length) this.start(this.queue.shift()); }
  }
  clear() { this.cur = null; this.queue.length = 0; this.el.classList.remove('on'); }
}

// tags over the nearest crowds: what they need, and whether you're loud enough from where you are
export class CrowdTags {
  constructor(root) {
    this.root = root; this.tags = []; this.v = new THREE.Vector3();
    for (let i = 0; i < 4; i++) {
      const el = document.createElement('div'); el.className = 'ctag'; el.style.display = 'none'; el.innerHTML = '<b></b><span></span>';
      root.appendChild(el); this.tags.push(el);
    }
  }
  update(groups, camera, t) {
    const near = groups.filter((g) => g.dist < 60).sort((a, b) => a.dist - b.dist).slice(0, 4);
    this.tags.forEach((el, i) => {
      const g = near[i]; if (!g) { el.style.display = 'none'; return; }
      this.v.set(g.x, g.y + 2.7, g.z).project(camera);
      if (this.v.z > 1 || Math.abs(this.v.x) > 1.1 || Math.abs(this.v.y) > 1.1) { el.style.display = 'none'; return; }
      el.style.display = 'grid';
      const m = innerHeight * 0.09; // keep the whole pill on screen
      el.style.left = Math.max(m, Math.min(innerWidth - m, ((this.v.x + 1) / 2) * innerWidth)) + 'px';
      el.style.top = Math.max(m * 0.7, ((1 - this.v.y) / 2) * innerHeight) + 'px';
      const paid = t < g.paidUntil, ok = g.eff >= g.threshold;
      el.className = 'ctag ' + (g.state === 'dance' ? 'dance' : ok ? 'ok' : 'no') + (paid ? ' paid' : '');
      el.querySelector('b').textContent = `♪ ${g.threshold} dB`;
      el.querySelector('span').textContent = paid ? `${g.K.name} · paid ✓` : `${g.K.name} · $${g.reward}`;
      g.tagX = el.style.left; g.tagY = el.style.top;
    });
  }
  // "+$40" floating up from a group's tag
  money(g, amount) {
    const el = document.createElement('div'); el.className = 'money'; el.textContent = `+$${amount}`;
    el.style.left = g.tagX || '50%'; el.style.top = g.tagY || '40%'; this.root.appendChild(el);
    setTimeout(() => el.remove(), 1500);
  }
}
