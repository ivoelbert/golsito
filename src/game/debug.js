/* debug.js — press B to copy a bug report: repro links, car + camera state, where you are, render stats, recent errors.
   Paste it in chat and the exact spot can be reproduced with ?state=drive&at=… or &cam=… */
import { fmtW } from './loud.js';
import * as THREE from 'three';
import { PS1 } from '../engine/ps1.js';
import { heightAt, slopeAt, roadAt, districtAt, surface, nodes } from '../world/terrain.js';

const errors = [];
const keepError = (msg) => { errors.push(`${new Date().toISOString().slice(11, 19)} ${String(msg).split('\n').slice(0, 3).join(' / ')}`); if (errors.length > 6) errors.shift(); };
addEventListener('error', (e) => keepError(e.message + (e.filename ? ` @ ${e.filename.split('/').pop()}:${e.lineno}` : '')));
addEventListener('unhandledrejection', (e) => keepError('unhandled promise: ' + (e.reason && (e.reason.stack || e.reason.message) || e.reason)));
export const recordError = (err) => keepError(err && (err.stack || err.message) || err);

const f = (n, d = 1) => (Number.isFinite(n) ? n.toFixed(d) : String(n));
const deg = (r) => f((r * 180) / Math.PI, 0);

export function makeDebug(get) {
  const frames = []; // recent frame times (ms)
  let gpu = null;
  return {
    frame(dtMs) { frames.push(dtMs); if (frames.length > 120) frames.shift(); },
    report() {
      const { state, sub, vehicle: v, camera, chase, free, view, cfg, traffic, radio, audio, hud, col, crowds, stereo, build, pw, trunk, finale, diff, fans } = get();
      if (!gpu) { try { const gl = view.r.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'); gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); } catch { gpu = '?'; } }
      const dir = camera.getWorldDirection(new THREE.Vector3()), cyaw = Math.atan2(-dir.x, -dir.z), cpitch = Math.asin(Math.max(-1, Math.min(1, dir.y)));
      const avg = frames.length ? frames.reduce((a, b) => a + b, 0) / frames.length : 0, worst = frames.length ? Math.max(...frames) : 0;
      const base = location.origin + location.pathname;
      const atLink = `${base}?state=drive&at=${f(v.x)},${f(v.z)},${deg(v.heading)}`;
      const camLink = `${base}?state=drive&cam=${f(camera.position.x)},${f(camera.position.y)},${f(camera.position.z)},${deg(cyaw)},${deg(cpitch)}`;
      const ra = roadAt(v.x, v.z), ground = heightAt(v.x, v.z);
      let near = null; for (const n of nodes) { const d = Math.hypot(n.x - v.x, n.z - v.z); if (!near || d < near.d) near = { d, n }; }
      const shapes = [...col.query(v.x, v.z, 6)].map((s) => s.type === 'box' ? `box[${f(s.x0)},${f(s.z0)}→${f(s.x1)},${f(s.z1)}]` : s.type === 'circle' ? `circle(${f(s.x)},${f(s.z)} r${f(s.r, 2)})` : `seg(${f(s.x1)},${f(s.z1)}→${f(s.x2)},${f(s.z2)})`);
      let tc = null; for (const c of traffic.cars) { const d = Math.hypot(c.x - v.x, c.z - v.z); if (!tc || d < tc.d) tc = { d, c }; }
      const S = PS1.S, st = view.stats || {};
      const lines = [
        '```',
        `GOLSITO DEBUG · ${new Date().toISOString()}`,
        `repro (car):    ${atLink}`,
        `repro (camera): ${camLink}`,
        `state: ${state}${sub ? ' / ' + sub : ''}`,
        `car: ${cfg.model} paint #${cfg.paint.toString(16).padStart(6, '0')} glow ${cfg.glow === null ? 'off' : '#' + cfg.glow.toString(16).padStart(6, '0')}`,
        `  pos ${f(v.x, 2)}, ${f(v.y, 2)}, ${f(v.z, 2)} · heading ${deg(v.heading)}° · ${f(Math.abs(v.vLong) * 3.6, 0)} km/h (vLong ${f(v.vLong, 2)}, vel ${f(v.vx, 2)},${f(v.vz, 2)}) · gear ${v.reverse ? 'R' : v.gear} · rpm ${f(v.rpm, 0)}`,
        `  air ${v.air} (${f(v.airT, 2)}s) vy ${f(v.vy, 2)} · ground ${f(ground, 2)} (car ${f(v.y - ground, 2)} above) · slope ${f(slopeAt(v.x, v.z) * 100, 1)}% · surface ${surface(v.x, v.z)} · yaw ${f(v.yaw, 2)} steer ${f(v.steer, 2)} slip ${f(v.slip, 2)}`,
        `where: ${hud.streetAt(v.x, v.z) || '-'} · district ${districtAt(v.x, v.z)} · nearest street ${ra.road ? ra.road.name + ' (' + ra.road.kind + ')' : '-'} edge ${f(ra.edge, 1)} m`,
        `  nearest junction ${near ? `${f(near.d, 1)} m @ ${f(near.n.x)},${f(near.n.z)} y ${f(near.n.y, 2)} [${near.n.members.map((m) => m.r.name).join(', ')}]${near.n.round ? ' (roundabout)' : ''}` : '-'}`,
        `  colliders within 6 m: ${shapes.length ? shapes.slice(0, 8).join(' ') + (shapes.length > 8 ? ` +${shapes.length - 8}` : '') : 'none'}`,
        `camera: ${free.on ? 'free' : chase.modeName} · pos ${f(camera.position.x, 1)}, ${f(camera.position.y, 1)}, ${f(camera.position.z, 1)} · yaw ${deg(cyaw)}° pitch ${deg(cpitch)}° · fov ${f(camera.fov, 0)}`,
        `render: ${f(1000 / Math.max(avg, 0.01), 0)} fps avg (${f(avg, 1)} ms, worst ${f(worst, 1)} ms) · ${st.calls ?? '?'} draw calls · ${st.tris ?? '?'} tris · internal ${view.w}×${view.h} · window ${innerWidth}×${innerHeight} @${devicePixelRatio}x`,
        `  look: lines ${S.lines} jitter ${S.jitter} affine ${S.affine} bloom ${S.bloom} bits ${S.bits} dither ${S.dither} fog ${S.fog} filter ${S.filter}`,
        `  gpu: ${gpu}`,
        `traffic: ${traffic.cars.length} cars · nearest ${tc ? `${f(tc.d, 1)} m on ${tc.c.turn ? 'a turn' : tc.c.r.name} v ${f(tc.c.v, 1)} wait ${f(tc.c.wait, 1)}` : '-'}`,
        `audio: ${audio.ctx ? audio.ctx.state : 'not started'} · radio "${radio.station.name}" · volume ${f(audio.volume, 2)} · stereo vol ${stereo.st.vol} eq ${stereo.st.eq} loud ${stereo.st.loud} mute ${stereo.st.mute} = ${fmtW(stereo.rating().watts, 3)} (${f(stereo.rating().db, 1)} dB, ${stereo.rating().kind})`,
        `build: head ${build.head} · cabin ${fmtW(pw.cabin)} · trunk ${build.trunk || 'none'} [subs ${fmtW(pw.subs)} amps ${fmtW(pw.amps)} elec ${fmtW(pw.elec)} → ${fmtW(pw.trunk)}${pw.limit ? ' held by ' + pw.limit : ''}] · max ${fmtW(pw.closed)} / open ${fmtW(pw.open)} · trunk ${trunk.open ? 'OPEN' : 'closed'} · grid ${build.grid.map((i) => i.id + '@' + i.x + ',' + i.y + (i.r ? 'r' : '')).join(' ') || '-'} · bag ${build.bag.join(',') || '-'}`,
        `crowds: ${crowds.groups.slice().sort((a, b) => a.dist - b.dist).slice(0, 2).map((g) => `${g.K.name} @${f(g.x)},${f(g.z)} ${f(g.dist, 0)} m need ${fmtW(g.need)} hear ${fmtW(g.heard, 3)} state ${g.state} hype ${f(g.hype, 1)}/${crowds.HYPE}`).join(' | ')} · cash $${hud.cash}`,
        `endgame: difficulty ${diff} · fans ${fans ? fans.size : '?'}/${crowds.groups.filter((g) => !g.special).length} · finale ${finale ? finale.phase + ' hold ' + f(finale.hold, 1) + (finale.phase === 'quake' ? ' q ' + f(finale.q, 1) : '') : '-'}`,
        `errors: ${errors.length ? '\n  ' + errors.join('\n  ') : 'none'}`,
        `ua: ${navigator.userAgent}`,
        '```',
      ];
      return lines.join('\n');
    },
  };
}

// small on-screen confirmation that works on every screen (HUD may be hidden)
export function flash(text, ok = true) {
  let el = document.getElementById('debug-flash');
  if (!el) { el = document.createElement('div'); el.id = 'debug-flash'; document.body.appendChild(el); }
  el.textContent = text; el.className = ok ? 'on' : 'on bad';
  clearTimeout(flash.t); flash.t = setTimeout(() => (el.className = ''), 2600);
}
