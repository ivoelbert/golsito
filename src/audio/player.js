/* player.js — the custom radio: your own songs on the head unit (SRC opens its window: ui/radio.js; or drop files on the game).
   They play in order through the same car stereo as the radio (EQ, knob, clipping, rattle…), so they get just as wrecked,
   and the list wraps around. ⏮ ⏭ (and Q / E) skip; ⏏ stops it (the list stays).
   Each song is measured once when you add it: the level is matched to the radio's (a mastered MP3 is ~4× hotter than the
   synth stations), and the tempo and beat phase are estimated (crowds dance on the beat; arc 2's shows sync to it).
   The list lives in IndexedDB (the files) + localStorage (the order), so it survives a reload; without storage it's memory only. */
const TARGET = 0.06; // RMS of the loud parts at the stereo input (the synth radio sits around 0.05)
const DB = 'golsito', STORE = 'tracks', ORDER = 'golsito.radio.order';

function openDb() {
  return new Promise((res, rej) => {
    if (!globalThis.indexedDB) return rej(new Error('no indexedDB'));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
const tx = (db, mode, fn) => new Promise((res, rej) => { const t = db.transaction(STORE, mode), out = fn(t.objectStore(STORE)); t.oncomplete = () => res(out?.result ?? out); t.onerror = () => rej(t.error); });

export class CustomRadio {
  constructor(audio) {
    this.a = audio; this.tracks = []; this.cur = 0; this.buf = null; this.bufId = null; this.node = null; this.offset = 0; this.startedAt = 0;
    this.next = null; // the next song, decoded ahead: { id, buf }
    this.onChange = () => {}; this.saved = false;
    this.ready0 = this.restore();
  }
  get ready() { return this.tracks.length > 0; }
  get playing() { return !!this.node; }
  get track() { return this.tracks[this.cur] || null; }
  get name() { return this.track?.name || ''; }
  get bpm() { return this.track?.bpm || 100; }
  get beat0() { return this.track?.beat0 || 0; }
  /* ---------- the list ---------- */
  async restore() {
    try {
      this.db = await openDb(); const all = await tx(this.db, 'readonly', (s) => s.getAll());
      let order = []; try { order = JSON.parse(localStorage.getItem(ORDER) || '[]'); } catch { /* none */ }
      const by = new Map(all.map((t) => [t.id, t]));
      this.tracks = [...order.filter((id) => by.has(id)).map((id) => by.get(id)), ...all.filter((t) => !order.includes(t.id))];
      this.saved = true; this.onChange();
    } catch { this.db = null; this.saved = false; }
  }
  saveOrder() { try { localStorage.setItem(ORDER, JSON.stringify(this.tracks.map((t) => t.id))); } catch { /* memory only */ } }
  // add audio files (decoded once to measure them); returns how many made it
  async add(files) {
    let n = 0;
    for (const file of files) {
      try {
        const buf = await this.a.ctx.decodeAudioData(await file.arrayBuffer()); if (!buf.duration) throw new Error('empty');
        const { level, bpm, beat0 } = analyze(buf);
        const t = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), name: file.name.replace(/\.[^.]+$/, ''), bpm, beat0, duration: buf.duration,
          level: Math.min(2, Math.max(0.05, TARGET / Math.max(level, 1e-4))), blob: file };
        this.tracks.push(t); n++;
        if (this.db) await tx(this.db, 'readwrite', (s) => s.put(t)).catch(() => {});
      } catch { /* not audio, or the browser can't decode it */ }
    }
    this.saveOrder(); this.onChange(); return n;
  }
  remove(i) {
    const [t] = this.tracks.splice(i, 1); if (!t) return;
    if (this.db) tx(this.db, 'readwrite', (s) => s.delete(t.id)).catch(() => {});
    if (i === this.cur) { const was = this.playing; this.stop(); this.buf = null; this.bufId = null; this.offset = 0; this.cur = Math.min(this.cur, this.tracks.length - 1); if (was && this.tracks.length) this.play(this.cur); }
    else if (i < this.cur) this.cur--;
    this.cur = Math.max(0, this.cur); this.saveOrder(); this.onChange();
  }
  move(from, to) {
    if (from === to) return; const cur = this.track, [t] = this.tracks.splice(from, 1); this.tracks.splice(to, 0, t);
    this.cur = Math.max(0, this.tracks.indexOf(cur)); this.next = null; this.saveOrder(); this.onChange();
  }
  /* ---------- playing ---------- */
  async decode(t) { return this.a.ctx.decodeAudioData(await t.blob.arrayBuffer()); }
  // play song i (from the top; the same song resumes where it stopped)
  async play(i = this.cur) {
    if (!this.tracks.length) return;
    i = ((i % this.tracks.length) + this.tracks.length) % this.tracks.length;
    const t = this.tracks[i], same = i === this.cur && this.bufId === t.id;
    this.stop(); this.cur = i; if (!same) this.offset = 0;
    const want = (this.want = t.id);
    if (this.bufId !== t.id) {
      this.buf = this.next?.id === t.id ? this.next.buf : await this.decode(t).catch(() => null); this.bufId = t.id;
      if (this.want !== want) return; // something else was asked for meanwhile
      if (!this.buf) { this.onChange(); return this.skip(1); }
    }
    const ctx = this.a.ctx, now = ctx.currentTime;
    const n = this.node = ctx.createBufferSource(), g = this.g = ctx.createGain(); n.buffer = this.buf;
    g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(t.level, now + 0.05); n.connect(g); g.connect(this.a.stereo.input);
    const at = Math.min(this.offset, this.buf.duration - 0.05); n.start(now, at); this.startedAt = now - at;
    n.onended = () => { g.disconnect(); if (this.node === n) { this.node = null; this.offset = 0; this.play(this.cur + 1); } }; // the song ended: the next one
    this.onChange();
    // decode the next song ahead, so the change is quick
    const nx = this.tracks[(i + 1) % this.tracks.length]; this.next = null;
    if (nx && nx.id !== t.id) this.decode(nx).then((buf) => { if (this.tracks[(this.cur + 1) % this.tracks.length]?.id === nx.id) this.next = { id: nx.id, buf }; }).catch(() => {});
  }
  skip(d) { this.offset = 0; return this.play(this.cur + d); }
  stop() {
    this.want = null;
    if (!this.node) return; const t = this.a.ctx.currentTime, n = this.node, g = this.g;
    this.node = this.g = null; this.offset = Math.max(0, t - this.startedAt);
    g.gain.setTargetAtTime(0, t, 0.015); n.stop(t + 0.1); this.onChange();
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
