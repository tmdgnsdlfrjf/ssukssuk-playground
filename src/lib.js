// Small DOM + storage helpers shared by every screen.

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') {
      for (const [sk, sv] of Object.entries(v)) {
        if (sk.startsWith('--')) el.style.setProperty(sk, String(sv));
        else el.style[sk] = sv;
      }
    }
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export const go = (hash) => { location.hash = hash; };

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export const shuffle = (arr) => {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

export function bounce(el) {
  el.classList.remove('bounce');
  void el.offsetWidth;
  el.classList.add('bounce');
}

export function shake(el) {
  el.classList.remove('shake');
  void el.offsetWidth;
  el.classList.add('shake');
}

// ---- progress & stickers (kept only on this device) ----
const KEY = 'ssk.v1';
const state = (() => {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
})();
state.done ||= {};
state.stickers ||= {};
state.colors ||= {};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage full or blocked */ } };

export const store = {
  isDone: (key) => !!state.done[key],
  anyDone: (prefix) => Object.keys(state.done).some((k) => k.startsWith(prefix)),
  markDone(key, sticker) {
    const isNew = !state.stickers[key];
    state.done[key] = Date.now();
    if (sticker && !(state.stickers[key] && state.stickers[key].buddy)) state.stickers[key] = sticker;
    save();
    return isNew;
  },
  stickers: () => Object.values(state.stickers).sort((a, b) => (a.t || 0) - (b.t || 0)),
  stickerCount: () => Object.keys(state.stickers).length,
  getColors: (key) => state.colors[key] || null,
  setColors(key, map) { state.colors[key] = map; save(); },
};
