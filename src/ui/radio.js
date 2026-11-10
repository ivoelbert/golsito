/* radio.js — the custom radio's window (SRC on the stereo). Your songs, in the order they play (wrapping around):
   add MP3s (or drop them on the window), drag a row to reorder, × removes one, click a song to play it. The game is paused
   while it's open; the music keeps going. */
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function openRadio({ stereo, onClose }) {
  const R = stereo.mp3;
  const el = document.createElement('div'); el.className = 'screen radioscreen';
  el.innerHTML = `
    <div class="card cradio">
      <header><div><div class="sh-name">Custom radio</div><div class="sh-tag">your own songs · in order · on repeat</div></div><div class="cr-now"></div></header>
      <div class="cr-list"></div>
      <p class="cr-note"></p>
      <footer>
        <button id="cr-add" class="primary">+ Add songs</button>
        <button id="cr-play">▶ Play</button>
        <button id="cr-fm">FM radio</button>
        <span class="cr-sp"></span>
        <button id="cr-close">Close <small>Esc</small></button>
      </footer>
    </div>`;
  document.getElementById('ui').appendChild(el);
  const q = (s) => el.querySelector(s), list = q('.cr-list');
  let drag = null;

  function render() {
    const on = stereo.st.src === 'MP3', n = R.tracks.length;
    q('.cr-now').innerHTML = on && R.track ? `<em>ON AIR</em> ${esc(R.track.name)}` : stereo.st.src === 'FM' ? '<em class="fm">FM</em> the radio is on' : '<em class="off">OFF</em> nothing playing';
    if (!n) list.innerHTML = '<div class="cr-empty"><b>No songs yet</b>Add MP3s, or drop them right here. They play in order and start over at the end.</div>';
    else list.innerHTML = R.tracks.map((t, i) => `
      <div class="cr-row ${on && i === R.cur ? 'on' : ''}" data-i="${i}" title="Click to play · drag to reorder">
        <span class="cr-grip">⋮⋮</span><span class="cr-n">${on && i === R.cur ? (R.playing ? '♪' : '…') : i + 1}</span>
        <span class="cr-name">${esc(t.name)}</span><span class="cr-bpm">${Math.round(t.bpm)} BPM</span><span class="cr-len">${mmss(t.duration || 0)}</span>
        <button class="cr-x" data-x="${i}" title="Remove">×</button>
      </div>`).join('');
    q('#cr-play').disabled = !n; q('#cr-play').textContent = on && R.playing ? '⏭ Next' : '▶ Play';
    q('.cr-note').textContent = R.saved ? '' : n ? 'This browser isn\'t letting the game save files: the list lasts until you reload.' : '';
  }
  // click a row: play it · × removes · drag (anywhere on the row) reorders
  list.addEventListener('pointerdown', (e) => {
    const row = e.target.closest('.cr-row'); if (!row || e.target.closest('button') || e.button !== 0) return;
    e.preventDefault(); drag = { row, from: +row.dataset.i, y: e.clientY, moved: false }; row.setPointerCapture(e.pointerId);
  });
  list.addEventListener('pointermove', (e) => {
    if (!drag) return; if (!drag.moved && Math.abs(e.clientY - drag.y) < 5) return;
    drag.moved = true; drag.row.classList.add('dragging');
    // move the row in the DOM to where the pointer is
    const rows = [...list.querySelectorAll('.cr-row')].filter((r) => r !== drag.row);
    const before = rows.find((r) => { const b = r.getBoundingClientRect(); return e.clientY < b.top + b.height / 2; });
    if (before) list.insertBefore(drag.row, before); else list.appendChild(drag.row);
  });
  const drop = () => {
    if (!drag) return; const d = drag; drag = null; d.row.classList.remove('dragging');
    if (!d.moved) { stereo.toMp3(d.from); return; }
    const to = [...list.querySelectorAll('.cr-row')].indexOf(d.row); R.move(d.from, to);
  };
  list.addEventListener('pointerup', drop); list.addEventListener('pointercancel', drop);
  list.addEventListener('click', (e) => { const x = e.target.closest('[data-x]'); if (x) R.remove(+x.dataset.x); });
  q('#cr-add').addEventListener('click', () => stereo.pick(false));
  q('#cr-play').addEventListener('click', () => { if (stereo.st.src === 'MP3' && R.playing) stereo.step(1); else stereo.toMp3(); });
  q('#cr-fm').addEventListener('click', () => stereo.preset(stereo.st.preset));
  q('#cr-close').addEventListener('click', onClose);
  const key = (e) => { if (e.code === 'Escape') { e.preventDefault(); onClose(); } };
  addEventListener('keydown', key);
  const prevOnChange = R.onChange; R.onChange = () => { prevOnChange(); render(); };
  R.ready0.then(render); render();
  setTimeout(() => q('#cr-add').focus({ preventScroll: true }), 30);
  let gone = false;
  return { el, destroy() { if (gone) return; gone = true; R.onChange = prevOnChange; removeEventListener('keydown', key); el.classList.add('out'); setTimeout(() => el.remove(), 250); } };
}
