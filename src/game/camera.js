/* camera.js — chase camera with heading lag (so drifts look sideways), speed FOV, impact shake. C cycles modes. */
import * as THREE from 'three';
import { heightAt } from '../world/terrain.js';

const MODES = [
  { name: 'Chase', dist: 4.9, height: 1.7, look: 0.95, ahead: 4.5 },
  { name: 'Far', dist: 7.6, height: 2.7, look: 1.1, ahead: 5 },
  { name: 'Bumper', hood: true },
];

export class ChaseCam {
  constructor(camera) { this.cam = camera; this.mode = 0; this.h = 0; this.shake = 0; this.y = 0; this.t = 0; }
  get modeName() { return MODES[this.mode].name; }
  cycle() { this.mode = (this.mode + 1) % MODES.length; }
  snap(v) { this.h = v.heading; this.update(0, v, true); }
  bump(power) { this.shake = Math.min(1, this.shake + power); }
  update(dt, v, snap = false) {
    const m = MODES[this.mode], cam = this.cam; this.t += dt;
    let d = v.heading - this.h; d = Math.atan2(Math.sin(d), Math.cos(d));
    this.h = snap ? v.heading : this.h + d * (1 - Math.exp(-dt * 6));
    const sp = v.speed, fx = -Math.sin(v.heading), fz = -Math.cos(v.heading);
    if (m.hood) {
      cam.position.set(v.x + fx * 1.9, v.y + 0.75, v.z + fz * 1.9);
      cam.lookAt(v.x + fx * 30, v.y + 0.9, v.z + fz * 30);
    } else {
      // rigid distance (no falling behind at speed); only the angle lags a little, and height eases over jumps
      const dist = m.dist + sp * 0.012, bx = Math.sin(this.h), bz = Math.cos(this.h);
      const px = v.x + bx * dist, pz = v.z + bz * dist;
      const wantY = Math.max(v.y + m.height + sp * 0.004, heightAt(px, pz) + 0.8);
      this.y = snap ? wantY : this.y + (wantY - this.y) * (1 - Math.exp(-dt * 9));
      cam.position.set(px, this.y, pz);
      cam.lookAt(v.x + fx * m.ahead, v.y + m.look, v.z + fz * m.ahead);
    }
    if (this.shake > 0.001) {
      const s = this.shake * 0.25;
      cam.position.x += Math.sin(this.t * 61) * s; cam.position.y += Math.sin(this.t * 47) * s; cam.position.z += Math.sin(this.t * 53) * s;
      this.shake *= Math.exp(-dt * 6);
    }
    const fov = 60 + Math.min(14, sp * 0.3);
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 4); cam.updateProjectionMatrix(); }
  }
}
