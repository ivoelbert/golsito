/* vehicle.js — arcade car handling: grip with a handbrake drift, auto gearbox, circle-vs-box collisions,
   and a little body roll/pitch for weight. Heading 0 = facing north (-Z). */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

// Every car drives the same (the Golazo G2's feel): picking one is about looks. accel m/s², top m/s, grip (lateral damping).
export const STATS = { accel: 5.0, top: 45, grip: 10.0 };
const GEARS = [0, 12, 21, 30, 38, 99];
export const LIMITER = 6900; // rpm: the ignition cut

export class Vehicle {
  constructor(slot, wheelbase) {
    this.slot = slot; this.wb = wheelbase;
    this.x = 0; this.z = 0; this.heading = 0; this.vx = 0; this.vz = 0;
    this.yaw = 0; this.steer = 0; this.rpm = 900; this.gear = 1; this.reverse = false;
    this.slip = 0; this.impact = 0; this.pitch = 0; this.roll = 0; this.throttle = 0; this.vLong = 0;
    this.stats = STATS; this.q = new Set(); this.hitTraffic = null;
    this.free = false; this.limiter = false; this.bang = 0; this.wasThr = 0;
    this.y = 0; this.vy = 0; this.air = false; this.airT = 0; this.landed = 0; this.gPitch = 0; this.gRoll = 0; this.world = null;
  }
  setModel(id, wb) { this.wb = wb; } // the body changes, the handling doesn't
  place(x, z, heading) {
    this.x = x; this.z = z; this.heading = heading; this.vx = this.vz = this.yaw = this.steer = this.vy = 0; this.air = false; this.airT = 0;
    this.y = this.world ? this.world.heightAt(x, z) : 0; this.prevGy = undefined; this.sync(0);
  }
  get speed() { return Math.hypot(this.vx, this.vz); }

