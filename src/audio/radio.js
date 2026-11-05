/* radio.js — the synth radio (your own songs: audio/player.js). Everything plays into the car stereo input.
   Two stations: a cumbia-ish groove and a synthwave cruise. Q / E switch stations. */
const N = (semi) => 55 * Math.pow(2, semi / 12); // semitones above A1

export const STATIONS = [
  { name: 'FM Bolinha 97.3', short: 'BOLINHA', freq: '97.3', bpm: 98, style: 'cumbia', prog: [[0, 3, 7], [-2, 2, 5], [-4, 0, 3], [-5, -1, 2]],   // Am G F E
    tracks: ['Cumbia del Subwoofer', 'La Bolinha Baila', 'Tu Gol Me Vuelve Loca', 'Bajo y Fernet', 'Rambla Tropical'] },
  { name: 'Neón 88.8', short: 'NEON', freq: '88.8', bpm: 94, style: 'wave', prog: [[-4, 0, 3], [-8, -4, -1], [-1, 3, 6], [-6, -2, 1]],         // Fm Db Ab Eb (ish)
    tracks: ['Night Drive 88', 'Pink Underglow', 'Sunset on the Rambla', 'Mirador Dreams', 'Chrome Hearts'] },
  { name: 'Radio off', off: true },
];
// presets 1–6 on the head unit: two real stations, the rest is static
export const PRESETS = [0, 1, 'static', 'static', 'static', 'static'];
export const PRESET_FREQS = ['97.3', '88.8', '101.5', '104.1', '92.7', '106.9'];

export class Radio {
  constructor(audio) { this.a = audio; this.idx = 0; this.step = 0; this.next = 0; this.timer = null; this.static = false; this.preset = 1; this.songT = 0; }
  get station() { return this.static ? { name: 'NO SIGNAL', short: '- - -', static: true, off: true } : STATIONS[this.idx]; }
  get track() { const st = this.station; return st.tracks ? st.tracks[Math.floor(this.songT / 75) % st.tracks.length] : ''; }
  // tune a preset (1..6): a station index or static
  tune(p) {
    this.preset = p; const v = PRESETS[p - 1];
    if (v === 'static') this.setStatic(true); else { this.setStatic(false); this.idx = v; this.step = 0; this.songT = Math.random() * 300; }
    return this.station;
  }
  setStatic(on) {
    this.static = on; const ctx = this.a.ctx; if (!ctx) return;
    if (!this.hiss) {
      this.hiss = this.a.noise(true); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 0.4;
      this.hissG = ctx.createGain(); this.hissG.gain.value = 0; this.hiss.connect(bp); bp.connect(this.hissG); this.hissG.connect(this.a.stereo.input); this.hiss.start();
    }
    this.hissG.gain.setTargetAtTime(on ? 0.12 : 0, ctx.currentTime, 0.05);
  }
  start() {
    const ctx = this.a.ctx; if (!ctx || this.timer) return;
    this.out = ctx.createGain(); this.out.gain.value = 0.55; this.out.connect(this.a.stereo.input);
    this.delay = ctx.createDelay(1); this.delay.delayTime.value = 0.32; const fb = ctx.createGain(); fb.gain.value = 0.32;
    this.delay.connect(fb); fb.connect(this.delay); this.delay.connect(this.out);
    this.next = ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.tick(), 25);
  }
  change(d) { const p = ((this.preset - 1 + d + 6) % 6) + 1; return this.tune(p).name; }
  tick() {
    const ctx = this.a.ctx, st = this.station; this.songT += 0.025;
    if (st.off) { this.next = ctx.currentTime + 0.05; return; }
    const sixteenth = 60 / st.bpm / 4;
    while (this.next < ctx.currentTime + 0.12) { this.play(st, this.step, this.next, sixteenth); this.next += sixteenth; this.step++; }
  }
  env(t, peak, dur, attack = 0.005) {
    const g = this.a.ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); return g;
  }
  osc(type, f, t, dur, peak, dest, filt) {
    const ctx = this.a.ctx, o = ctx.createOscillator(), g = this.env(t, peak, dur);
    o.type = type; o.frequency.value = f; let n = o;
    if (filt) { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = filt; o.connect(lp); n = lp; }
    n.connect(g); g.connect(dest || this.out); o.start(t); o.stop(t + dur + 0.05);
  }
  kick(t, big = 1) {
    const ctx = this.a.ctx, o = ctx.createOscillator(), g = this.env(t, 0.95 * big, 0.38, 0.002);
    o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.13);
    o.connect(g); g.connect(this.out); o.start(t); o.stop(t + 0.42);
  }
  noiseHit(t, freq, type, dur, peak, dest) {
    const ctx = this.a.ctx, n = this.a.noise(false), f = ctx.createBiquadFilter(), g = this.env(t, peak, dur, 0.002);
    f.type = type; f.frequency.value = freq; n.connect(f); f.connect(g); g.connect(dest || this.out); n.start(t); n.stop(t + dur + 0.02);
  }
  play(st, step, t, s16) {
    const bar = Math.floor(step / 16) % 4, i = step % 16, chord = st.prog[bar], root = chord[0];
    if (st.style === 'cumbia') {
      if (i === 0 || i === 8) this.kick(t);
      if (i === 4 || i === 12) { this.noiseHit(t, 1800, 'highpass', 0.12, 0.35); this.osc('triangle', 190, t, 0.06, 0.2); }
      if (i % 4 === 0) this.noiseHit(t, 4200, 'bandpass', 0.09, 0.12); // güiro
      if (i % 4 === 2 || i % 4 === 3) this.noiseHit(t, 5200, 'bandpass', 0.035, 0.08);
      const bassPat = { 0: 0, 3: 0, 6: 7, 8: 0, 11: 0, 14: 7 };
      if (i in bassPat) this.osc('sawtooth', N(12 + root + bassPat[i]), t, s16 * 2.2, 0.32, null, 380);
      if (i % 4 === 2) for (const n of chord) this.osc('square', N(36 + n), t, s16 * 0.9, 0.035, null, 2200);
      if (bar % 2 === 1 && (i === 0 || i === 6 || i === 10)) this.osc('square', N(48 + chord[(i / 2) % 3 | 0]), t, s16 * 2.5, 0.03, this.delay, 3000);
    } else {
      if (i % 4 === 0) this.kick(t, 1.05);
      if (i === 4 || i === 12) { this.noiseHit(t, 1500, 'highpass', 0.25, 0.3); this.noiseHit(t, 1500, 'highpass', 0.25, 0.12, this.delay); }
      if (i % 4 === 2) this.noiseHit(t, 8000, 'highpass', 0.05, 0.1);
      if (i % 2 === 0) this.osc('sawtooth', N(12 + root + (i % 4 === 2 ? 12 : 0)), t, s16 * 1.8, 0.28, null, 520);
      if (i === 0) for (const n of chord) { this.osc('sawtooth', N(36 + n) * 1.004, t, s16 * 15, 0.03, null, 1400); this.osc('sawtooth', N(36 + n) * 0.996, t, s16 * 15, 0.03, null, 1400); }
      this.osc('square', N(48 + chord[i % 3] + (i % 6 >= 3 ? 12 : 0)), t, s16 * 0.8, 0.022, this.delay, 2600);
    }
  }
}
