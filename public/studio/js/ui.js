// The few interface pieces every screen shares.
import * as art from './art.js';
import { typeset } from './util.js';

export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const k in attrs || {}) {
    const v = attrs[k];
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k in el && typeof v !== 'string' && k !== 'list') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids); return el;
}
// Apostrophes get set the way a printer would. Not in a box he types in (it's his text), and not
// in a customer's review (it's theirs).
function add(el, kids) { const own = /^(TEXTAREA|BLOCKQUOTE|OPTION)$/.test(el.tagName); kids.flat(9).forEach((c) => { if (c !== null && c !== undefined && c !== false) el.append(c.nodeType ? c : own ? String(c) : typeset(String(c))); }); }

const P = {
  back: 'M15 5l-7 7 7 7', close: 'M6 6l12 12M18 6L6 18', play: 'M8 5.2v13.6L19 12z', pause: 'M8 5.5v13M16 5.5v13',
  sound: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 010 6M18 6.5a7.8 7.8 0 010 11', mute: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.8l4.6 4.6M20.6 9.8L16 14.4',
  share: 'M12 15V3.8M7.8 8L12 3.8 16.2 8M5 12.5v6.2c0 .7.6 1.3 1.3 1.3h11.4c.7 0 1.3-.6 1.3-1.3v-6.2', save: 'M12 4v11.2M7.8 11L12 15.2 16.2 11M5 19.5h14',
  camera: 'M4 8.5c0-.8.7-1.5 1.5-1.5h2.3l1.4-2.2h5.6L16.200 7h2.300c.8 0 1.500.7 1.500 1.500v8.500c0 .8-.7 1.500-1.500 1.500h-13c-.8 0-1.500-.7-1.500-1.500zM12 16a3.500 3.500 0 100-7 3.500 3.500 0 000 7z',
  photos: 'M7.500 4.500h10.500c.8 0 1.500.7 1.500 1.500v10.500M4.500 9c0-.8.7-1.500 1.500-1.500h8.500c.8 0 1.500.7 1.500 1.500v9c0 .8-.7 1.500-1.500 1.500h-8.500c-.8 0-1.500-.7-1.500-1.500zM4.800 17l3.400-3.600 2.600 2.600 1.700-1.600 3.300 3',
  plus: 'M12 5v14M5 12h14', trash: 'M5 7h14M9.500 7V4.800h5V7M7 7l.8 12.200h8.400L17 7M10.200 10.500v5.500M13.800 10.500v5.500', swap: 'M4 8.500h14M14.500 5l3.500 3.500-3.500 3.500M20 15.500H6M9.500 12L6 15.500 9.500 19',
  more: 'M12 5.500v.01M12 12v.01M12 18.500v.01', hand: 'M9 12.500V5.200a1.600 1.600 0 013.200 0v5.300l4.700 1c1.200.3 2 1.400 1.800 2.600l-.7 4c-.2 1.100-1.100 1.900-2.200 1.900h-4.300c-.7 0-1.400-.3-1.800-.9l-4-5.200c-.5-.7-.4-1.600.3-2.100.6-.5 1.500-.4 2 .1z',
  mic: 'M12 14.500a3 3 0 003-3v-5a3 3 0 00-6 0v5a3 3 0 003 3zM6.500 11.500a5.500 5.500 0 0011 0M12 17v3.500', check: 'M5 12.500l4.500 4.500L19 7.500', eye: 'M2.800 12S6 5.800 12 5.800 21.200 12 21.200 12 18 18.200 12 18.200 2.800 12 2.800 12zM12 14.800a2.800 2.800 0 100-5.600 2.800 2.800 0 000 5.600z', copy: 'M9 9h9.500v10.500H9zM5.500 15V4.500H15',
  frame: 'M7 3v14h14M3 7h14v14', tilt: 'M12 3v18M9 5.800H5.500c-.8 0-1.500.7-1.500 1.500v9.400c0 .8.7 1.500 1.500 1.500H9M15 5.800h3.500c.8 0 1.500.7 1.500 1.500v9.400c0 .8-.7 1.500-1.500 1.500H15', align: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M12 8.500v7M8.500 12h7', blur: 'M12 3.500s6 6.200 6 10.500a6 6 0 01-12 0c0-4.300 6-10.500 6-10.500z', flash: 'M13 3L6 13.500h5L10.500 21 18 10.500h-5z',
  flip: 'M4.500 12a7.500 7.500 0 0112.800-5.300L19.500 9M19.500 4.500V9H15M19.500 12a7.500 7.500 0 01-12.800 5.300L4.500 15M4.500 19.500V15H9', up: 'M7 14l5-5 5 5', down: 'M7 10l5 5 5-5', help: 'M9.300 9.300a2.800 2.800 0 115 1.700c-.9.9-2.300 1.300-2.300 2.900M12 17.200v.01', film: 'M5 5h14v14H5zM9 5v14M15 5v14M5 9.500h4M5 14.500h4M15 9.500h4M15 14.500h4',
};
export function icon(name, size = 24) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', P[name]);
  p.setAttribute('fill', name === 'play' ? 'currentColor' : 'none'); p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', name === 'more' ? 2.8 : 1.9); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
  s.append(p); return s;
}
export const btn = (label, onclick, { ic, kind = 'plain', aria, cls = '' } = {}) => h('button', { type: 'button', class: `btn ${kind} ${cls}`, onclick, 'aria-label': aria }, ic && icon(ic), label && h('span', null, label));
export const iconBtn = (ic, aria, onclick, cls = '') => h('button', { type: 'button', class: 'ib ' + cls, 'aria-label': aria, title: aria, onclick }, icon(ic));

