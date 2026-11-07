/* shop.js — inside a shop: the shelf (what they sell) and your trunk (the grid editor). Also used from the pause menu
   with no shop (trunk only). The game is paused while this is open. */
import { PARTS, SHOPS, canBuy, power, nextGoal, statLine, owned } from '../game/parts.js';
import { fmtW, money } from '../game/loud.js';
import { trunkEditor, chip } from './trunk.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// the shelf, in groups: the general stuff on top, then subs, amps, and what feeds them
const GROUPS = [['gear', 'Upgrades', ''], ['subs', 'Subwoofers', 'take the power · go in the trunk'], ['amps', 'Amplifiers', 'push it into the subs · go in the trunk'], ['elec', 'Batteries & caps', 'feed the amps · go in the trunk']];
const groupOf = (p) => (p.slot !== 'grid' ? 'gear' : p.kind === 'sub' ? 'subs' : p.kind === 'amp' ? 'amps' : 'elec');
// what a shop sells and how (arc 1's catalog by default; arc 2 passes its own, without a trunk grid)
const CAT1 = { PARTS, SHOPS, canBuy, nextGoal, statLine, owned, groups: GROUPS, groupOf, trunk: true,
  info: (b) => { const pw = power(b); return `Your system: <b>${fmtW(pw.closed)}</b>${pw.hasTrunk ? ` · trunk open <b>${fmtW(pw.open)}</b>` : ''}`; } };

export function openShop({ shopId, build, getCash, onBuy, onSell, onChange, onClose, tab = 'buy', cat = CAT1 }) {
  const { PARTS, SHOPS, canBuy, nextGoal, statLine, owned } = cat;
  const S = shopId ? SHOPS[shopId] : null, color = S ? S.color : '#ff4fa3';
  const el = document.createElement('div'); el.className = 'screen shopscreen'; el.style.setProperty('--shop', color);
  el.innerHTML = `
    <div class="shop">
      <header>
        <div><div class="sh-name">${S ? esc(S.name) : 'Your trunk'}</div><div class="sh-tag">${S ? esc(S.tag) : 'Rearrange, rotate, sell'}</div></div>
        ${S && cat.trunk ? '<nav><button data-tab="buy">Shelf</button><button data-tab="trunk">Your trunk</button></nav>' : ''}
      </header>
      ${S ? `<p class="sh-hello">“${esc(S.hello)}”</p>` : '<p class="sh-hello"></p>'}
      <div class="sh-body"></div>
      <footer><div class="sh-info"><div class="sh-power"></div></div><button class="primary" id="sh-close">Back to the street <small>Esc</small></button></footer>
      <div class="sh-toast"></div>
    </div>`;
  document.getElementById('ui').appendChild(el); document.body.classList.add('shopping'); // the HUD's cash + NEXT line stay visible on top
  // make room for that HUD block: the shop sits right under it
  const roomForHud = () => { const r = document.querySelector('#hud .tr')?.getBoundingClientRect(); if (r) el.style.setProperty('--hud-top', Math.round(r.bottom + 10) + 'px'); };
  roomForHud(); addEventListener('resize', roomForHud);
  const q = (s) => el.querySelector(s), body = q('.sh-body');
  let editor = null, toastT = null;
  const fresh = []; // parts bought this visit, still in the bag (marked NEW)
  const toast = (t, bad) => { const x = q('.sh-toast'); x.textContent = t; x.className = 'sh-toast on' + (bad ? ' bad' : ''); clearTimeout(toastT); toastT = setTimeout(() => (x.className = 'sh-toast'), 2200); };

  function info() {
    roomForHud(); // (the NEXT line may have changed length)
    q('.sh-power').innerHTML = cat.info(build);
  }
  function shelf() {
    const ids = Object.keys(PARTS).filter((id) => PARTS[id].shop === shopId && PARTS[id].price > 0), ng = nextGoal(build), next = ng && !ng.fix ? ng.id : null;
    const card = (id) => {
      const p = PARTS[id], c = canBuy(build, id, getCash()), n = owned(build, id);
      const label = c.ok ? (c.tradeIn ? `Buy · trade-in −${money(c.tradeIn)}` : 'Buy') : c.why;
      return `<div class="item ${c.ok ? '' : c.short ? 'poor' : 'locked'} ${n ? 'own' : ''} ${id === next ? 'next' : ''}">
        ${id === next ? '<span class="it-next">NEXT</span>' : ''}
        <div class="it-top"><b>${esc(p.name)}</b><span class="price">${money(p.price)}</span></div>
        <div class="it-stat">${p.slot === 'grid' ? `${chip(id)} ${p.w}×${p.h} slots` : statLine(p)}${n && p.slot === 'grid' ? ` · you have ${n}` : ''}</div>
        <p>${esc(p.blurb)}</p>
        <button data-buy="${id}" ${c.ok ? '' : 'disabled'}>${esc(label)}</button>
      </div>`;
    };
    body.innerHTML = cat.groups.map(([g, title, sub]) => {
      const mine = ids.filter((id) => cat.groupOf(PARTS[id]) === g); if (!mine.length) return '';
      return `<h4 class="sh-group ${g}">${title}${sub ? ` <small>${sub}</small>` : ''}</h4><div class="sh-items">${mine.map(card).join('')}</div>`;
    }).join('');
    body.querySelectorAll('[data-buy]').forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.buy, r = onBuy(id); toast(r.msg, !r.ok);
      if (r.ok && PARTS[id].slot === 'grid') { fresh.unshift(id); show('trunk'); } else shelf(); // a trunk part: go fit it in
      info();
    }));
  }
  function show(t) {
    tab = t; editor?.destroy(); editor = null;
    el.querySelectorAll('nav button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
    if (t === 'buy' && S) shelf();
    else { body.innerHTML = ''; editor = trunkEditor(body, build, { fresh, onChange: () => { onChange(); info(); }, onSell: (amt, id) => { onSell(amt, id); toast(`Sold ${PARTS[id].short} for ${money(amt)}`); info(); } }); }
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
    destroy() { if (gone) return; gone = true; editor?.destroy(); removeEventListener('keydown', key); removeEventListener('resize', roomForHud); document.body.classList.remove('shopping'); el.classList.add('out'); setTimeout(() => el.remove(), 250); },
  };
}
