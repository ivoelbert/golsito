/* audio.js — Web Audio graph.
   music ──► [CAR STEREO: input → EQ (bass / mid / treble) → boom (subs) → honk (roof horns) → VOLUME (pre-gain + drive) → clipper → makeup → mute] ──► analyser ──► master ──► safety limiter ──► speakers
                                                                            └► rattle: the bass, squared off and band-passed = door panels buzzing ─┘
   engine (engine.js) / skid / crash / horn ──► sfx ──► master
   The head unit has a clean limit: turn it past that and the clipper squares the waveform off (CLIP light).
   That's the thing the game will let you upgrade (and abuse). The final limiter protects real ears. */
function clipCurve(k) { // soft clip: linear-ish below ~0.5, flattens hard near 1
  const n = 2048, c = new Float32Array(n), t = Math.tanh(k);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 4 - 2; c[i] = Math.tanh(k * x) / t; }
  return c;
}
import { makeEngine } from './engine.js';

export const EQ_PRESETS = {
  FLAT: { bass: 0, mid: 0, treble: 0 },
  POP: { bass: 3, mid: 1, treble: 3 },
  ROCK: { bass: 5, mid: -2, treble: 4 },
  'MEGA BASS': { bass: 13, mid: -3, treble: 1 },
  BAILANTA: { bass: 11, mid: 5, treble: 6 },
  'DESTRUCCIÓN': { bass: 16, mid: 7, treble: 9 },
};

export class AudioSys {
  constructor() { this.ctx = null; this.volume = 0.7; this.levelSmoothed = 0; }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const ctx = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = ctx.createGain(); this.master.gain.value = this.volume;
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -2; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.15;
    this.master.connect(lim); lim.connect(ctx.destination);

    // the car stereo
    const s = this.stereo = {
      input: ctx.createGain(), bass: ctx.createBiquadFilter(), mid: ctx.createBiquadFilter(), treble: ctx.createBiquadFilter(),
      pre: ctx.createGain(), clip: ctx.createWaveShaper(), makeup: ctx.createGain(), mute: ctx.createGain(), output: ctx.createGain(),
      boom: ctx.createBiquadFilter(), honk: ctx.createBiquadFilter(),
      rLow: ctx.createBiquadFilter(), rDrive: ctx.createGain(), rShape: ctx.createWaveShaper(), rBand: ctx.createBiquadFilter(), rHigh: ctx.createBiquadFilter(), rOut: ctx.createGain(),
    };
    s.boom.type = 'peaking'; s.boom.frequency.value = 42; s.boom.Q.value = 1.2; s.boom.gain.value = 0;
    s.honk.type = 'peaking'; s.honk.frequency.value = 1100; s.honk.Q.value = 1.4; s.honk.gain.value = 0;
    s.rLow.type = 'lowpass'; s.rLow.frequency.value = 150; s.rDrive.gain.value = 6; s.rShape.curve = clipCurve(3);
    s.rBand.type = 'bandpass'; s.rBand.frequency.value = 2400; s.rBand.Q.value = 2; s.rHigh.type = 'highpass'; s.rHigh.frequency.value = 900; s.rOut.gain.value = 0;
    s.bass.type = 'lowshelf'; s.bass.frequency.value = 85; s.mid.type = 'peaking'; s.mid.frequency.value = 1000; s.mid.Q.value = 0.8;
    s.treble.type = 'highshelf'; s.treble.frequency.value = 5500; s.clip.curve = clipCurve(1.6); s.clip.oversample = '4x';
    s.makeup.gain.value = 1.6; s.output.gain.value = 1;
    this.preTap = ctx.createAnalyser(); this.preTap.fftSize = 512; this.preBuf = new Float32Array(512);
    this.analyser = ctx.createAnalyser(); this.analyser.fftSize = 1024; this.buf = new Float32Array(1024); this.freq = new Uint8Array(this.analyser.frequencyBinCount);
    s.input.connect(s.bass); s.bass.connect(s.mid); s.mid.connect(s.treble); s.treble.connect(s.boom); s.boom.connect(s.honk); s.honk.connect(s.pre);
    s.pre.connect(s.rLow); s.rLow.connect(s.rDrive); s.rDrive.connect(s.rShape); s.rShape.connect(s.rBand); s.rBand.connect(s.rHigh); s.rHigh.connect(s.rOut); s.rOut.connect(s.mute);
    s.pre.connect(s.clip); s.pre.connect(this.preTap); s.clip.connect(s.makeup); s.makeup.connect(s.mute); s.mute.connect(s.output);
    s.output.connect(this.analyser); this.analyser.connect(this.master);
    this.applyStereo();

