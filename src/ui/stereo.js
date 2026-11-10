/* stereo.js — the head unit pinned under the car: a 2000s single-DIN. Which one depends on what you bought
   (CD-2000 blue LCD → MP3-9000 red LCD → pirate DSP-666 green LCD).
   Point and click: grab and turn the volume knob (or scroll), buttons for source / tracks / EQ / loudness / trunk, presets 1–6.
   SRC opens the custom radio (your own songs, in order: audio/player.js + ui/radio.js), ⏏ stops whatever plays (silence; the list stays). */
import { PRESET_FREQS } from '../audio/radio.js';
import { CustomRadio } from '../audio/player.js';
import { PARTS } from '../game/parts.js';

const WIDTH = 24; // LCD characters on the top row
export const STEREO_DEFAULTS = { vol: 27, eq: 'MEGA BASS', loud: true, preset: 1 }; // how a new game's stereo comes
const LCD = { cd: ['#9ff0ff', '#4ad8ff', '#2a8aff88', 'radial-gradient(120% 140% at 50% 0%, #0f3a78 0%, #0a2250 55%, #061433 100%)', '#ff6a8a', '#16305a'],
  mp3: ['#ffb08a', '#ff5a3a', '#ff2a2a88', 'radial-gradient(120% 140% at 50% 0%, #4a1010 0%, #2a0808 55%, #160404 100%)', '#ffe08a', '#401414'],
  dsp: ['#b8ff8a', '#5aff3a', '#2aff2a88', 'radial-gradient(120% 140% at 50% 0%, #10401a 0%, #082a10 55%, #041608 100%)', '#ff5a5a', '#143a18'] };

export class Stereo {
  constructor(parent, audio, radio, saved = {}, onChange = () => {}, onTrunk = () => {}) {
    this.a = audio; this.r = radio; this.onChange = onChange; this.onTrunk = onTrunk; this.unit = PARTS.cd2000;
    this.power = { closed: 200, open: 200, hasTrunk: false }; this.trunkOpen = false;
    this.st = { ...STEREO_DEFAULTS, ...saved, mute: false, src: 'FM' };
    this.mp3 = new CustomRadio(audio); // (the custom radio: your songs)
    this.onSrc = null; // main: open the custom radio window
    this.msg = null; this.msgT = 0; this.scroll = 0; this.scrollT = 0; this.clipT = 0; this.peak = 0;
    const el = this.el = document.createElement('div'); el.className = 'stereo';
    el.innerHTML = `
      <div class="face">
        <div class="screw s1"></div><div class="screw s2"></div><div class="screw s3"></div><div class="screw s4"></div>
        <div class="knob-zone">
          <canvas class="ring" width="120" height="120"></canvas>
          <div class="knob" title="Volume: grab and turn it (clockwise = louder), or scroll"><i></i></div>
          <span class="lbl">VOLUME</span>
        </div>
        <div class="mid">
          <div class="brand"><b>WOOFER KING</b><span>CD-2000</span><strong class="pmpo">5000W&nbsp;PMPO</strong><em>MEGA&nbsp;BASS</em><i class="slot"></i></div>
          <div class="lcd">
            <canvas class="spec" width="66" height="30"></canvas>
            <div class="lcd-main">
              <div class="row1"><span class="src">FM1</span><span class="text"></span></div>
              <div class="row2"><span class="vol">VOL 18</span><span class="eq">POP</span><span class="loud">LOUD</span><span class="trk">TRUNK</span><span class="clk">21:47</span><span class="clip">CLIP</span></div>
            </div>
          </div>
          <div class="presets">${[1, 2, 3, 4, 5, 6].map((p) => `<button data-p="${p}">${p}</button>`).join('')}</div>
        </div>
        <div class="keys">
          <button data-a="prev" title="Previous preset / song">|◀◀</button><button data-a="next" title="Next preset / song">▶▶|</button><button data-a="eject" title="Stop (silence) · your list stays">⏏</button>
          <button data-a="src" title="Custom radio: your own MP3s, in order">SRC</button><button data-a="eq" title="EQ preset">EQ</button><button data-a="loud" title="Loudness">LOUD</button>
          <button data-a="trunk" class="wide" title="Open / close the trunk (parked) · T">TRUNK</button>
        </div>
      </div>`;
    parent.appendChild(el);
    // your songs: a hidden file picker (the custom radio's "Add songs"), or drop files anywhere on the game (they join the list)
    const pick = this.picker = document.createElement('input'); pick.type = 'file'; pick.accept = 'audio/*,.mp3,.m4a,.ogg,.wav,.flac'; pick.multiple = true; pick.hidden = true;
    pick.addEventListener('change', () => this.addFiles([...pick.files], this.pickPlays)); el.appendChild(pick);
    const isAudio = (f) => f && (f.type.startsWith('audio') || /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac)$/i.test(f.name));
    addEventListener('dragover', (e) => { if (el.offsetParent || document.querySelector('.radioscreen')) e.preventDefault(); });
    addEventListener('drop', (e) => {
      if (!el.offsetParent && !document.querySelector('.radioscreen')) return; e.preventDefault();
      const fs = [...e.dataTransfer.files].filter(isAudio); if (fs.length) this.addFiles(fs, !document.querySelector('.radioscreen')); else this.show('NOT AN AUDIO FILE');
    });
    const q = (s) => el.querySelector(s);
    this.ui = { ring: q('.ring').getContext('2d'), knob: q('.knob'), spec: q('.spec').getContext('2d'), src: q('.src'), text: q('.text'), vol: q('.vol'),
      eq: q('.eq'), loud: q('.loud'), trk: q('.trk'), clk: q('.clk'), clip: q('.clip'), presets: [...el.querySelectorAll('[data-p]')],
      brand: q('.brand b'), model: q('.brand span'), pmpo: q('.pmpo'), badge: q('.brand em'), trunkBtn: q('[data-a="trunk"]') };

