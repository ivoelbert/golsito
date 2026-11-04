/* profile.js — the player's save (name, plate, car, settings) in localStorage. */
const KEY = 'golsito.profile.v1';
export function loadProfile() { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } }
export function saveProfile(p) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* private mode: play without saving */ } }
// Mercosur-style plate (AB 123 CD) seeded from the driver's name.
export function plateFrom(name) {
  const L = 'ABCDEFGHJKLMNPRSTUVWXYZ', rl = () => L[Math.floor(Math.random() * L.length)];
  const letters = (name || '').normalize('NFD').replace(/[^A-Za-z]/g, '').toUpperCase();
  const a = (letters.slice(0, 2) + rl() + rl()).slice(0, 2), b = (letters.slice(-2).length === 2 && letters.length > 3 ? letters.slice(-2) : rl() + rl());
  const n = String(Math.floor(100 + Math.random() * 900));
  return `${a} ${n} ${b}`;
}