    this.sfx = ctx.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(this.master);
    this.voices = ctx.createGain(); this.voices.gain.value = 0.9; this.voices.connect(this.master);
    const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = nb;

    // engine: a procedural four-cylinder (engine.js)
    this.eng = makeEngine(ctx, nb, this.sfx);

    // tire squeal: two narrow bands of noise (a pitched screech, not a hiss) with a slow wobble
    this.skidG = ctx.createGain(); this.skidG.gain.value = 0;
    const sk = this.noise(true), b1 = ctx.createBiquadFilter(), b2 = ctx.createBiquadFilter(), wob = ctx.createOscillator(), wobD = ctx.createGain();
    b1.type = b2.type = 'bandpass'; b1.frequency.value = 980; b1.Q.value = 9; b2.frequency.value = 1960; b2.Q.value = 7; wob.frequency.value = 6.5; wobD.gain.value = 60;
    sk.connect(b1); sk.connect(b2); b1.connect(this.skidG); b2.connect(this.skidG); wob.connect(wobD); wobD.connect(b1.frequency); this.skidG.connect(this.sfx); sk.start(); wob.start();
  }
  noise(loop) { const n = this.ctx.createBufferSource(); n.buffer = this.noiseBuf; n.loop = loop; return n; }
  setVolume(v) { this.volume = v; if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }
  /* ---------- head unit controls ---------- */
  // state: { vol 0..maxVol, cleanVol, eq name, loud bool, mute bool, trunk bool (open) }
  setStereo(patch) { this.st = { ...(this.st || { vol: 18, cleanVol: 30, eq: 'POP', loud: false, mute: false, trunk: false }), ...patch }; this.applyStereo(); return this.st; }
  applyStereo() {
    if (!this.ctx) return; const s = this.stereo, st = this.st || this.setStereo({}), t = this.ctx.currentTime, clean = st.cleanVol || 30, G = this.grime || { drive: 0, tier: 0 };
    const eq = EQ_PRESETS[st.eq] || EQ_PRESETS.FLAT, loud = st.loud ? Math.max(0, 1 - st.vol / clean) : 0;
    s.bass.gain.setTargetAtTime(eq.bass + loud * 7, t, 0.03); s.mid.gain.setTargetAtTime(eq.mid, t, 0.03); s.treble.gain.setTargetAtTime(eq.treble + loud * 4, t, 0.03);
    // the knob: unity gain into the clipper at the unit's clean limit, then "too much". Bigger systems drive it harder; an open trunk, harder still.
    const db = st.vol <= 0 ? -120 : -24 + (st.vol / clean) * 24 + G.drive + (st.trunk ? 3 : 0);
    s.pre.gain.setTargetAtTime(Math.pow(10, db / 20), t, 0.04);
    s.makeup.gain.setTargetAtTime(1.6 * Math.pow(10, (-G.tier * 1.5) / 20), t, 0.05);
    s.mute.gain.setTargetAtTime(st.mute ? 0 : 1, t, 0.02);
  }
  // what the gear does to the sound (see parts.js grime()): harder clipping, panel rattle, sub boom, horn honk, generator hum
  setGrime(g) {
    this.grime = g; if (!this.ctx) return; const s = this.stereo, t = this.ctx.currentTime;
    if (this.clipK !== g.clipK) { this.clipK = g.clipK; s.clip.curve = clipCurve(g.clipK); }
    s.rOut.gain.setTargetAtTime(g.rattle * 0.11, t, 0.1);
    s.boom.gain.setTargetAtTime(g.boom * 12, t, 0.1);
    s.honk.gain.setTargetAtTime(g.honk * 9, t, 0.1);
    this.hum(g.hum > 0); this.eng.setPipe(g.pipe > 0);
    this.applyStereo();
  }
  // the generator riding shotgun: a diesel chug under everything
  hum(on) {
    const ctx = this.ctx; if (!ctx || !!this.humNodes === on) return;
    if (on) {
      const o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain(), n = this.noise(true), ng = ctx.createGain();
      o.type = 'square'; o.frequency.value = 46; lp.type = 'lowpass'; lp.frequency.value = 260; g.gain.value = 0.035; lfo.frequency.value = 8.5; depth.gain.value = 0.03; ng.gain.value = 0.25;
      o.connect(lp); n.connect(ng); ng.connect(lp); lp.connect(g); lfo.connect(depth); depth.connect(g.gain); g.connect(this.sfx); o.start(); lfo.start(); n.start();
      this.humNodes = [o, lfo, n, g];
    } else { const [o, lfo, n, g] = this.humNodes; g.gain.setTargetAtTime(0, ctx.currentTime, 0.1); [o, lfo, n].forEach((x) => x.stop(ctx.currentTime + 0.4)); this.humNodes = null; }
  }
  // the hatch: a creaky lift, or a slam
  trunk(open) {
    if (!this.ctx) return; const ctx = this.ctx, t = ctx.currentTime;
    if (open) {
      const o = ctx.createOscillator(), g = ctx.createGain(), bp = ctx.createBiquadFilter(); o.type = 'sawtooth'; bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 6;
      o.frequency.setValueAtTime(140, t); o.frequency.linearRampToValueAtTime(220, t + 0.45); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.08, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      o.connect(bp); bp.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + 0.55);
      setTimeout(() => this.crash(3), 480);
    } else this.crash(6);
  }
  // how hard the clipper is being hit (1 = at the edge)
  clipLevel() {
    if (!this.ctx) return 0; this.preTap.getFloatTimeDomainData(this.preBuf);
    let p = 0; for (let i = 0; i < this.preBuf.length; i++) p = Math.max(p, Math.abs(this.preBuf[i]));
    return this.st && this.st.mute ? 0 : p / 0.62;
  }
  // spectrum for the LCD (n bars, 0..1) and bass energy for the car
  spectrum(n) {
    if (!this.ctx) return new Array(n).fill(0); this.analyser.getByteFrequencyData(this.freq);
    const out = [], N = this.freq.length;
    for (let b = 0; b < n; b++) { const i0 = Math.floor(Math.pow(N, b / n)), i1 = Math.max(i0 + 1, Math.floor(Math.pow(N, (b + 1) / n))); let m = 0; for (let i = i0; i < i1 && i < N; i++) m = Math.max(m, this.freq[i]); out.push(m / 255); }
    return out;
  }
  bass() { if (!this.ctx) return 0; this.analyser.getByteFrequencyData(this.freq); let s = 0; for (let i = 1; i < 6; i++) s += this.freq[i]; return s / (5 * 255); }
  engine(rpm, throttle, on = true, gear = 1, rev) { if (this.ctx) this.eng.update(rpm, throttle, on, gear, rev); }
  bang(k) { if (this.ctx) this.eng.bang(k); } // a corte: the exhaust bangs (k 0..1)
  // arc 2's hydraulics: a pump motor whining up, a valve dumping, the frame bottoming out, a hop landing
  hydro(kind, k = 1) {
    if (!this.ctx) return; const ctx = this.ctx, t = ctx.currentTime;
    const osc = (type, f0, f1, dur, peak, lp) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter(); o.type = type; f.type = 'lowpass'; f.frequency.value = lp;
      o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.8);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(f); f.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + dur + 0.05);
    };
    const hiss = (freq, dur, peak, type = 'bandpass') => {
      const n = this.noise(false), f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = type; f.frequency.value = freq; f.Q.value = 0.8;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      n.connect(f); f.connect(g); g.connect(this.sfx); n.start(t, Math.random()); n.stop(t + dur + 0.02);
    };
    if (kind === 'pump') { osc('sawtooth', 70, 210 + 60 * k, 0.2, 0.09 * k + 0.03, 1100); hiss(3200, 0.05, 0.05); }
    else if (kind === 'hop') { osc('sawtooth', 60, 300, 0.26, 0.16 * Math.min(1.5, k), 1400); hiss(1800, 0.3, 0.12, 'highpass'); }
    else if (kind === 'dump') hiss(2600, 0.28, 0.07, 'highpass');
    else if (kind === 'clunk') { this.crash(1.5 + 3 * k); }
    else if (kind === 'land') { this.crash(4 + 8 * k); }
  }
  skid(amount) { if (this.ctx) this.skidG.gain.setTargetAtTime(Math.min(0.3, Math.max(0, amount - 3) * 0.04), this.ctx.currentTime, 0.05); }
  crash(power) {
    if (!this.ctx) return; const ctx = this.ctx, t = ctx.currentTime, p = Math.min(1, power / 14);
    const n = this.noise(false), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    lp.type = 'lowpass'; lp.frequency.value = 900 + p * 2500; g.gain.setValueAtTime(0.5 * p + 0.1, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    n.connect(lp); lp.connect(g); g.connect(this.sfx); n.start(t); n.stop(t + 0.5);
    const o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(35, t + 0.25);
    og.gain.setValueAtTime(0.6 * p, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.3); o.connect(og); og.connect(this.sfx); o.start(t); o.stop(t + 0.32);
  }
  horn(on) {
    if (!this.ctx) return; const ctx = this.ctx, t = ctx.currentTime;
    if (on && !this.hornNodes) {
      const g = ctx.createGain(), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 600; bp.Q.value = 0.7;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.18, t + 0.02);
      const os = [349, 440].map((f) => { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f; o.connect(bp); o.start(); return o; });
      bp.connect(g); g.connect(this.sfx); this.hornNodes = { g, os };
    } else if (!on && this.hornNodes) {
      const { g, os } = this.hornNodes; g.gain.setTargetAtTime(0, t, 0.02); os.forEach((o) => o.stop(t + 0.1)); this.hornNodes = null;
    }
  }
  beep(f = 880, d = 0.06, vol = 0.12) {
    if (!this.ctx) return; const ctx = this.ctx, t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + d + 0.02);
  }
  // Gibberish voice for subtitles: one formant-filtered blip per syllable, spread over `secs`. Returns { stop() } to cut it short.
  mumble(text, secs, voice = { pitch: 180, bright: 1 }) {
    if (!this.ctx) return null; const ctx = this.ctx, t0 = ctx.currentTime + 0.03, line = ctx.createGain(); line.connect(this.voices);
    const n = Math.max(2, Math.round(text.replace(/[^\p{L}\p{N}]/gu, '').length / 2.3)), step = secs / n;
    const vowels = [[730, 1090], [270, 2290], [300, 870], [530, 1840], [570, 840], [440, 1020]];
    for (let i = 0; i < n; i++) {
      const t = t0 + i * step + (Math.random() - 0.5) * step * 0.25, d = step * (0.55 + Math.random() * 0.3);
      const o = ctx.createOscillator(), f = voice.pitch * (0.86 + Math.random() * 0.34) * (i === n - 1 ? 0.82 : 1);
      o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * (0.9 + Math.random() * 0.22), t + d);
      const [f1, f2] = vowels[(Math.random() * vowels.length) | 0], g = ctx.createGain(), mix = ctx.createGain(); mix.gain.value = 1;
      for (const [f0, q, lvl] of [[f1, 5, 1], [f2, 7, 0.6]]) { const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f0 * voice.bright; b.Q.value = q; const bg = ctx.createGain(); bg.gain.value = lvl; o.connect(b); b.connect(bg); bg.connect(mix); }
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      mix.connect(g); g.connect(line); o.start(t); o.stop(t + d + 0.03);
    }
    // duck the stereo a little so they can be heard
    const out = this.stereo.output.gain; out.setTargetAtTime(0.5, ctx.currentTime, 0.05); out.setTargetAtTime(1, ctx.currentTime + secs + 0.2, 0.25);
    return { stop: () => line.gain.setTargetAtTime(0, ctx.currentTime, 0.02) };
  }
  /* ---------- the finale ---------- */
  // the big one: a falling sub drop and a crack, then the rumble takes over
  boom() {
    if (!this.ctx) return; const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(22, t + 2.4);
    g.gain.setValueAtTime(1.1, t); g.gain.exponentialRampToValueAtTime(0.001, t + 2.8); o.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + 3);
    this.crash(14);
  }
  // the ground itself: filtered noise + a wobbling 28 Hz sub + gravel grinding. level 0..1 (0 stops it)
  quake(level) {
    const ctx = this.ctx; if (!ctx) return; const t = ctx.currentTime;
    if (!this.qk && level > 0) {
      const n = this.noise(true), lp = ctx.createBiquadFilter(), g = ctx.createGain(), sub = ctx.createOscillator(), sg = ctx.createGain(), lfo = ctx.createOscillator(), ld = ctx.createGain();
      const n2 = this.noise(true), bp = ctx.createBiquadFilter(), g2 = ctx.createGain(), out = ctx.createGain();
      lp.type = 'lowpass'; lp.frequency.value = 90; lp.Q.value = 0.9; g.gain.value = 1.4; sub.frequency.value = 28; sg.gain.value = 0.5; lfo.frequency.value = 3.3; ld.gain.value = 0.35;
      bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.8; g2.gain.value = 0.12; out.gain.value = 0;
      n.connect(lp); lp.connect(g); g.connect(out); sub.connect(sg); sg.connect(out); lfo.connect(ld); ld.connect(sg.gain); n2.connect(bp); bp.connect(g2); g2.connect(out); out.connect(this.sfx);
      [n, sub, lfo, n2].forEach((x) => x.start());
      this.qk = { out, src: [n, sub, lfo, n2] };
    }
    if (!this.qk) return;
    this.qk.out.gain.setTargetAtTime(Math.max(0, level), t, 0.3);
    if (level <= 0) { const q = this.qk; this.qk = null; q.src.forEach((x) => x.stop(t + 1.5)); }
  }
  // everything (music included) to mult × the player's volume over `secs`
  fadeTo(mult, secs) { if (this.master) this.master.gain.setTargetAtTime(this.volume * mult, this.ctx.currentTime, Math.max(0.01, secs / 3)); }
  coin() {
    if (!this.ctx) return; const ctx = this.ctx, t = ctx.currentTime;
    [988, 1319, 1976].forEach((f, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(0.09, t + i * 0.07); g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.07 + 0.12); o.connect(g); g.connect(this.sfx); o.start(t + i * 0.07); o.stop(t + i * 0.07 + 0.14); });
  }
  // A single sub-bass hit through the car stereo (used for the volume check).
  bassHit() {
    if (!this.ctx) return; const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.35);
    g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    o.connect(g); g.connect(this.stereo.input); o.start(t); o.stop(t + 1);
  }
  // Rough SPL-style reading of what comes out of the stereo.
  level() {
    if (!this.ctx) return 0;
    this.analyser.getFloatTimeDomainData(this.buf);
    let s = 0; for (let i = 0; i < this.buf.length; i++) s += this.buf[i] * this.buf[i];
    const rms = Math.sqrt(s / this.buf.length);
    this.levelSmoothed += (rms - this.levelSmoothed) * (rms > this.levelSmoothed ? 0.6 : 0.08);
    return this.levelSmoothed;
  }
}