    // buttons never take keyboard focus (so Space stays the handbrake)
    el.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; this.tick();
      if (b.dataset.p) return this.preset(+b.dataset.p);
      const eqs = this.unit.eqs;
      ({ prev: () => this.step(-1), next: () => this.step(1), eject: () => this.eject(), src: () => this.source(),
        eq: () => this.setEq(eqs[(eqs.indexOf(this.st.eq) + 1) % eqs.length]), loud: () => this.set({ loud: !this.st.loud }, this.st.loud ? 'LOUD OFF' : 'LOUD ON'),
        trunk: () => this.onTrunk() })[b.dataset.a]?.();
    });
    // the knob: grab it (or its LED ring) and turn it like a real one, clockwise = louder; or scroll anywhere on the unit.
    // Relative: wherever you grab it, the volume follows how far you twist (270° covers the whole range), one detent click per step.
    const zone = q('.knob-zone'); let drag = null;
    const angle = (e) => { const r = this.ui.knob.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      return { a: (Math.atan2(dx, -dy) * 180) / Math.PI, d: Math.hypot(dx, dy), r: r.width / 2 }; };
    zone.addEventListener('pointerdown', (e) => { e.preventDefault(); drag = { a: angle(e).a, acc: 0 }; zone.setPointerCapture(e.pointerId); zone.classList.add('turning'); });
    zone.addEventListener('pointermove', (e) => {
      if (!drag) return; const p = angle(e);
      if (p.d < p.r * 0.3) { drag.a = p.a; return; } // too close to the middle to tell which way it's turning
      drag.acc += ((p.a - drag.a + 540) % 360) - 180; drag.a = p.a;
      const step = 270 / this.unit.maxVol;
      while (Math.abs(drag.acc) >= step) {
        const d = Math.sign(drag.acc), was = this.st.vol; drag.acc -= d * step; this.volume(was + d);
        if (this.st.vol === was) { drag.acc = 0; break; } // at the end stop: turning further does nothing (and turning back reacts at once)
        this.a.beep(2400, 0.01, 0.018);
      }
    });
    const release = () => { drag = null; zone.classList.remove('turning'); };
    zone.addEventListener('pointerup', release); zone.addEventListener('pointercancel', release);
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.volume(this.st.vol + (e.deltaY < 0 ? 1 : -1)); }, { passive: false });
    this.apply();
  }
  tick() { this.a.beep(1500, 0.025, 0.03); }
  show(text, secs = 1.4) { this.msg = text; this.msgT = secs; }
  set(patch, msg) { Object.assign(this.st, patch); this.apply(); if (msg) this.show(msg); this.onChange(this.save()); }
  save() { const { vol, eq, loud, preset } = this.st; return { vol, eq, loud, preset }; }
  apply() { this.a.setStereo({ vol: this.st.vol, cleanVol: this.unit.cleanVol, eq: this.st.eq, loud: this.st.loud, mute: this.st.mute, trunk: this.trunkOpen }); }
  // swap the faceplate (after buying a head unit)
  setUnit(id) {
    const u = this.unit = PARTS[id] || PARTS.cd2000;
    if (!u.eqs.includes(this.st.eq)) this.st.eq = u.eqs.includes('MEGA BASS') ? 'MEGA BASS' : u.eqs[0];
    this.st.vol = Math.min(this.st.vol, u.maxVol);
    const [fg, glow, glow2, bg, hot, off] = LCD[u.face], s = this.el.style;
    s.setProperty('--lcd-fg', fg); s.setProperty('--lcd-glow', glow); s.setProperty('--lcd-glow2', glow2); s.setProperty('--lcd-bg', bg); this.lcdHot = hot; this.lcdOff = off; this.lcdFg = fg;
    this.el.dataset.face = u.face;
    this.ui.brand.textContent = u.face === 'dsp' ? 'SONIDO PIRATA' : 'WOOFER KING'; this.ui.model.textContent = u.short;
    this.ui.pmpo.textContent = u.pmpo; this.ui.badge.textContent = u.badge;
    this.apply();
  }
  setPower(pw) { this.power = pw; this.ui.trunkBtn.classList.toggle('none', !pw.hasTrunk); }
  setTrunk(open) { this.trunkOpen = open; this.apply(); }
  volume(v) { v = Math.max(0, Math.min(this.unit.maxVol, v)); if (v === this.st.vol && !this.st.mute) return; this.set({ vol: v, mute: false }, v >= this.unit.maxVol ? 'VOLUME MAX' : `VOLUME ${v}`); }
  setEq(name) { this.set({ eq: name }, `EQ ${name}`); }
  preset(p) {
    if (this.st.src !== 'FM') { this.mp3.stop(); this.st.src = 'FM'; this.mp3.onChange(); }
    const s = this.r.tune(p); this.set({ preset: p }, `P${p} ${PRESET_FREQS[p - 1]} ${s.static ? 'NO SIGNAL' : s.short}`);
  }
  // ⏮ ⏭: the next preset, or the next song on the custom radio
  step(d) {
    if (this.st.src === 'MP3') { this.mp3.skip(d); this.scroll = 0; return; }
    if (this.st.src !== 'FM') return this.preset(this.st.preset);
    this.preset(((this.st.preset - 1 + d + 6) % 6) + 1);
  }
  // SRC: the custom radio's window (main opens it)
  source() { if (this.onSrc) return this.onSrc(); if (this.mp3.ready) this.toMp3(); else this.pick(true); }
  // ⏏: stop. Silence (no source) until a preset (radio) or the custom radio; your songs stay on the list
  eject() {
    if (this.st.src === 'NONE') return this.show('NO SOURCE');
    this.mp3.stop(); this.st.src = 'NONE'; this.r.setStatic(false); this.r.idx = 2; // idx 2 = radio off
    this.show('STOP', 1.2); this.mp3.onChange();
  }
  pick(play = false) { this.pickPlays = play; this.picker.value = ''; this.picker.click(); }
  // the custom radio: song i (or the current one)
  toMp3(i) {
    if (!this.mp3.ready) return this.show('NO SONGS YET');
    this.st.src = 'MP3'; this.r.setStatic(false); this.r.idx = 2; this.mp3.play(i); this.scroll = 0; // idx 2 = radio off
  }
  // add songs to the custom radio; play: start the first new one
  async addFiles(files, play) {
    if (!files.length) return 0;
    if (!this.a.ctx) this.a.init();
    this.show(files.length > 1 ? `READING ${files.length} SONGS` : 'READING ' + files[0].name.toUpperCase(), 60);
    const before = this.mp3.tracks.length, n = await this.mp3.add(files);
    if (!n) { this.show("CAN'T PLAY THAT FILE", 2.5); return 0; }
    this.show(n > 1 ? `${n} SONGS ADDED` : 'SONG ADDED', 1.6);
    if (play || this.st.src !== 'MP3') this.toMp3(before);
    return n;
  }
  // tempo for the dancers
  get bpm() { return this.st.src === 'MP3' ? this.mp3.bpm : this.r.station.bpm; }
  // where the beats land: { t0: audio time of a bar start (a beat, for your own song), spb: seconds per beat }, or null when there's nothing to dance to
  beatClock() {
    if (this.rating().kind !== 'music') return null;
    if (this.st.src === 'MP3') { const m = this.mp3; if (!m.playing) return null; return { t0: m.startedAt + (m.beat0 || 0), spb: 60 / m.bpm, src: 'mp3:' + m.track.id }; } // (a new song = a new src: a show running on it stops)
    const st = this.r.station; if (st.off || st.static || !st.bpm) return null;
    const s16 = 60 / st.bpm / 4; return { t0: this.r.next - (this.r.step % 16) * s16, spb: s16 * 4, src: st.name };
  }
  // a new game: the stereo comes back to its defaults (your songs stay on the list)
  reset() { this.mp3.stop(); Object.assign(this.st, STEREO_DEFAULTS, { mute: false, src: 'FM' }); this.setUnit(this.unit.id); this.preset(this.st.preset); }
  // How loud the system is: watts for players (what crowds compare against), dB as the internal math.
  // Only the knob and the trunk count: knob all the way = everything the build has (EQ and LOUD just change how it sounds).
  rating() {
    const st = this.st, u = this.unit;
    if (st.mute || st.vol <= 0 || (st.src === 'MP3' ? !this.mp3.playing : st.src !== 'FM')) return { db: 0, watts: 0, kind: st.mute ? 'mute' : 'silent' };
    const rel = 20 * Math.log10(Math.min(st.vol, u.cleanVol) / u.cleanVol) + (Math.max(0, st.vol - u.cleanVol) / (u.maxVol - u.cleanVol) - 1) * 4.5;
    const watts = (this.trunkOpen ? this.power.open : this.power.closed) * 10 ** (rel / 10);
    return { db: 120 + 10 * Math.log10(watts / 200), watts, kind: st.src === 'FM' && this.r.station.static ? 'static' : 'music' };
  }
  // what you could do from here (for the hints on the crowd tags): now, now with the trunk open, knob maxed, knob maxed + trunk open
  reach() {
    const r = this.rating(), pw = this.power, open = pw.hasTrunk && !this.trunkOpen ? pw.open / pw.closed : 1, knob = this.trunkOpen ? pw.open : pw.closed;
    return { kind: this.st.src === 'NONE' ? 'none' : r.kind, now: r.watts, nowOpen: r.watts * open, knob, all: pw.hasTrunk ? pw.open : pw.closed, volMax: this.st.vol >= this.unit.maxVol, canOpen: open > 1 };
  }
  // keyboard Q/E still work: keep the LCD in sync
  external(d) { this.step(d); }

  update(dt, clock) {
    const u = this.ui, st = this.st, station = this.r.station, unit = this.unit;
    // top row: a temporary message, or the scrolling station + track
    let text;
    if (this.msgT > 0) { this.msgT -= dt; text = this.msg.padEnd(WIDTH).slice(0, WIDTH); }
    else {
      const full = st.src === 'NONE' ? 'NO SOURCE' : st.src === 'MP3' ? (this.mp3.playing ? `${this.mp3.cur + 1}/${this.mp3.tracks.length}  ${this.mp3.name}  *  ${Math.round(this.mp3.bpm)} BPM  *  ` : 'LOADING…') : station.static ? `${PRESET_FREQS[st.preset - 1]} MHz  ~ NO SIGNAL ~` : `${station.name}  *  ${this.r.track}  *  `;
      if (full.length <= WIDTH) text = full.padEnd(WIDTH);
      else { this.scrollT += dt; if (this.scrollT > 0.16) { this.scrollT = 0; this.scroll = (this.scroll + 1) % full.length; } text = (full + full).slice(this.scroll, this.scroll + WIDTH); }
    }
    u.text.textContent = text.toUpperCase();
    u.src.textContent = st.src === 'NONE' ? '---' : st.src === 'MP3' ? 'MP3' : 'FM' + (st.preset <= 3 ? 1 : 2);
    u.vol.textContent = st.mute ? 'MUTE' : `VOL ${String(st.vol).padStart(2, '0')}`;
    u.eq.textContent = st.eq.length > 9 ? st.eq.slice(0, 7) + '.' : st.eq; u.loud.classList.toggle('on', st.loud); u.trk.classList.toggle('on', this.trunkOpen); u.clk.textContent = clock;
    u.presets.forEach((b) => b.classList.toggle('on', st.src === 'FM' && +b.dataset.p === st.preset));
    u.trunkBtn.classList.toggle('on', this.trunkOpen);
    // clip light: the clipper is being hit
    const c = this.a.clipLevel(); this.clipLevelNow = c; if (c > 1) this.clipT = 0.25; this.clipT -= dt;
    u.clip.classList.toggle('on', this.clipT > 0);
    // knob + LED ring
    u.knob.style.transform = `rotate(${-135 + (st.vol / unit.maxVol) * 270}deg)`;
    const g = u.ring, N = 24; g.clearRect(0, 0, 120, 120);
    for (let i = 0; i < N; i++) {
      const a = ((-225 + (i / (N - 1)) * 270) * Math.PI) / 180, lit = !st.mute && i < Math.round((st.vol / unit.maxVol) * N);
      const zone = i / N < unit.cleanVol / unit.maxVol - 0.1 ? '#2de2e6' : i / N < unit.cleanVol / unit.maxVol ? '#ffb347' : '#ff3a5a';
      g.fillStyle = lit ? zone : '#1c2232'; g.shadowColor = zone; g.shadowBlur = lit ? 6 : 0;
      g.beginPath(); g.arc(60 + Math.cos(a) * 52, 60 + Math.sin(a) * 52, 3.4, 0, 7); g.fill();
    }
    // spectrum analyzer
    const s = u.spec, bars = this.a.spectrum(11); s.clearRect(0, 0, 66, 30);
    bars.forEach((v, i) => { const h = Math.round(v * 7); for (let k = 0; k < 7; k++) { s.fillStyle = k < h ? (k > 5 ? this.lcdHot || '#ff6a8a' : this.lcdFg || '#9ff0ff') : this.lcdOff || '#16305a'; s.fillRect(1 + i * 6, 26 - k * 4, 5, 3); } });
  }
}
