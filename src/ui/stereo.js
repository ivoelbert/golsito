/* stereo.js — the head unit pinned under the car: a 2000s single-DIN with a blue dot-matrix LCD.
   Point and click: drag or scroll the volume knob (click it to mute), buttons for source / tracks / EQ / loudness, presets 1–6. */
import { EQ_PRESETS, HEAD_UNITS } from '../audio/audio.js';
import { PRESET_FREQS } from '../audio/radio.js';

const EQS = Object.keys(EQ_PRESETS);
const WIDTH = 24; // LCD characters on the top row

export class Stereo {
  constructor(parent, audio, radio, saved = {}, onChange = () => {}) {
    this.a = audio; this.r = radio; this.onChange = onChange; this.unit = HEAD_UNITS['CD-2000'];
    this.st = { vol: saved.vol ?? 18, eq: saved.eq ?? 'POP', loud: !!saved.loud, mute: false, preset: saved.preset ?? 1, src: 'FM' };
    this.msg = null; this.msgT = 0; this.scroll = 0; this.scrollT = 0; this.clipT = 0; this.peak = 0;
    const el = this.el = document.createElement('div'); el.className = 'stereo';
    el.innerHTML = `
      <div class="face">
        <div class="screw s1"></div><div class="screw s2"></div><div class="screw s3"></div><div class="screw s4"></div>
        <div class="knob-zone">
          <canvas class="ring" width="120" height="120"></canvas>
          <div class="knob" title="Volume: drag up/down or scroll · click to mute"><i></i></div>
          <span class="lbl">VOL · PUSH MUTE</span>
        </div>
        <div class="mid">
          <div class="brand"><b>WOOFER KING</b><span>CD-2000</span><em>MEGA&nbsp;BASS</em><i class="slot"></i></div>
          <div class="lcd">
            <canvas class="spec" width="66" height="30"></canvas>
            <div class="lcd-main">
              <div class="row1"><span class="src">FM1</span><span class="text"></span></div>
              <div class="row2"><span class="vol">VOL 18</span><span class="eq">POP</span><span class="loud">LOUD</span><span class="clk">21:47</span><span class="clip">CLIP</span></div>
            </div>
          </div>
          <div class="presets">${[1, 2, 3, 4, 5, 6].map((p) => `<button data-p="${p}">${p}</button>`).join('')}</div>
        </div>
        <div class="keys">
          <button data-a="prev" title="Previous preset">|◀◀</button><button data-a="next" title="Next preset">▶▶|</button><button data-a="eject" title="Eject">⏏</button>
          <button data-a="src" title="Source">SRC</button><button data-a="eq" title="EQ preset">EQ</button><button data-a="loud" title="Loudness">LOUD</button>
          <button data-a="mute" class="wide" title="Mute">MUTE</button>
        </div>
      </div>`;
    parent.appendChild(el);
    const q = (s) => el.querySelector(s);
    this.ui = { ring: q('.ring').getContext('2d'), knob: q('.knob'), spec: q('.spec').getContext('2d'), src: q('.src'), text: q('.text'), vol: q('.vol'),
      eq: q('.eq'), loud: q('.loud'), clk: q('.clk'), clip: q('.clip'), presets: [...el.querySelectorAll('[data-p]')] };

    // buttons never take keyboard focus (so Space stays the handbrake)
    el.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; this.tick();
      if (b.dataset.p) return this.preset(+b.dataset.p);
      ({ prev: () => this.step(-1), next: () => this.step(1), eject: () => this.show(this.st.src === 'CD' ? 'NO DISC' : 'CD SLOT EMPTY'), src: () => this.source(),
        eq: () => this.setEq(EQS[(EQS.indexOf(this.st.eq) + 1) % EQS.length]), loud: () => this.set({ loud: !this.st.loud }, this.st.loud ? 'LOUD OFF' : 'LOUD ON'),
        mute: () => this.toggleMute() })[b.dataset.a]?.();
    });
    // the knob: drag vertically (or horizontally), scroll anywhere on the unit, click to mute
    let drag = null;
    this.ui.knob.addEventListener('pointerdown', (e) => { e.preventDefault(); drag = { y: e.clientY, x: e.clientX, acc: 0, moved: false }; this.ui.knob.setPointerCapture(e.pointerId); });
    this.ui.knob.addEventListener('pointermove', (e) => {
      if (!drag) return; drag.acc += (drag.y - e.clientY) + (e.clientX - drag.x) * 0.6; drag.y = e.clientY; drag.x = e.clientX;
      while (Math.abs(drag.acc) >= 7) { const d = Math.sign(drag.acc); drag.acc -= d * 7; drag.moved = true; this.volume(this.st.vol + d); }
    });
    this.ui.knob.addEventListener('pointerup', () => { if (drag && !drag.moved) { this.tick(); this.toggleMute(); } drag = null; });
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.volume(this.st.vol + (e.deltaY < 0 ? 1 : -1)); }, { passive: false });
    this.apply();
  }
  tick() { this.a.beep(1500, 0.025, 0.03); }
  show(text, secs = 1.4) { this.msg = text; this.msgT = secs; }
  set(patch, msg) { Object.assign(this.st, patch); this.apply(); if (msg) this.show(msg); this.onChange(this.save()); }
  save() { const { vol, eq, loud, preset } = this.st; return { vol, eq, loud, preset }; }
  apply() { this.a.setStereo({ vol: this.st.vol, eq: this.st.eq, loud: this.st.loud, mute: this.st.mute }); }
  volume(v) { v = Math.max(0, Math.min(this.unit.maxVol, v)); if (v === this.st.vol && !this.st.mute) return; this.set({ vol: v, mute: false }, v >= this.unit.maxVol ? 'VOLUME MAX' : `VOLUME ${v}`); }
  toggleMute() { this.set({ mute: !this.st.mute }, this.st.mute ? 'MUTE OFF' : 'MUTE'); }
  setEq(name) { this.set({ eq: name }, `EQ ${name}`); }
  preset(p) {
    if (this.st.src !== 'FM') this.st.src = 'FM';
    const s = this.r.tune(p); this.set({ preset: p }, `P${p} ${PRESET_FREQS[p - 1]} ${s.static ? 'NO SIGNAL' : s.short}`);
  }
  step(d) { if (this.st.src !== 'FM') return this.show('NO DISC'); this.preset(((this.st.preset - 1 + d + 6) % 6) + 1); }
  source() {
    if (this.st.src === 'FM') { this.st.src = 'CD'; this.r.setStatic(false); this.r.idx = 2; this.show('CD  NO DISC'); }
    else { this.st.src = 'FM'; this.preset(this.st.preset); }
  }
  // How loud the system is, in "game dB" (what crowds compare against). Depends on the knob, EQ, LOUD and the head unit.
  rating() {
    const st = this.st, u = this.unit;
    if (st.mute || st.vol <= 0 || st.src !== 'FM') return { db: 0, kind: st.mute ? 'mute' : 'silent' };
    let db = u.baseDb + 20 * Math.log10(Math.min(st.vol, u.cleanVol) / u.cleanVol) + Math.max(0, st.vol - u.cleanVol) * 0.45;
    db += { FLAT: 0, POP: 0.5, ROCK: 1, 'MEGA BASS': 3 }[st.eq] || 0;
    if (st.loud) db += st.vol < 20 ? 2 : 0.5;
    return { db, kind: this.r.station.static ? 'static' : 'music' };
  }
  // keyboard Q/E still work: keep the LCD in sync
  external(d) { this.step(d); }

  update(dt, clock) {
    const u = this.ui, st = this.st, station = this.r.station;
    // top row: a temporary message, or the scrolling station + track
    let text;
    if (this.msgT > 0) { this.msgT -= dt; text = this.msg.padEnd(WIDTH).slice(0, WIDTH); }
    else {
      const full = st.src === 'CD' ? 'CD  NO DISC' : station.static ? `${PRESET_FREQS[st.preset - 1]} MHz  ~ NO SIGNAL ~` : `${station.name}  *  ${this.r.track}  *  `;
      if (full.length <= WIDTH) text = full.padEnd(WIDTH);
      else { this.scrollT += dt; if (this.scrollT > 0.16) { this.scrollT = 0; this.scroll = (this.scroll + 1) % full.length; } text = (full + full).slice(this.scroll, this.scroll + WIDTH); }
    }
    u.text.textContent = text.toUpperCase();
    u.src.textContent = st.src === 'CD' ? 'CD' : 'FM' + (st.preset <= 3 ? 1 : 2);
    u.vol.textContent = st.mute ? 'MUTE' : `VOL ${String(st.vol).padStart(2, '0')}`;
    u.eq.textContent = st.eq; u.loud.classList.toggle('on', st.loud); u.clk.textContent = clock;
    u.presets.forEach((b) => b.classList.toggle('on', st.src === 'FM' && +b.dataset.p === st.preset));
    // clip light: the clipper is being hit
    const c = this.a.clipLevel(); this.clipLevelNow = c; if (c > 1) this.clipT = 0.25; this.clipT -= dt;
    u.clip.classList.toggle('on', this.clipT > 0);
    // knob + LED ring
    u.knob.style.transform = `rotate(${-135 + (st.vol / this.unit.maxVol) * 270}deg)`;
    const g = u.ring, N = 24; g.clearRect(0, 0, 120, 120);
    for (let i = 0; i < N; i++) {
      const a = ((-225 + (i / (N - 1)) * 270) * Math.PI) / 180, lit = !st.mute && i < Math.round((st.vol / this.unit.maxVol) * N);
      const zone = i / N < this.unit.cleanVol / this.unit.maxVol - 0.1 ? '#2de2e6' : i / N < this.unit.cleanVol / this.unit.maxVol ? '#ffb347' : '#ff3a5a';
      g.fillStyle = lit ? zone : '#1c2232'; g.shadowColor = zone; g.shadowBlur = lit ? 6 : 0;
      g.beginPath(); g.arc(60 + Math.cos(a) * 52, 60 + Math.sin(a) * 52, 3.4, 0, 7); g.fill();
    }
    // spectrum analyzer
    const s = u.spec, bars = this.a.spectrum(11); s.clearRect(0, 0, 66, 30);
    bars.forEach((v, i) => { const h = Math.round(v * 7); for (let k = 0; k < 7; k++) { s.fillStyle = k < h ? (k > 5 ? '#ff6a8a' : '#9ff0ff') : '#16305a'; s.fillRect(1 + i * 6, 26 - k * 4, 5, 3); } });
  }
}
