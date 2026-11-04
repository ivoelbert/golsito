/* audio.js — Web Audio graph.
   music ──► [CAR STEREO: input → EQ (bass / mid / treble) → VOLUME (pre-gain) → clipper → makeup → mute] ──► analyser ──► master ──► safety limiter ──► speakers
   engine / skid / crash / horn ──► sfx ──► master
   The head unit has a clean limit: turn it past that and the clipper squares the waveform off (CLIP light).
   That's the thing the game will let you upgrade (and abuse). The final limiter protects real ears. */
function clipCurve(k) { // soft clip: linear-ish below ~0.5, flattens hard near 1
  const n = 2048, c = new Float32Array(n), t = Math.tanh(k);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 4 - 2; c[i] = Math.tanh(k * x) / t; }
  return c;
}
export const EQ_PRESETS = {
  FLAT: { bass: 0, mid: 0, treble: 0 },
  POP: { bass: 3, mid: 1, treble: 3 },
  ROCK: { bass: 5, mid: -2, treble: 4 },
  'MEGA BASS': { bass: 13, mid: -3, treble: 1 },
};
// the head unit you have (upgrades will replace this)
export const HEAD_UNITS = { 'CD-2000': { name: 'Woofer King CD-2000', cleanVol: 30, maxVol: 40, baseDb: 112 } };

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
    };
    s.bass.type = 'lowshelf'; s.bass.frequency.value = 85; s.mid.type = 'peaking'; s.mid.frequency.value = 1000; s.mid.Q.value = 0.8;
    s.treble.type = 'highshelf'; s.treble.frequency.value = 5500; s.clip.curve = clipCurve(1.6); s.clip.oversample = '4x';
    s.makeup.gain.value = 1.6; s.output.gain.value = 1;
    this.preTap = ctx.createAnalyser(); this.preTap.fftSize = 512; this.preBuf = new Float32Array(512);
    this.analyser = ctx.createAnalyser(); this.analyser.fftSize = 1024; this.buf = new Float32Array(1024); this.freq = new Uint8Array(this.analyser.frequencyBinCount);
    s.input.connect(s.bass); s.bass.connect(s.mid); s.mid.connect(s.treble); s.treble.connect(s.pre);
    s.pre.connect(s.clip); s.pre.connect(this.preTap); s.clip.connect(s.makeup); s.makeup.connect(s.mute); s.mute.connect(s.output);
    s.output.connect(this.analyser); this.analyser.connect(this.master);
    this.applyStereo();

    this.sfx = ctx.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(this.master);
    this.voices = ctx.createGain(); this.voices.gain.value = 0.9; this.voices.connect(this.master);
    const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = nb;

    // engine: two detuned oscillators + sub + rumble noise through a lowpass
    const eg = this.eng = {};
    eg.out = ctx.createGain(); eg.out.gain.value = 0; eg.out.connect(this.sfx);
    eg.lp = ctx.createBiquadFilter(); eg.lp.type = 'lowpass'; eg.lp.Q.value = 2; eg.lp.connect(eg.out);
    eg.o1 = ctx.createOscillator(); eg.o1.type = 'sawtooth';
    eg.o2 = ctx.createOscillator(); eg.o2.type = 'square';
    eg.sub = ctx.createOscillator(); eg.sub.type = 'sine';
    const g1 = ctx.createGain(), g2 = ctx.createGain(), g3 = ctx.createGain(); g1.gain.value = 0.5; g2.gain.value = 0.25; g3.gain.value = 0.7;
    eg.o1.connect(g1); eg.o2.connect(g2); eg.sub.connect(g3); g1.connect(eg.lp); g2.connect(eg.lp); g3.connect(eg.lp);
    eg.noise = this.noise(true); const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 220; nf.Q.value = 0.8;
    eg.ng = ctx.createGain(); eg.ng.gain.value = 0.25; eg.noise.connect(nf); nf.connect(eg.ng); eg.ng.connect(eg.lp);
    [eg.o1, eg.o2, eg.sub, eg.noise].forEach((o) => o.start());

    // tire skid
    this.skidG = ctx.createGain(); this.skidG.gain.value = 0;
    const sk = this.noise(true), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1700; bp.Q.value = 3;
    sk.connect(bp); bp.connect(this.skidG); this.skidG.connect(this.sfx); sk.start();
  }
  noise(loop) { const n = this.ctx.createBufferSource(); n.buffer = this.noiseBuf; n.loop = loop; return n; }
  setVolume(v) { this.volume = v; if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }
  /* ---------- head unit controls ---------- */
  // state: { vol 0..40, eq name, loud bool, mute bool }
  setStereo(patch) { this.st = { ...(this.st || { vol: 18, eq: 'POP', loud: false, mute: false }), ...patch }; this.applyStereo(); return this.st; }
  applyStereo() {
    if (!this.ctx) return; const s = this.stereo, st = this.st || this.setStereo({}), t = this.ctx.currentTime, unit = HEAD_UNITS['CD-2000'];
    const eq = EQ_PRESETS[st.eq] || EQ_PRESETS.FLAT, loud = st.loud ? Math.max(0, 1 - st.vol / unit.cleanVol) : 0;
    s.bass.gain.setTargetAtTime(eq.bass + loud * 7, t, 0.03); s.mid.gain.setTargetAtTime(eq.mid, t, 0.03); s.treble.gain.setTargetAtTime(eq.treble + loud * 4, t, 0.03);
    // the knob: unity gain into the clipper at the unit's clean limit (vol 30), +8 dB of "too much" at max (vol 40)
    const db = st.vol <= 0 ? -120 : -24 + (st.vol / unit.cleanVol) * 24;
    s.pre.gain.setTargetAtTime(Math.pow(10, db / 20), t, 0.04);
    s.mute.gain.setTargetAtTime(st.mute ? 0 : 1, t, 0.02);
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
  engine(rpm, throttle, on = true) {
    if (!this.ctx) return; const t = this.ctx.currentTime, e = this.eng, f = (rpm / 60) * 2;
    e.o1.frequency.setTargetAtTime(f, t, 0.03); e.o2.frequency.setTargetAtTime(f * 1.007, t, 0.03); e.sub.frequency.setTargetAtTime(f * 0.5, t, 0.03);
    e.lp.frequency.setTargetAtTime(220 + rpm * 0.22 + throttle * 900, t, 0.05);
    e.out.gain.setTargetAtTime(on ? 0.07 + throttle * 0.08 + (rpm / 6400) * 0.05 : 0, t, 0.08);
  }
  skid(amount) { if (this.ctx) this.skidG.gain.setTargetAtTime(Math.min(0.22, Math.max(0, amount - 3) * 0.03), this.ctx.currentTime, 0.05); }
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
  // Gibberish voice for subtitles: one formant-filtered blip per syllable, spread over `secs`.
  mumble(text, secs, voice = { pitch: 180, bright: 1 }) {
    if (!this.ctx) return; const ctx = this.ctx, t0 = ctx.currentTime + 0.03;
    const n = Math.max(2, Math.round(text.replace(/[^\p{L}\p{N}]/gu, '').length / 2.3)), step = secs / n;
    const vowels = [[730, 1090], [270, 2290], [300, 870], [530, 1840], [570, 840], [440, 1020]];
    for (let i = 0; i < n; i++) {
      const t = t0 + i * step + (Math.random() - 0.5) * step * 0.25, d = step * (0.55 + Math.random() * 0.3);
      const o = ctx.createOscillator(), f = voice.pitch * (0.86 + Math.random() * 0.34) * (i === n - 1 ? 0.82 : 1);
      o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * (0.9 + Math.random() * 0.22), t + d);
      const [f1, f2] = vowels[(Math.random() * vowels.length) | 0], g = ctx.createGain(), mix = ctx.createGain(); mix.gain.value = 1;
      for (const [f0, q, lvl] of [[f1, 5, 1], [f2, 7, 0.6]]) { const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f0 * voice.bright; b.Q.value = q; const bg = ctx.createGain(); bg.gain.value = lvl; o.connect(b); b.connect(bg); bg.connect(mix); }
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      mix.connect(g); g.connect(this.voices); o.start(t); o.stop(t + d + 0.03);
    }
    // duck the stereo a little so they can be heard
    const out = this.stereo.output.gain; out.setTargetAtTime(0.5, ctx.currentTime, 0.05); out.setTargetAtTime(1, ctx.currentTime + secs + 0.2, 0.25);
  }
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