// A strip of the same tape the reels use, as a picture element.
export function tape(text, size = 26, { color = 'blue', seed = 0, rot = 0, label = true } = {}) {
  const k = Math.min(3, window.devicePixelRatio || 1), src = art.tapeLabel(text, size, { color, seed, k: k }), c = document.createElement('canvas');
  c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0);
  c.style.width = src.width / k + 'px'; c.style.height = src.height / k + 'px'; c.style.margin = `${-src.pad / k}px`; if (rot) c.style.transform = `rotate(${rot}rad)`;
  c.className = 'tape'; if (label) { c.setAttribute('role', 'img'); c.setAttribute('aria-label', text); } else c.setAttribute('aria-hidden', 'true');
  return c;
}

/* ---- sheets: slide up from the bottom, close with Back ---------------------- */
const open = []; let own = 0;                              // `own`: Back presses made by close() itself
export function sheet({ title, body, cls = '', onclose, locked = false }) {
  const was = document.activeElement;
  const head = h('div', { class: 'sheet-head' }, h('h2', { id: 'st' + open.length }, title), locked ? null : iconBtn('close', 'Close', () => s.close()));
  const box = h('div', { class: 'sheet ' + cls, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'st' + open.length, tabindex: '-1' }, title ? head : null, h('div', { class: 'sheet-body' }, body));
  const wrap = h('div', { class: 'sheet-wrap', onclick: (e) => { if (e.target === wrap && !s.locked) s.close(); } }, box);
  const s = {
    // A locked one (it's busy) has no X; unlocking puts it there.
    el: box, body: box.querySelector('.sheet-body'), locked, unlock() { s.locked = false; if (!head.querySelector('.ib')) head.append(iconBtn('close', 'Close', () => s.close())); }, title: (t) => { box.querySelector('h2').textContent = t; },
    // Resolves once the browser has really stepped back, so going somewhere new right
    // after a sheet closes can't be undone by that step.
    close(fromBack) {
      const i = open.indexOf(s); if (i < 0) return Promise.resolve(); open.splice(i, 1); wrap.classList.add('gone'); setTimeout(() => wrap.remove(), 220);
      let back = Promise.resolve();
      if (!fromBack && history.state && history.state.sheet) { own++; back = new Promise((ok) => { const t = setTimeout(() => { own = 0; ok(); }, 600); window.addEventListener('popstate', () => { clearTimeout(t); ok(); }, { once: true }); }); history.back(); }
      if (was && was.focus && was.isConnected) was.focus({ preventScroll: true }); if (onclose) onclose(); return back;
    },
  };
  document.body.append(wrap); open.push(s); history.pushState({ sheet: open.length }, ''); box.focus({ preventScroll: true });
  return s;
}
// Back closes the top sheet. A locked one (mid-save) stays put.
window.addEventListener('popstate', () => { if (own) { own--; return; } const s = open[open.length - 1]; if (!s) return; if (s.locked) history.pushState({ sheet: open.length }, ''); else s.close(true); });
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open.length && !open[open.length - 1].locked) open[open.length - 1].close(); });
export const anySheet = () => open.length > 0;

let toastEl, toastT;
export function toast(msg, { act, onact, ms = 3800 } = {}) {
  if (toastEl) toastEl.remove(); clearTimeout(toastT);
  toastEl = h('div', { class: 'toast' + (document.querySelector('.washer') ? ' up' : ''), role: 'status' }, h('span', null, msg), act ? h('button', { type: 'button', onclick: () => { toastEl.remove(); toastEl = null; onact(); } }, act) : null);
  document.body.append(toastEl); toastT = setTimeout(() => { if (toastEl) toastEl.remove(); toastEl = null; }, act ? Math.max(ms, 6000) : ms);
}
export const buzz = (p) => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* no motor */ } };
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// The phone's keyboard. `root` gets the class "typing" while it covers a text box in there.
// Android's Back button closes the keyboard but leaves the box focused, so focus alone would
// keep the buttons hidden with nothing to tap: this watches how much screen is left instead.
export function keyboard(root, after) {
  const vv = window.visualViewport; let up = false; if (!vv) return () => {};
  const look = () => {
    const box = document.activeElement, text = root.contains(box) && /^(INPUT|TEXTAREA)$/.test(box.tagName) && !/range|checkbox/.test(box.type), now = text && innerHeight - vv.height * vv.scale > 120;
    if (now === up) return; up = now; root.classList.toggle('typing', up); if (!up && text) box.blur(); if (after) after(); if (up) box.scrollIntoView({ block: 'center' });
  };
  const soon = () => setTimeout(look); vv.addEventListener('resize', look); root.addEventListener('focusin', soon); root.addEventListener('focusout', soon);
  return () => vv.removeEventListener('resize', look);
}
