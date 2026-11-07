/* player.js — your own song on the head unit. Pick an audio file (SRC on the stereo, or drop it on the window; ⏏ ejects it):
   it loops through the same car stereo as the radio (EQ, knob, clipping, rattle…), so it gets just as wrecked.
   On load it's measured: the level is matched to the radio's (a mastered MP3 is ~4× hotter than the synth stations),
   and the tempo is estimated so the crowds dance roughly on the beat. */
const TARGET = 0.06; // RMS of the loud parts at the stereo input (the synth radio sits around 0.05)

export class Mp3 {
  constructor(audio) { this.a = audio; this.buf = null; this.name = ''; this.bpm = 100; this.level = 1; this.node = null; this.offset = 0; this.startedAt = 0; }
  get ready() { return !!this.buf; }
  get playing() { return !!this.node; }
  async load(file) {
    const buf = await this.a.ctx.decodeAudioData(await file.arrayBuffer());
    if (!buf.duration) throw new Error('empty');
    this.stop(); this.buf = buf; this.offset = 0; this.name = file.name.replace(/\.[^.]+$/, '');
    const { level, bpm, beat0 } = analyze(buf); this.level = Math.min(2, Math.max(0.05, TARGET / Math.max(level, 1e-4))); this.bpm = bpm; this.beat0 = beat0;
  }
  // start (or resume where it left off), looping forever
  play() {
    if (!this.buf || this.node) return; const ctx = this.a.ctx, t = ctx.currentTime;
    const n = this.node = ctx.createBufferSource(), g = this.g = ctx.createGain(); n.buffer = this.buf; n.loop = true;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(this.level, t + 0.05); n.connect(g); g.connect(this.a.stereo.input);
    const at = this.offset % this.buf.duration; n.start(t, at); this.startedAt = t - at;
  }
  eject() { this.stop(); this.buf = null; this.name = ''; this.offset = 0; }
  stop() {
    if (!this.node) return; const t = this.a.ctx.currentTime, n = this.node, g = this.g;
    this.offset = (t - this.startedAt) % this.buf.duration;
    g.gain.setTargetAtTime(0, t, 0.015); n.stop(t + 0.1); n.onended = () => g.disconnect(); this.node = this.g = null;
  }
}

// level: RMS of the loud parts (70th percentile of half-second windows), so a quiet intro doesn't fool it.
// tempo: onset strength (rises in log energy, ~11 ms hops) over up to a minute from 25% in, autocorrelated over 70–180 BPM
// with a gentle preference for ~115 (so it picks 98, not 49 or 196).
export function analyze(buf) {
  const sr = buf.sampleRate, len = buf.length, ch = [];
  for (let i = 0; i < buf.numberOfChannels; i++) ch.push(buf.getChannelData(i));
  const W = Math.floor(sr / 2), rms = [];
  for (let s = 0; s + W <= len; s += W) {
    let q = 0; for (const c of ch) for (let i = s; i < s + W; i += 4) q += c[i] * c[i];
    rms.push(Math.sqrt(q / ((W / 4) * ch.length)));
  }
  rms.sort((a, b) => a - b);
  const level = rms.length ? rms[Math.floor(rms.length * 0.7)] : 0.1;

  const hop = 512, from = Math.floor(len * 0.25), to = Math.min(len, from + sr * 60), E = [];
  for (let s = from; s + hop <= to; s += hop) {
    let q = 0; for (let i = s; i < s + hop; i += 2) { const v = ch[0][i] + (ch[1] ? ch[1][i] : 0); q += v * v; }
    E.push(Math.log(1e-6 + q));
  }
  const O = E.map((e, i) => (i ? Math.max(0, e - E[i - 1]) : 0)), mean = O.reduce((a, b) => a + b, 0) / (O.length || 1);
  for (let i = 0; i < O.length; i++) O[i] -= mean;
  const fps = sr / hop, lo = Math.floor((fps * 60) / 180), hi = Math.ceil((fps * 60) / 70), ac = [];
  const acf = (l) => { if (ac[l] == null) { let a = 0; for (let i = l; i < O.length; i++) a += O[i] * O[i - l]; ac[l] = a; } return ac[l]; };
  let best = -Infinity, lag = 0;
  for (let l = lo; l <= hi; l++) {
    const w = Math.exp(-0.5 * (Math.log2((60 * fps) / l / 115) / 0.6) ** 2);
    if (acf(l) * w > best) { best = acf(l) * w; lag = l; }
  }
  if (!lag || O.length < fps * 4) return { level, bpm: 100, beat0: 0 };
  // one hop is ~2% of a beat, too coarse: refine with a comb over the next 8 beats (the error shrinks 8×)
  const at = (x) => { const i = Math.floor(x), f = x - i; return acf(i) * (1 - f) + acf(i + 1) * f; };
  let L = lag, top = -Infinity;
  for (let x = lag - 2.5; x <= lag + 2.5; x += 0.01) { let sc = 0; for (let k = 1; k <= 8 && (k * x + 1) < O.length; k++) sc += at(k * x); if (sc > top) { top = sc; L = x; } }
  // where the beats fall (arc 2's shows need the phase, not just the tempo): the offset whose beat grid collects the most onsets
  let ph = 0, phTop = -Infinity;
  for (let p = 0; p < L; p += 0.5) { let sc = 0; for (let x = p; x < O.length - 1; x += L) { const i = Math.floor(x), f = x - i; sc += O[i] * (1 - f) + O[i + 1] * f; } if (sc > phTop) { phTop = sc; ph = p; } }
  const period = (60 * 10) / Math.round((600 * fps) / L), beat0 = ((from + ph * hop) / sr) % period;
  return { level, bpm: Math.round((600 * fps) / L) / 10, beat0 };
}
