/* engine.js — a procedural 4-cylinder (think a tuned 1.6 hatchback), no samples.
   A 4-stroke four fires twice per crank turn, so the firing rate is rpm / 30 Hz (30 Hz idling, ~210 Hz at the limiter).
     firing pulses (a sharp periodic wave) + the crank's half-rate unevenness
       → combustion rasp: noise chopped by the same pulses
       → a soft clipper (harder on throttle) → exhaust resonances that stay put while the pitch moves → a lowpass that opens on throttle
   Plus the tuner bits: a little turbo whistle that spools with load, a blow-off "pssh" and exhaust pops when you lift off high in the revs,
   and a short dip when the gearbox shifts up. update() is called every frame. */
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
  const out = gain(0);
  mix.connect(drive); drive.connect(shaper); shaper.connect(hp); hp.connect(body1); body1.connect(body2); body2.connect(body3); body3.connect(lp); lp.connect(out); out.connect(dest);

  // turbo whistle (sine, quiet) — rides on top, outside the exhaust filters
  const turbo = ctx.createOscillator(), turboG = gain(0); turbo.type = 'sine'; turbo.frequency.value = 1800; turbo.connect(turboG); turboG.connect(dest);
  [pulse, crank, wob, rasp, turbo].forEach((o) => o.start(t0));

  let thr = 0, boost = 0, lastT = t0, lastGear = 1, shiftT = 0, lastOn = false;
  // blow-off valve: a hiss that sweeps down
  function bov(amount) {
    const t = ctx.currentTime, n = noise(), bp = filt('bandpass', 3800, 0.9), g = gain(0);
    bp.frequency.setValueAtTime(3800, t); bp.frequency.exponentialRampToValueAtTime(1300, t + 0.45);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05 * amount, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    n.connect(bp); bp.connect(g); g.connect(dest); n.start(t); n.stop(t + 0.55);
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
    // rpm (900 idle … ~6400), throttle 0..1, on (false = silent), gear (1..5, for the shift dip)
    update(rpm, throttle, on = true, gear = 1) {
      const t = ctx.currentTime, dt = Math.min(0.1, Math.max(0, t - lastT)); lastT = t;
      const lifted = thr > 0.6 && throttle < 0.1;
      thr += (throttle - thr) * Math.min(1, dt * (throttle > thr ? 9 : 6));
      boost += ((on && throttle > 0.5 && rpm > 2600 ? 1 : 0) - boost) * Math.min(1, dt * (throttle > 0.5 ? 1.6 : 5));
      if (on && gear > lastGear && thr > 0.5) shiftT = 0.14; lastGear = gear; shiftT = Math.max(0, shiftT - dt);
      if (on && lastOn && lifted && rpm > 3600) { if (boost > 0.45) bov(boost); if (Math.random() < 0.75) pops(2 + Math.floor(Math.random() * 3)); }
      lastOn = on;
      const r = Math.max(0, Math.min(1, (rpm - 900) / 5500)), idle = 1 - Math.min(1, (rpm - 900) / 700);
      const f = (rpm / 30) * (1 + (Math.random() - 0.5) * 0.02 * (0.3 + idle)); // firing rate, with a little unsteadiness (more at idle)
      pulse.frequency.setTargetAtTime(f, t, 0.025); crank.frequency.setTargetAtTime(f / 2, t, 0.025);
      raspG.gain.setTargetAtTime(0.04 + thr * (0.1 + r * 0.12), t, 0.05);
      raspBp.frequency.setTargetAtTime(1000 + r * 1300, t, 0.05);
      drive.gain.setTargetAtTime(0.6 + thr * (0.65 + r * 0.5), t, 0.05);
      lp.frequency.setTargetAtTime(620 + r * 800 + thr * (600 + r * 1800), t, 0.06);
      const shift = shiftT > 0 ? 0.35 : 1, load = 0.75 + thr * 0.25;
      out.gain.setTargetAtTime(on ? (0.09 + r * 0.03) * load * shift : 0, t, shiftT > 0 ? 0.015 : 0.06);
      turbo.frequency.setTargetAtTime(1500 + r * 2600 * (0.6 + boost * 0.4), t, 0.08);
      turboG.gain.setTargetAtTime(on ? boost * thr * 0.006 * (0.4 + r) : 0, t, 0.1);
    },
  };
}
