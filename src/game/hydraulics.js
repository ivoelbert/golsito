/* hydraulics.js — the car's pumps (arc 2). Four corners, each a spring with a pump under it:
     ▲ kicks the front corners up, ▼ the rear, ◀ the left, ▶ the right; holding a switch keeps that side up (three-wheel poses);
     ● hops the whole car off the ground (the hopper kit), higher with more batteries.
   The body is posed from the corners (pitch, roll, lift around the middle of the wheelbase) while the wheels stay planted
   on the road; a hop moves everything, wheels included. apply() runs after the vehicle has synced its body each frame. */
const CORNERS = { U: [0, 1], D: [2, 3], L: [0, 2], R: [1, 3] }; // 0 FL · 1 FR · 2 RL · 3 RR
// the slot's wheels are [rear right, rear left, front right, front left] (see cars.js)
const WHEEL_CORNER = [3, 2, 1, 0];

export function makeHydraulics(audio) {
  const c = [0, 1, 2, 3].map(() => ({ h: 0, v: 0 }));
  const held = { U: false, D: false, L: false, R: false };
  let hopY = 0, hopV = 0, power = 1, landed = 0;
  const H = {
    get airborne() { return hopY > 0.02; },
    get hopY() { return hopY; },
    landed: 0, // > 0 the frame a hop lands (main: camera bump)
    setPower(p) { power = p; },
    // a switch hit: q = how clean (1 perfect, 0.7 good, 0.45 a tap with nothing to hit)
    kick(k, q = 1) {
      if (k === 'H') {
        if (hopY > 0.15) return;
        hopV = Math.max(hopV, (3.6 + (power - 1) * 2.2) * q); for (const x of c) x.v += 1.4 * q;
        audio.hydro('hop', q * power); return;
      }
      for (const i of CORNERS[k]) c[i].v += (3.1 + (power - 1) * 1.1) * q;
      audio.hydro('pump', q);
    },
    hold(k, on) { if (k in held) { if (held[k] && !on) audio.hydro('dump', 1); held[k] = on; } },
    release() { for (const k in held) held[k] = false; },
    // is the car moving at all (so the HUD / camera can tell)
    get busy() { return hopY > 0.01 || c.some((x) => Math.abs(x.h) > 0.01 || Math.abs(x.v) > 0.05); },
    update(dt) {
      const maxH = 0.45 + (power - 1) * 0.18;
      const hold = [held.U || held.L, held.U || held.R, held.D || held.L, held.D || held.R];
      for (let i = 0; i < 4; i++) {
        const x = c[i], target = hold[i] ? maxH * 0.92 : 0;
        const a = -46 * (x.h - target) - 5.2 * x.v;
        x.v += a * dt; x.h += x.v * dt;
        if (x.h > maxH) { x.h = maxH; if (x.v > 0) x.v *= -0.2; }
        if (x.h < -0.07) { if (x.v < -2.2) audio.hydro('clunk', Math.min(1, -x.v / 6)); x.h = -0.07; x.v *= -0.3; }
      }
      if (hopY > 0 || hopV > 0) {
        hopV -= 13 * dt; hopY += hopV * dt;
        if (hopY <= 0) { const hit = -hopV; hopY = 0; hopV = 0; if (hit > 1.5) { audio.hydro('land', Math.min(1.5, hit / 6)); landed = hit; for (const x of c) x.v -= hit * 0.35; } }
      }
      H.landed = landed; landed = 0;
    },
    // pose the car (after vehicle.sync): body around the middle of the wheelbase, wheels kept on the ground
    apply(player, wb = 2.44, track = 1.4) {
      const [fl, fr, rl, rr] = c.map((x) => x.h), front = (fl + fr) / 2, rear = (rl + rr) / 2, left = (fl + rl) / 2, right = (fr + rr) / 2, avg = (front + rear) / 2;
      player.tilt.rotation.x += Math.atan2(front - rear, wb);
      player.tilt.rotation.z += Math.atan2(right - left, track);
      player.tilt.position.y += avg;
      player.root.position.y += hopY;
      // where the body plane sits at each corner: the wheel there comes down by that much (it stays on the road)
      const at = [avg + (front - rear) / 2 + (left - right) / 2, avg + (front - rear) / 2 + (right - left) / 2, avg - (front - rear) / 2 + (left - right) / 2, avg - (front - rear) / 2 + (right - left) / 2];
      player.wheels.forEach((w, i) => { if (w.userData.y0 === undefined) w.userData.y0 = w.position.y; w.position.y = w.userData.y0 - Math.max(0, at[WHEEL_CORNER[i]]); });
    },
    reset() { for (const x of c) { x.h = 0; x.v = 0; } hopY = 0; hopV = 0; H.release(); },
  };
  return H;
}