  // world: { col, heightAt(x,z), surface(x,z) }
  update(dt, inp, world, extra) {
    this.world = world;
    const st = this.stats, h = this.heading, H = world.heightAt, col = world.col;
    const surf = world.surface(this.x, this.z), offroad = surf !== 'road', offDrag = surf === 'sand' ? 2.6 : surf === 'grass' ? 1.4 : 0;
    const onGround = !this.air;
    let fx = -Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = -Math.sin(h);
    let vLong = this.vx * fx + this.vz * fz, vLat = this.vx * rx + this.vz * rz;
    const sp = Math.abs(vLong);
    const maxSteer = lerp(0.62, 0.17, clamp(sp / 38, 0, 1));
    this.steer += (inp.steer * maxSteer - this.steer) * Math.min(1, dt * (inp.steer ? 6 : 10));

    // cortes: handbrake on and (nearly) stopped = clutch in. W only revs the engine (see the rpm below); the car stays put.
    const free = this.free = !!inp.handbrake && onGround && sp < 1.5;
    let a = 0;
    if (onGround) {
      if (inp.throttle && !free) a += vLong < -0.5 ? 11 : st.accel * Math.max(0, 1 - Math.pow(Math.max(0, vLong) / st.top, 2));
      if (inp.brake && !free) a -= vLong > 0.5 ? 11 : vLong > -9 ? 4.5 : 0;
      if (Math.abs(vLong) > 0.05) a -= Math.sign(vLong) * (0.35 + 0.0011 * vLong * vLong + offDrag + (inp.handbrake ? 3 : 0));
      const parked = (free || (!inp.throttle && !inp.brake)) && Math.abs(vLong) < 0.6;
      if (!parked) a -= 9.8 * 0.85 * (H(this.x + fx * 1.3, this.z + fz * 1.3) - H(this.x - fx * 1.3, this.z - fz * 1.3)) / 2.6; // gravity on slopes
    }
    const prev = vLong;
    vLong += a * dt;
    if (onGround && !inp.throttle && !inp.brake && Math.sign(prev) !== Math.sign(vLong)) vLong = 0;
    if (free) vLong = Math.sign(vLong) * Math.max(0, Math.abs(vLong) - 6 * dt);
    this.throttle = inp.throttle; this.vLong = vLong;

    const hb = inp.handbrake && sp > 4 && onGround;
    // kinematic yaw, capped by how much sideways grip the tires have (~1.3 g, more when the rear lets go)
    const latMax = (hb ? 20 : 13) * (offroad ? 0.7 : 1), lim = latMax / Math.max(4, sp);
    const yawTarget = clamp((vLong / this.wb) * Math.tan(this.steer) * (hb ? 1.5 : 1), -lim, lim);
    if (onGround) this.yaw += (yawTarget - this.yaw) * Math.min(1, dt * (hb ? 3.5 : 9));
    else this.yaw *= Math.exp(-dt * 0.8);
    const grip = !onGround ? 0 : hb ? 1.4 : st.grip * (1 - Math.min(0.5, sp / 110)) * (offroad ? 0.6 : 1);
    vLat *= Math.exp(-grip * dt);
    if (Math.abs(vLat) > 0.5 && Math.abs(vLong) > 0.1) vLong -= Math.sign(vLong) * Math.min(Math.abs(vLong), Math.abs(vLat) * 0.45 * dt); // scrub
    // velocity stays in the world frame while the body rotates: the difference is the slide
    this.vx = fx * vLong + rx * vLat; this.vz = fz * vLong + rz * vLat;
    this.heading += this.yaw * dt;
    this.slip = Math.abs(vLat) + (inp.brake && sp > 8 ? sp * 0.15 : 0);
    this.x += this.vx * dt; this.z += this.vz * dt;
    this.collide(col, extra, H);

    // vertical: spring/damper suspension. Springs only push the body up (compression), so small kinks in the
    // road are absorbed; the wheels can droop 0.3 m, so the car only leaves the ground when the road
    // drops away faster than gravity (a real crest at speed).
    const G = 18, gy = H(this.x, this.z), gv = this.prevGy === undefined ? 0 : (gy - this.prevGy) / Math.max(dt, 1e-4);
    this.prevGy = gy;
    this.vy -= G * dt;
    const REST = 0.07, gap = this.y - gy;
    if (gap < REST) this.vy += (260 * (REST - gap) - 32 * (this.vy - gv)) * dt;
    this.y += this.vy * dt;
    if (this.y < gy - 0.2) { this.y = gy - 0.2; if (this.vy < gv) this.vy = gv; } // bump stop
    const wasAir = this.air;
    this.air = this.y - gy > 0.3;
    if (this.air) this.airT += dt;
    else { if (wasAir && this.airT > 0.2) this.landed = Math.max(this.landed, gv - this.vy); this.airT = 0; }
    // body follows the slope (or the flight path)
    let tp, tr;
    if (this.air) { tp = Math.atan2(this.vy, Math.max(4, Math.abs(this.vLong))) * 0.6; tr = 0; }
    else {
      tp = Math.atan((H(this.x + fx * 1.3, this.z + fz * 1.3) - H(this.x - fx * 1.3, this.z - fz * 1.3)) / 2.6);
      tr = Math.atan((H(this.x + rx * 0.8, this.z + rz * 0.8) - H(this.x - rx * 0.8, this.z - rz * 0.8)) / 1.6);
    }
    const k = Math.min(1, dt * (this.air ? 3 : 14));
    this.gPitch += (tp - this.gPitch) * k; this.gRoll += (tr - this.gRoll) * k;

    // gearbox + rpm
    this.reverse = vLong < -0.3;
    const v = Math.abs(vLong);
    let g = 1; while (g < 5 && v > GEARS[g]) g++;
    this.gear = g;
    const lo = GEARS[g - 1], hi = Math.min(GEARS[g], 46), t = clamp((v - lo) / (hi - lo), 0, 1);
    if (free) {
      // free revving: a light tuned 1.6 spins up fast (idle → limiter in ~0.6 s) and falls back slower. Held at the
      // limiter the ignition cuts in and out (the "brrrap": engine.js plays it); lifting off high bangs in the exhaust.
      if (inp.throttle) this.rpm = Math.min(LIMITER, this.rpm + 13000 * (1 - (this.rpm / 8500) ** 2) * dt);
      else this.rpm = Math.max(900, this.rpm - (1200 + (this.rpm - 900) * 1.6) * dt);
      this.limiter = !!inp.throttle && this.rpm >= LIMITER - 1;
      if (this.wasThr && !inp.throttle && this.rpm > 3600) this.bang = Math.max(this.bang, Math.min(1, (this.rpm - 3000) / (LIMITER - 3000)));
    } else {
      const target = v < 0.5 ? 900 + inp.throttle * 1800 : lerp(g === 1 ? 1100 : 2900, 6400, t) + (hb ? 600 : 0);
      this.rpm += (target - this.rpm) * Math.min(1, dt * 8); this.limiter = false;
    }
    this.wasThr = inp.throttle;

    // body motion
    const torque = free ? -((this.rpm - 900) / 6000) * 0.03 : 0; // revving in place rocks the body over (engine torque)
    this.roll += (clamp(-vLong * this.yaw * 0.012, -0.07, 0.07) + torque - this.roll) * Math.min(1, dt * 6);
    this.pitch += (clamp(-a * 0.005, -0.04, 0.05) - this.pitch) * Math.min(1, dt * 6);
    this.sync(dt);
  }

