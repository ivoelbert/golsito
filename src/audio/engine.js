/* engine.js — a procedural 4-cylinder (think a tuned 1.6 hatchback), no samples.
   A 4-stroke four fires twice per crank turn, so the firing rate is rpm / 30 Hz (30 Hz idling, ~210 Hz at the limiter).
     firing pulses (a sharp periodic wave) + the crank's half-rate unevenness
       → combustion rasp: noise chopped by the same pulses
       → a soft clipper (harder on throttle) → exhaust resonances that stay put while the pitch moves → a lowpass that opens on throttle
   Plus the tuner bits: a little turbo whistle that spools with load, a blow-off "pssh" and exhaust pops when you lift off high in the revs,
   and a short dip when the gearbox shifts up. update() is called every frame.
   Cortes (handbrake on, stopped, revving): held against the limiter the ignition cuts in and out ~13 times a second
   (a square LFO gates the exhaust and drags the pitch, with a crackle on some cuts); every lift-off from high revs is a bang(). */
export function makeEngine(ctx, noiseBuf, dest) {
  const t0 = ctx.currentTime, osc = (wave) => { const o = ctx.createOscillator(); o.setPeriodicWave(wave); return o; };
  const noise = () => { const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true; return n; };
  const gain = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const filt = (type, f, Q, g = 0) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = Q; b.gain.value = g; return b; };

  // a firing pulse: every harmonic in phase (a sharp thump), falling off gently; the crank wave is a rounder half-rate lump
  const N = 48, re = new Float32Array(N), im = new Float32Array(N), re2 = new Float32Array(8), im2 = new Float32Array(8);
  for (let n = 1; n < N; n++) re[n] = (n === 2 ? 0.9 : 1) / n ** 0.8;
  re2[1] = 1; re2[2] = 0.35; re2[3] = 0.12;
  const pulse = osc(ctx.createPeriodicWave(re, im)), crank = osc(ctx.createPeriodicWave(re2, im2));

  const mix = gain(1), pG = gain(1), cG = gain(0.3);
  pulse.connect(pG); pG.connect(mix); crank.connect(cG); cG.connect(mix);
  // cycle-to-cycle wobble: slow noise nudging the pulses' strength (the idle "lope")
  const wob = noise(), wobLp = filt('lowpass', 18, 0.7), wobG = gain(0.22);
  wob.connect(wobLp); wobLp.connect(wobG); wobG.connect(pG.gain);
  // combustion rasp: band-passed noise, gated by the firing pulses
  const rasp = noise(), raspBp = filt('bandpass', 1400, 0.7), raspG = gain(0), raspAM = gain(0.5);
  rasp.connect(raspBp); raspBp.connect(raspG); raspG.connect(mix); pulse.connect(raspAM); raspAM.connect(raspG.gain);

  // drive → exhaust body (fixed resonances) → lowpass → out
  const drive = gain(0.8), shaper = ctx.createWaveShaper(), curve = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) { const x = (i / 1023) * 2 - 1; curve[i] = Math.tanh(2.2 * x) / Math.tanh(2.2); }
  shaper.curve = curve; shaper.oversample = '2x';
  const body1 = filt('peaking', 105, 1.1, 7), body2 = filt('peaking', 330, 1.3, 4.5), body3 = filt('peaking', 1250, 2, 2.5), hp = filt('highpass', 28, 0.7), lp = filt('lowpass', 900, 0.9);
  const out = gain(0), gate = gain(1);
  mix.connect(drive); drive.connect(shaper); shaper.connect(hp); hp.connect(body1); body1.connect(body2); body2.connect(body3); body3.connect(lp); lp.connect(gate); gate.connect(out); out.connect(dest);
  // the rev limiter: a square wave opens / shuts the gate and drags the firing rate down on each cut
  const CUT_HZ = 13, lim = ctx.createOscillator(), limG = gain(0), limP = gain(0); lim.type = 'square'; lim.frequency.value = CUT_HZ;
  lim.connect(limG); limG.connect(gate.gain); lim.connect(limP); limP.connect(pulse.frequency);
  // bangs go through their own gritty clipper
  const bangBus = gain(1), bangSh = ctx.createWaveShaper(), bc = new Float32Array(512);
  for (let i = 0; i < 512; i++) { const x = (i / 511) * 2 - 1; bc[i] = Math.tanh(3 * x) / Math.tanh(3); }
  const bangOut = gain(1.25); bangSh.curve = bc; bangBus.connect(bangSh); bangSh.connect(bangOut); bangOut.connect(dest);

  // turbo whistle (sine, quiet) — rides on top, outside the exhaust filters
  const turbo = ctx.createOscillator(), turboG = gain(0); turbo.type = 'sine'; turbo.frequency.value = 1800; turbo.connect(turboG); turboG.connect(dest);
  [pulse, crank, wob, rasp, turbo, lim].forEach((o) => o.start(t0));

  let thr = 0, boost = 0, lastT = t0, lastGear = 1, shiftT = 0, lastOn = false, nextCut = 0, pipe = 0; // pipe: the straight pipe is on
  // blow-off valve: a hiss that sweeps down
  function bov(amount) {
    const t = ctx.currentTime, n = noise(), bp = filt('bandpass', 3800, 0.9), g = gain(0);
    bp.frequency.setValueAtTime(3800, t); bp.frequency.exponentialRampToValueAtTime(1300, t + 0.45);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05 * amount, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    n.connect(bp); bp.connect(g); g.connect(dest); n.start(t); n.stop(t + 0.55);
  }
  // one exhaust crack at time t (v = loudness)
  function crack(t, v, bright = 900) {
    const n = noise(), lpf = filt('lowpass', bright + Math.random() * 900, 1.2), g = gain(0);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05 + Math.random() * 0.03);
    n.connect(lpf); lpf.connect(g); g.connect(bangBus); n.start(t, Math.random()); n.stop(t + 0.1);
  }
  // a corte's bang (k 0..1, how high the revs were): a low boom that drops in pitch + a bright crack going muffled, then some crackle
  function bang(k) {
    const t = ctx.currentTime + 0.015 + Math.random() * 0.03, v = 0.45 + k * 0.55;
    const o = ctx.createOscillator(), og = gain(0); o.type = 'sine';
    o.frequency.setValueAtTime(110 + Math.random() * 30, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.2);
    og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.65 * v, t + 0.006); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    o.connect(og); og.connect(bangBus); o.start(t); o.stop(t + 0.42);
    // the body: a chesty band of noise around 230 Hz, so the boom still lands on laptop / phone speakers
    const b = noise(), bb = filt('bandpass', 230, 1.1), bg = gain(0);
    bg.gain.setValueAtTime(0.0001, t); bg.gain.exponentialRampToValueAtTime(0.9 * v, t + 0.005); bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    b.connect(bb); bb.connect(bg); bg.connect(bangBus); b.start(t, Math.random()); b.stop(t + 0.28);
    const n = noise(), f = filt('lowpass', 3400, 0.8), ng = gain(0);
    f.frequency.setValueAtTime(3400, t); f.frequency.exponentialRampToValueAtTime(420, t + 0.13);
    ng.gain.setValueAtTime(0.0001, t); ng.gain.exponentialRampToValueAtTime(0.45 * v, t + 0.003); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    n.connect(f); f.connect(ng); ng.connect(bangBus); n.start(t, Math.random()); n.stop(t + 0.2);
    let u = t + 0.08; for (let i = Math.floor(Math.random() * (1 + k * 3)); i > 0; i--) { u += 0.05 + Math.random() * 0.1; crack(u, 0.08 + Math.random() * 0.1 * k); }
  }
  // exhaust pops on overrun: a few short muffled cracks
  function pops(count) {
    let t = ctx.currentTime + 0.05;
    for (let i = 0; i < count; i++) {
      t += 0.05 + Math.random() * 0.13;
      const n = noise(), lpf = filt('lowpass', 900 + Math.random() * 900, 1.2), g = gain(0), v = 0.12 + Math.random() * 0.1;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05 + Math.random() * 0.03);
      n.connect(lpf); lpf.connect(g); g.connect(dest); n.start(t, Math.random()); n.stop(t + 0.1);
    }
  }

  return {
    bang,
    // the straight pipe: bangs ~3 dB louder
    // the straight pipe (no muffler): the engine ~4 dB louder, rawer and with more exhaust body; bangs ~6 dB louder
    setPipe(on) { pipe = on ? 1 : 0; const t = ctx.currentTime; bangOut.gain.setTargetAtTime(on ? 2.5 : 1.25, t, 0.05); body1.gain.setTargetAtTime(on ? 10 : 7, t, 0.05); body2.gain.setTargetAtTime(on ? 6.5 : 4.5, t, 0.05); },
    // rpm (900 idle … ~6900), throttle 0..1, on (false = silent), gear (1..5, for the shift dip),
    // rev: { free (revving in place: no load), limiter (held against the ignition cut) }
    update(rpm, throttle, on = true, gear = 1, rev = {}) {
      const t = ctx.currentTime, dt = Math.min(0.1, Math.max(0, t - lastT)); lastT = t;
      const lifted = thr > 0.6 && throttle < 0.1, free = on && !!rev.free, cut = on && !!rev.limiter;
      thr += (throttle - thr) * Math.min(1, dt * (free ? 30 : throttle > thr ? 9 : 6)); // in place the throttle bites at once
      boost += ((on && !free && throttle > 0.5 && rpm > 2600 ? 1 : 0) - boost) * Math.min(1, dt * (throttle > 0.5 && !free ? 1.6 : 5));
      if (on && gear > lastGear && thr > 0.5) shiftT = 0.14; lastGear = gear; shiftT = Math.max(0, shiftT - dt);
      if (on && lastOn && lifted && !free && rpm > 3600) { if (boost > 0.45) bov(boost); if (Math.random() < 0.75) pops(2 + Math.floor(Math.random() * 3)); }
      // the limiter: gate + pitch drag on, and a crackle on some of the cuts (they start halfway through each square cycle)
      limG.gain.setTargetAtTime(cut ? 0.42 : 0, t, 0.008); gate.gain.setTargetAtTime(cut ? 0.56 : 1, t, 0.008);
      limP.gain.setTargetAtTime(cut ? (rpm / 30) * 0.05 : 0, t, 0.008);
      if (cut) {
        if (nextCut < t) nextCut = t0 + (Math.ceil((t - t0) * CUT_HZ - 0.5) + 0.5) / CUT_HZ;
        for (; nextCut < t + 0.15; nextCut += 1 / CUT_HZ) if (Math.random() < 0.35) crack(nextCut + 0.004, 0.05 + Math.random() * 0.06, 1400);
      }
      lastOn = on;
      const r = Math.max(0, Math.min(1, (rpm - 900) / 5500)), idle = 1 - Math.min(1, (rpm - 900) / 700);
      const f = (rpm / 30) * (1 + (Math.random() - 0.5) * 0.02 * (0.3 + idle)); // firing rate, with a little unsteadiness (more at idle)
      pulse.frequency.setTargetAtTime(f, t, 0.025); crank.frequency.setTargetAtTime(f / 2, t, 0.025);
      raspG.gain.setTargetAtTime((0.04 + thr * (0.1 + r * 0.12)) * (1 + pipe * 0.6), t, 0.05);
      raspBp.frequency.setTargetAtTime(1000 + r * 1300, t, 0.05);
      drive.gain.setTargetAtTime(0.6 + thr * (0.65 + r * 0.5), t, 0.05);
      lp.frequency.setTargetAtTime(620 + r * 800 + thr * (600 + r * 1800) + pipe * (250 + thr * 500), t, 0.06);
      const shift = shiftT > 0 ? 0.35 : 1, load = (0.75 + thr * 0.25) * (free ? 1.15 : 1);
      out.gain.setTargetAtTime(on ? (0.09 + r * 0.03) * load * shift * (1 + pipe * 0.6) : 0, t, shiftT > 0 ? 0.015 : 0.06);
      turbo.frequency.setTargetAtTime(1500 + r * 2600 * (0.6 + boost * 0.4), t, 0.08);
      turboG.gain.setTargetAtTime(on ? boost * thr * 0.006 * (0.4 + r) : 0, t, 0.1);
    },
  };
}
