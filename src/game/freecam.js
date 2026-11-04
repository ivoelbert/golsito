/* freecam.js — fly around the level. WASD move, mouse (click to capture) or arrows look, E/Q up/down, Shift fast. */
import { Input } from './input.js';

export class FreeCam {
  constructor(camera, canvas) {
    this.cam = camera; this.canvas = canvas; this.on = false; this.yaw = 0; this.pitch = 0;
    canvas.addEventListener('click', () => { if (this.on && document.pointerLockElement !== canvas) canvas.requestPointerLock?.(); });
    addEventListener('mousemove', (e) => {
      if (!this.on || document.pointerLockElement !== canvas) return;
      this.yaw -= e.movementX * 0.0022; this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - e.movementY * 0.0022));
    });
  }
  enter() {
    const d = this.cam.getWorldDirection(this.cam.position.clone());
    this.yaw = Math.atan2(-d.x, -d.z); this.pitch = Math.asin(Math.max(-1, Math.min(1, d.y)));
    this.on = true; this.cam.fov = 70; this.cam.updateProjectionMatrix();
  }
  exit() { this.on = false; if (document.pointerLockElement === this.canvas) document.exitPointerLock(); }
  update(dt) {
    const look = 1.8 * dt;
    if (Input.down('ArrowLeft')) this.yaw += look; if (Input.down('ArrowRight')) this.yaw -= look;
    if (Input.down('ArrowUp')) this.pitch = Math.min(1.5, this.pitch + look); if (Input.down('ArrowDown')) this.pitch = Math.max(-1.5, this.pitch - look);
    const sp = (Input.down('ShiftLeft', 'ShiftRight') ? 90 : 22) * dt;
    const fx = -Math.sin(this.yaw) * Math.cos(this.pitch), fy = Math.sin(this.pitch), fz = -Math.cos(this.yaw) * Math.cos(this.pitch);
    const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw), p = this.cam.position;
    const f = (Input.down('KeyW') ? 1 : 0) - (Input.down('KeyS') ? 1 : 0), s = (Input.down('KeyD') ? 1 : 0) - (Input.down('KeyA') ? 1 : 0);
    const u = (Input.down('KeyE', 'Space') ? 1 : 0) - (Input.down('KeyQ', 'ControlLeft') ? 1 : 0);
    p.x += (fx * f + rx * s) * sp; p.y += (fy * f + u) * sp; p.z += (fz * f + rz * s) * sp;
    this.cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }
}