  collide(col, extra, H) {
    const high = H ? this.y - H(this.x, this.z) > 1.0 : false; // flying over rails and poles
    const fx = -Math.sin(this.heading), fz = -Math.cos(this.heading);
    this.hitTraffic = null;
    for (const [off, r] of [[1.2, 0.9], [-1.2, 0.9]]) {
      let cx = this.x + fx * off, cz = this.z + fz * off;
      const shapes = [...col.query(cx, cz, r, this.q), ...extra];
      for (const s of shapes) {
        let nx = 0, nz = 0, pen = 0;
        if (s.type === 'box') {
          const px = clamp(cx, s.x0, s.x1), pz = clamp(cz, s.z0, s.z1), dx = cx - px, dz = cz - pz, d = Math.hypot(dx, dz);
          if (d > 0 && d < r) { nx = dx / d; nz = dz / d; pen = r - d; }
          else if (d === 0) {
            const opts = [[cx - s.x0, -1, 0], [s.x1 - cx, 1, 0], [cz - s.z0, 0, -1], [s.z1 - cz, 0, 1]].sort((a, b) => a[0] - b[0]);
            [pen, nx, nz] = opts[0]; pen += r;
          }
        } else if (s.type === 'seg') {
          if (high) continue;
          const sx = s.x2 - s.x1, sz = s.z2 - s.z1, L2 = sx * sx + sz * sz || 1, t = clamp(((cx - s.x1) * sx + (cz - s.z1) * sz) / L2, 0, 1);
          const dx = cx - (s.x1 + sx * t), dz = cz - (s.z1 + sz * t), d = Math.hypot(dx, dz);
          if (d < r + s.r && d > 1e-4) { nx = dx / d; nz = dz / d; pen = r + s.r - d; }
        } else {
          if (high && s.r < 0.5) continue;
          const dx = cx - s.x, dz = cz - s.z, d = Math.hypot(dx, dz);
          if (d < r + s.r && d > 1e-4) { nx = dx / d; nz = dz / d; pen = r + s.r - d; }
        }
        if (pen <= 0) continue;
        this.x += nx * pen; this.z += nz * pen; cx += nx * pen; cz += nz * pen;
        const vn = this.vx * nx + this.vz * nz;
        if (vn < 0) {
          this.vx -= 1.3 * vn * nx; this.vz -= 1.3 * vn * nz; this.vx *= 0.92; this.vz *= 0.92;
          this.impact = Math.max(this.impact, -vn);
          this.yaw += (off > 0 ? 1 : -1) * (fx * nz - fz * nx) * Math.min(1.5, -vn * 0.08);
          if (s.car) this.hitTraffic = s.car;
        }
      }
    }
  }

  sync(dt) {
    const s = this.slot;
    s.root.position.set(this.x, this.y, this.z); s.root.rotation.y = this.heading;
    s.tilt.rotation.set(this.pitch + this.gPitch, 0, this.roll + this.gRoll);
    s.steer(this.steer * 1.2);
    if (dt) s.spin(this.vLong * dt);
    s.sync();
  }
}
