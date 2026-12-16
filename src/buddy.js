// Play buddies: pictures a family adds for its own home build (private/characters.json).
// The public build has none, and then every function here does nothing.
import { h, bounce } from './lib.js';
import { sayKo } from './sound.js';

/* global __SSK_BUDDIES__ */
export const BUDDIES = typeof __SSK_BUDDIES__ !== 'undefined' ? __SSK_BUDDIES__ : [];
const KEY = 'ssk.buddy';

export const hasBuddies = () => BUDDIES.length > 0;
export function currentBuddy() {
  if (!BUDDIES.length) return null;
  let id = null;
  try { id = localStorage.getItem(KEY); } catch { /* blocked */ }
  return BUDDIES.find((b) => b.id === id) || BUDDIES[0];
}
export function setBuddy(id) { try { localStorage.setItem(KEY, id); } catch { /* blocked */ } }

// "나비가", "곰돌이가" style subject form (이가 after a final consonant)
export function subject(name) {
  const c = name.charCodeAt(name.length - 1);
  const batchim = c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 !== 0;
  return name + (batchim ? '이가' : '가');
}

// small buddy that sits in a corner of an activity and hops when the child does well
export function buddyMini() {
  const b = currentBuddy();
  if (!b) return null;
  return h('img', { class: 'buddy-mini', src: b.img, alt: '', onclick: (e) => { bounce(e.currentTarget); sayKo(`${subject(b.name)} 응원해요!`); } });
}
export function buddyHop() {
  document.querySelectorAll('.buddy-mini, .buddy-home').forEach((el) => {
    el.classList.remove('hop'); void el.offsetWidth; el.classList.add('hop');
  });
}

const CHEERS = ['잘했대요!', '최고래요!', '멋지대요!', '대단하대요!'];
export const buddyCheer = (b) => `${subject(b.name)} ${CHEERS[Math.floor(Math.random() * CHEERS.length)]}`;
