/* arc.js — which part of the story is playing: 1 = the neon coast at night (the sound system), 2 = the sunny coast (lowriders).
   Decided once at load, before any world module reads its plan: ?arc=2 (dev) or the saved profile. */
const q = new URLSearchParams(location.search).get('arc');
let saved = null;
try { saved = JSON.parse(localStorage.getItem('golsito.profile.v1') || 'null')?.arc ?? null; } catch { /* no storage */ }
export const ARC = q ? +q === 2 ? 2 : 1 : saved === 2 ? 2 : 1;
