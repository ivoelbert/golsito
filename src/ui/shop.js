/* shop.js — inside a shop: the shelf (what they sell) and your trunk (the grid editor). Also used from the pause menu
   with no shop (trunk only). The game is paused while this is open. */
import { PARTS, SHOPS, canBuy, power, nextGoal, statLine, owned } from '../game/parts.js';
import { fmtW, money } from '../game/loud.js';
import { trunkEditor } from './trunk.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function openShop({ shopId, build, getCash, onBuy, onSell, onChange, onClose, tab = 'buy' }) {
  const S = shopId ? SHOPS[shopId] : null, color = S ? S.color : '#ff4fa3';
  const el = document.createElement('div'); el.className = 'screen shopscreen'; el.style.setProperty('--shop', color);
  el.innerHTML = `
    <div class="shop">
      <header>
        <div><div class="sh-name">${S ? esc(S.name) : 'Your trunk'}</div><div class="sh-tag">${S ? esc(S.tag) : 'Rearrange, rotate, sell'}</div></div>
        <div class="sh-cash"></div>
      </header>
      ${S ? `<p class="sh-hello">“${esc(S.hello)}”</p>` : ''}
      ${S ? '<nav><button data-tab="buy">Shelf</button><button data-tab="trunk">Your trunk</button></nav>' : ''}
      <div class="sh-body"></div>
      <footer><div class="sh-info"><div class="sh-power"></div><div class="sh-next"></div></div><button class="primary" id="sh-close">Back to the street <small>Esc</small></button></footer>
      <div class="sh-toast"></div>
    </div>`;
  document.getElementById('ui').appendChild(el);
  const q = (s) => el.querySelector(s), body = q('.sh-body');
  let editor = null, toastT = null;
  const toast = (t, bad) => { const x = q('.sh-toast'); x.textContent = t; x.className = 'sh-toast on' + (bad ? ' bad' : ''); clearTimeout(toastT); toastT = setTimeout(() => (x.className = 'sh-toast'), 2200); };

  function info() {
    q('.sh-cash').textContent = money(getCash());
    const pw = power(build), ng = nextGoal(build);
    q('.sh-power').innerHTML = `Your system: <b>${fmtW(pw.closed)}</b>${pw.hasTrunk ? ` · trunk open <b>${fmtW(pw.open)}</b>` : ''}`;
    q('.sh-next').innerHTML = !ng ? 'You own the loudest car in the city.' : ng.fix ? 'Next up: <b>fit it all in the trunk</b> (2× 21" subs + 2× 40 kW amps, the generator feeds them)'
      : `Next up: <b>${ng.again ? 'a 2nd ' : ''}${esc(ng.p.short)}</b> · ${money(ng.p.price)} at <span style="color:${ng.shop.color}">${esc(ng.shop.name)}</span>`;
  }
  function shelf() {
    const ids = Object.keys(PARTS).filter((id) => PARTS[id].shop === shopId && PARTS[id].price > 0);
    body.innerHTML = `<div class="sh-items">${ids.map((id) => {
      const p = PARTS[id], c = canBuy(build, id, getCash()), n = owned(build, id);
      const label = c.ok ? (c.tradeIn ? `Buy · trade-in −${money(c.tradeIn)}` : 'Buy') : c.why;
      return `<div class="item ${c.ok ? '' : c.short ? 'poor' : 'locked'} ${n ? 'own' : ''}">
        <div class="it-top"><b>${esc(p.name)}</b><span class="price">${money(p.price)}</span></div>
        <div class="it-stat">${statLine(p)}${n && p.slot === 'grid' ? ` · you have ${n}` : ''}</div>
        <p>${esc(p.blurb)}</p>
        <button data-buy="${id}" ${c.ok ? '' : 'disabled'}>${esc(label)}</button>
      </div>`;
    }).join('')}</div>`;
    body.querySelectorAll('[data-buy]').forEach((b) => b.addEventListener('click', () => { const r = onBuy(b.dataset.buy); toast(r.msg, !r.ok); shelf(); info(); }));
  }
  function show(t) {
    tab = t; editor?.destroy(); editor = null;
    el.querySelectorAll('nav button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
    if (t === 'buy' && S) shelf();
    else { body.innerHTML = ''; editor = trunkEditor(body, build, { onChange: () => { onChange(); info(); }, onSell: (amt, id) => { onSell(amt, id); toast(`Sold ${PARTS[id].short} for ${money(amt)}`); info(); } }); }
  }
  el.querySelectorAll('nav button').forEach((b) => b.addEventListener('click', () => show(b.dataset.tab)));
  const close = () => onClose();
  q('#sh-close').addEventListener('click', close);
  const key = (e) => { if (e.code === 'Escape' && !document.querySelector('.te-ghost')) { e.preventDefault(); close(); } };
  addEventListener('keydown', key);
  show(S ? tab : 'trunk'); info();
  setTimeout(() => q('#sh-close').focus({ preventScroll: true }), 30);
  let gone = false;
  return {
    el, refresh() { show(tab); info(); },
    destroy() { if (gone) return; gone = true; editor?.destroy(); removeEventListener('keydown', key); el.classList.add('out'); setTimeout(() => el.remove(), 250); },
  };
}
