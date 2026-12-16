import { h } from './lib.js';
import { sayKo, sfx } from './sound.js';
import { currentBuddy, buddyCheer, buddyHop } from './buddy.js';

const PRAISE = ['참 잘했어요!', '최고예요!', '멋져요!', '우와, 대단해요!', '정말 잘했어요!'];

function confetti(layer, n = 28) {
  const colors = ['#ff6b9d', '#ffd93d', '#6bcB77', '#4d96ff', '#b794f6', '#ff9f43'];
  for (let i = 0; i < n; i++) {
    const s = h('span', { class: 'confetti' }, Math.random() < 0.5 ? '★' : '●');
    s.style.left = Math.random() * 100 + '%';
    s.style.color = colors[i % colors.length];
    s.style.fontSize = 14 + Math.random() * 26 + 'px';
    s.style.animationDelay = Math.random() * 0.6 + 's';
    s.style.animationDuration = 1.6 + Math.random() * 1.4 + 's';
    layer.append(s);
  }
}

// Quick sparkle for a small success in the middle of an activity.
export function miniCheer(text = '잘했어요!') {
  sfx.good();
  sayKo(text);
  buddyHop();
  const el = h('div', { class: 'mini-cheer' }, h('span', {}, '⭐'), text);
  document.body.append(el);
  setTimeout(() => el.remove(), 1300);
}

// Full-screen celebration with the sticker the child just earned.
export function celebrate({ sticker, isNew, onAgain, onNext, nextLabel = '다음' }) {
  const praise = PRAISE[Math.floor(Math.random() * PRAISE.length)];
  sfx.win();
  const buddy = currentBuddy();
  const said = buddy ? buddyCheer(buddy) : praise;
  const got = sticker && sticker.buddy ? `${sticker.word} 스티커를 받았어요!` : '스티커를 받았어요!';
  setTimeout(() => sayKo(isNew ? `${said} ${got}` : said), 350);
  const layer = h('div', { class: 'confetti-layer' });
  confetti(layer);
  const close = () => overlay.remove();
  const overlay = h(
    'div',
    { class: 'celebrate' },
    layer,
    h(
      'div',
      { class: 'celebrate-card' },
      buddy ? h('img', { class: 'buddy-cheer', src: buddy.img, alt: '' }) : null,
      h('div', { class: 'celebrate-title' }, praise),
      sticker ? h('div', { class: 'sticker-pop' }, h('img', { src: sticker.img, alt: '' })) : h('div', { class: 'big-star' }, '⭐'),
      isNew ? h('div', { class: 'celebrate-sub' }, '스티커를 받았어요!') : null,
      h(
        'div',
        { class: 'celebrate-btns' },
        onAgain ? h('button', { class: 'btn btn-soft', onclick: () => { close(); onAgain(); } }, '🔁 한 번 더') : null,
        onNext ? h('button', { class: 'btn btn-main', onclick: () => { close(); onNext(); } }, `${nextLabel} ▶`) : null,
      ),
    ),
  );
  // ignore taps for a moment so a child still drawing doesn't press a button by accident
  overlay.querySelectorAll('button').forEach((b) => { b.disabled = true; setTimeout(() => { b.disabled = false; }, 900); });
  document.body.append(overlay);
  return close;
}
