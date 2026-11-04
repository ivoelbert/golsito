/* input.js — keyboard state. Ignores keys while typing in a text field. */
const held = new Set(), hits = new Set();
const GAME_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);
const typing = (e) => e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA');

export const Input = {
  init() {
    addEventListener('keydown', (e) => {
      if (typing(e)) return;
      if (!held.has(e.code)) hits.add(e.code);
      held.add(e.code);
      if (GAME_KEYS.has(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => held.delete(e.code));
    addEventListener('blur', () => held.clear());
  },
  down: (...codes) => codes.some((c) => held.has(c)),
  hit: (...codes) => codes.some((c) => hits.has(c)),
  endFrame() { hits.clear(); },
  consume(...codes) { codes.forEach((c) => hits.delete(c)); },
  drive() {
    return {
      throttle: Input.down('KeyW', 'ArrowUp') ? 1 : 0,
      brake: Input.down('KeyS', 'ArrowDown') ? 1 : 0,
      steer: (Input.down('KeyA', 'ArrowLeft') ? 1 : 0) - (Input.down('KeyD', 'ArrowRight') ? 1 : 0),
      handbrake: Input.down('Space'),
    };
  },
};
