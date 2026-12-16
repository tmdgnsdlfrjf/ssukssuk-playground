import './style.css';
import data from './data.json';
import { h, go, store, bounce, shake, shuffle } from './lib.js';
import { speak, sayKo, sayEn, sfx } from './sound.js';
import { createTracer } from './trace.js';
import { createColoring, PALETTE } from './coloring.js';
import { celebrate, miniCheer } from './celebrate.js';
import { BUDDIES, hasBuddies, currentBuddy, setBuddy, subject, buddyMini, buddyHop } from './buddy.js';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';

const app = document.getElementById('app');
let cleanup = [];

const SECTIONS = {
  en: { title: '영어 놀이', color: 'yellow', items: data.en },
  ko: { title: '한글 놀이', color: 'pink', items: data.ko },
  num: { title: '숫자 놀이', color: 'blue', items: data.num },
};
const allWordPics = [...data.en.flatMap((l) => l.words), ...data.ko.flatMap((l) => l.words)];
// cute things to count for each number (taken from the worksheets' pictures)
const COUNT_PICS = ['en/a0', 'ko/14-1', 'en/b0', 'ko/06-0', 'en/s1', 'en/c1', 'en/m2', 'en/f0', 'en/s2', 'en/h2',
  'en/d1', 'en/c0', 'en/b2', 'en/f2', 'en/o0', 'en/g0', 'en/k0', 'en/l1', 'en/c2', 'en/r0'].map((p) => `assets/${p}.webp`);
const ACT = {
  trace: { icon: '✏️', label: '따라 쓰기' },
  color: { icon: '🎨', label: '색칠하기' },
  count: { icon: '👆', label: '세어 보기' },
  find: { icon: '🔍', label: '찾아 보기' },
};

// ---------- shared pieces ----------
function topbar(title, back, theme) {
  return h(
    'header',
    { class: `topbar theme-${theme || 'purple'}` },
    back ? h('button', { class: 'round-btn', 'aria-label': '뒤로', onclick: () => { sfx.tap(); go(back); } }, '⬅') : h('span', { class: 'round-gap' }),
    h('div', { class: 'topbar-title' }, title),
    h('button', { class: 'round-btn', 'aria-label': '처음으로', onclick: () => { sfx.tap(); go('#/'); } }, '🏠'),
  );
}

function screen(cls, ...children) {
  return h('div', { class: `screen ${cls}` }, ...children);
}

const itemOf = (sec, id) => SECTIONS[sec].items.find((it) => String(it.id ?? it.n) === String(id));
const itemId = (it) => String(it.id ?? it.n);
const glyphLabel = (sec, it) => (sec === 'en' ? `${it.upper}${it.lower}` : sec === 'ko' ? it.char : String(it.n));
function sayItem(sec, it) {
  if (sec === 'en') sayEn(it.upper);
  else if (sec === 'ko') sayKo(it.name);
  else sayKo(`${it.native}, ${it.n}`);
}
function sayWord(sec, w) { sec === 'en' ? sayEn(w) : sayKo(w); }
function neighbour(sec, it, d) {
  const items = SECTIONS[sec].items;
  const i = items.indexOf(it) + d;
  return items[i] ? itemId(items[i]) : null;
}
function stickerFor(sec, it, act, wi = 0) {
  if (hasBuddies() && act !== 'color') {
    const have = new Set(store.stickers().map((s) => s.buddy).filter(Boolean));
    const left = BUDDIES.filter((b) => !have.has(b.id));
    if (left.length) {
      const b = left[Math.floor(Math.random() * left.length)];
      return { img: b.img, word: b.name, lang: 'ko', buddy: b.id, t: Date.now() };
    }
  }
  if (sec === 'num') {
    const w = allWordPics[(it.n * 7 + Object.keys(ACT).indexOf(act) * 13) % allWordPics.length];
    return { img: w.img, word: w.w, lang: /[a-z]/i.test(w.w) ? 'en' : 'ko', t: Date.now() };
  }
  const list = act === 'color' ? it.colors : it.words;
  const w = it.words[wi % it.words.length] || it.words[0];
  return { img: w.img, word: (list[wi] || w).w, lang: sec, t: Date.now() };
}

// ---------- screens ----------
function home() {
  const card = (sec, big, label, pic, say) =>
    h('button', {
      class: `home-card theme-${SECTIONS[sec].color}`,
      onclick: (e) => { sfx.pop(); bounce(e.currentTarget); sayKo(say); setTimeout(() => go(`#/${sec}`), 250); },
    },
    h('img', { src: pic, alt: '', class: 'home-pic' }),
    h('div', { class: 'home-big' }, big),
    h('div', { class: 'home-label' }, label));

  const b = currentBuddy();
  return screen('home',
    h('div', { class: 'home-title' }, h('span', {}, '쑥쑥'), ' 놀이터',
      b ? h('button', { class: 'buddy-home-btn', 'aria-label': '친구 고르기', onclick: () => { sfx.pop(); go('#/buddy'); } },
        h('img', { class: 'buddy-home', src: b.img, alt: '' })) : null),
    h('div', { class: 'home-cards' },
      card('en', 'ABC', '영어', data.en[0].words[0].img, '영어 놀이'),
      card('ko', '가나다', '한글', data.ko[0].words[0].img, '한글 놀이'),
      card('num', '123', '숫자', data.en[3].words[1].img, '숫자 놀이'),
    ),
    h('button', { class: 'sticker-btn', onclick: () => { sfx.tap(); go('#/stickers'); } },
      '⭐ 내 스티커 ', h('b', {}, store.stickerCount()), '개'),
  );
}

function grid(sec) {
  const S = SECTIONS[sec];
  const tile = (it) => {
    const id = itemId(it);
    return h('button', {
      class: `tile theme-${S.color}`,
      onclick: (e) => { sfx.tap(); bounce(e.currentTarget); sayItem(sec, it); setTimeout(() => go(`#/${sec}/${id}`), 200); },
    },
    store.anyDone(`${sec}:${id}:`) ? h('span', { class: 'tile-star' }, '⭐') : null,
    h('span', { class: `tile-glyph ${sec === 'ko' ? 'ko' : ''}` }, glyphLabel(sec, it)),
    sec !== 'num' && it.words[0] ? h('img', { class: 'tile-pic', src: it.words[0].img, alt: '' }) : null);
  };
  let body;
  if (sec === 'ko') {
    const group = (kind, name) => [h('h2', { class: 'group-title' }, name), h('div', { class: 'tiles' }, S.items.filter((i) => i.kind === kind).map(tile))];
    body = [group('consonant', '자음'), group('double', '쌍자음'), group('vowel', '모음')];
  } else {
    body = h('div', { class: 'tiles' }, S.items.map(tile));
  }
  return screen('grid', topbar(S.title, '#/', S.color), h('main', { class: 'scroll' }, body));
}

function detail(sec, it) {
  const S = SECTIONS[sec];
  const id = itemId(it);
  const prev = neighbour(sec, it, -1), next = neighbour(sec, it, 1);
  const acts = sec === 'num' ? ['trace', 'count', 'find'] : ['trace', 'color'];
  const hero = h('button', { class: `hero theme-${S.color}`, onclick: (e) => { bounce(e.currentTarget); sayItem(sec, it); } },
    sec === 'num' ? h('img', { class: 'num-banner', src: it.banner, alt: '' }) : null,
    h('span', { class: `hero-glyph ${sec}` }, glyphLabel(sec, it)),
    sec === 'ko' ? h('span', { class: 'hero-name' }, it.name) : null,
    sec === 'num' ? h('span', { class: 'hero-name' }, `${it.native} · ${it.sino} · ${it.eng}`) : null,
  );
  const words = sec === 'num'
    ? h('div', { class: 'count-preview' }, Array.from({ length: it.n }, () => h('img', { src: COUNT_PICS[it.n - 1], alt: '' })))
    : h('div', { class: 'words' }, it.words.map((w) =>
      h('button', { class: 'word-card', onclick: (e) => { bounce(e.currentTarget); sfx.tap(); sayWord(sec, w.w); } },
        h('img', { src: w.img, alt: '' }), h('span', {}, w.w))));
  return screen(`detail detail-${sec}`,
    topbar(sec === 'en' ? `${it.upper} ${it.lower}` : sec === 'ko' ? `${it.char} ${it.name}` : `숫자 ${it.n}`, `#/${sec}`, S.color),
    h('main', { class: 'detail-main' },
      h('section', { class: 'detail-left' }, hero, words),
      h('section', { class: 'detail-right' },
        h('div', { class: 'acts' }, acts.map((a) =>
          h('button', { class: `act-btn act-${a}`, onclick: () => { sfx.pop(); go(`#/${sec}/${id}/${a}`); } },
            store.isDone(`${sec}:${id}:${a}`) ? h('span', { class: 'act-star' }, '⭐') : null,
            h('span', { class: 'act-icon' }, ACT[a].icon), h('span', {}, ACT[a].label)))),
        h('div', { class: 'pager' },
          prev ? h('button', { class: 'btn btn-soft', onclick: () => go(`#/${sec}/${prev}`) }, '◀ 앞') : h('span'),
          next ? h('button', { class: 'btn btn-soft', onclick: () => go(`#/${sec}/${next}`) }, '다음 ▶') : h('span'),
        ),
      ),
    ),
  );
}

function traceScreen(sec, it) {
  const id = itemId(it);
  const glyphs = sec === 'en' ? [it.upper, it.lower] : sec === 'ko' ? [it.char] : [String(it.n)];
  const font = sec === 'ko' ? 'Jua' : 'Fredoka';
  const key = `${sec}:${id}:trace`;
  const back = `#/${sec}/${id}`;
  const tracer = createTracer({
    glyphs, font,
    onStroke: () => buddyHop(),
    onGlyphDone: (g, i, isLast) => {
      if (sec === 'en') sayEn(g === g.toUpperCase() ? `big ${g}` : `small ${g}`);
      else sayItem(sec, it);
      if (!isLast) setTimeout(() => miniCheer('잘했어요! 다음 글자!'), 600);
    },
    onAllDone: () => {
      const st = stickerFor(sec, it, 'trace');
      const isNew = store.markDone(key, st);
      const nx = neighbour(sec, it, 1);
      celebrate({
        sticker: st, isNew,
        onAgain: () => tracer.restart(),
        onNext: () => go(nx ? `#/${sec}/${nx}/trace` : back),
      });
    },
  });
  cleanup.push(() => tracer.destroy());
  setTimeout(() => sayKo(sec === 'num' ? `숫자 ${it.n}을 손가락으로 따라 써 보세요` : `${sec === 'ko' ? it.name : it.upper}를 손가락으로 따라 써 보세요`), 300);
  return screen(`activity trace-screen theme-bg-${SECTIONS[sec].color}`,
    topbar('✏️ 따라 쓰기', back, SECTIONS[sec].color),
    h('main', { class: 'act-main' }, tracer.el),
    h('footer', { class: 'act-foot' }, buddyMini(), tracer.dots,
      h('button', { class: 'btn btn-soft', onclick: () => tracer.clear() }, '🧽 지우기')),
  );
}

function colorPick(sec, it) {
  const id = itemId(it);
  setTimeout(() => sayKo('무엇을 색칠할까요?'), 250);
  return screen('grid',
    topbar('🎨 색칠하기', `#/${sec}/${id}`, SECTIONS[sec].color),
    h('main', { class: 'scroll' },
      h('div', { class: 'pick' }, it.colors.map((c, i) =>
        h('button', { class: 'pick-card', onclick: () => { sfx.pop(); sayWord(sec, c.w); go(`#/${sec}/${id}/color/${i}`); } },
          store.isDone(`${sec}:${id}:color:${i}`) ? h('span', { class: 'act-star' }, '⭐') : null,
          h('img', { src: c.img, alt: '' }), h('span', {}, c.w))))));
}

function colorScreen(sec, it, ci) {
  const id = itemId(it);
  const c = it.colors[ci];
  const back = `#/${sec}/${id}/color`;
  const holder = h('main', { class: 'act-main color-main' }, h('div', { class: 'loading' }, '🎨'));
  const palette = h('div', { class: 'palette' });
  let col;
  PALETTE.forEach((p, i) => {
    const b = h('button', { class: 'swatch' + (i === 0 ? ' on' : '') + (i === PALETTE.length - 1 ? ' eraser' : ''), style: { background: p }, 'aria-label': i === PALETTE.length - 1 ? '지우개' : '색' },
      i === PALETTE.length - 1 ? '🧽' : '');
    b.onclick = () => { palette.querySelectorAll('.swatch').forEach((s) => s.classList.remove('on')); b.classList.add('on'); col && col.setColor(i); sfx.tap(); };
    palette.append(b);
  });
  const finish = () => {
    if (!col) return;
    if (col.coloredCount() < 2) { shake(holder); sayKo('조금 더 색칠해 볼까요?'); return; }
    const st = { ...stickerFor(sec, it, 'color', ci), word: c.w };
    try { st.img = col.snapshot(); st.mine = true; } catch { /* keep the worksheet picture */ }
    const isNew = store.markDone(`${sec}:${id}:color:${ci}`, st);
    store.markDone(`${sec}:${id}:color`);
    const nextI = (ci + 1) % it.colors.length;
    celebrate({ sticker: st, isNew, onNext: () => go(`#/${sec}/${id}/color/${nextI}`), nextLabel: '다른 그림' });
  };
  createColoring({ src: c.img, saveKey: `${sec}:${id}:${ci}` }).then((cc) => {
    col = cc;
    cleanup.push(() => cc.destroy());
    holder.replaceChildren(cc.el);
  });
  setTimeout(() => (sec === 'en' ? (sayEn(c.w), setTimeout(() => sayKo('색칠해 볼까요?'), 1100)) : sayKo(`${c.w}를 색칠해 볼까요?`)), 300);
  return screen(`activity color-screen theme-bg-${SECTIONS[sec].color}`,
    topbar(`🎨 ${c.w}`, back, SECTIONS[sec].color),
    h('div', { class: 'color-body' }, holder,
      h('aside', { class: 'color-tools' }, palette,
        h('div', { class: 'tool-row' },
          h('button', { class: 'btn btn-soft', onclick: () => col && col.undo() }, '↩ 되돌리기'),
          h('button', { class: 'btn btn-main', onclick: finish }, '✅ 다 했어요')))),
  );
}

function countScreen(it) {
  const n = it.n;
  const pic = COUNT_PICS[n - 1];
  let counted = 0;
  const aspect = window.innerWidth / Math.max(1, window.innerHeight * 0.68);
  const cols = Math.max(1, Math.min(n, Math.round(Math.sqrt(n * aspect)) || 1));
  const rows = Math.ceil(n / cols);
  const field = h('div', { class: 'count-field', style: { '--cols': cols, '--rows': rows } });
  const status = h('div', { class: 'count-status' }, '하나씩 눌러서 세어 보세요');
  const choices = h('div', { class: 'choices hidden' });
  const NATIVE = data.num.map((x) => x.native);
  for (let i = 0; i < n; i++) {
    const b = h('button', { class: 'count-item', style: { '--r': `${(Math.random() * 16 - 8).toFixed(1)}deg` } }, h('img', { src: pic, alt: '' }));
    b.onclick = () => {
      if (b.classList.contains('counted')) { shake(b); return; }
      counted++;
      b.classList.add('counted');
      b.append(h('span', { class: 'count-badge' }, counted));
      sfx.pop();
      sayKo(NATIVE[counted - 1]);
      status.textContent = `${counted}`;
      if (counted === n) {
        setTimeout(() => {
          sayKo(`모두 ${n}개! 몇 개였는지 골라 보세요`);
          status.textContent = '몇 개였나요?';
          const cands = [n - 1, n + 1, n + 2, n - 2].filter((x) => x >= 1 && x <= 20);
          const opts = [n, ...shuffle(cands).slice(0, 2)];
          choices.replaceChildren(...shuffle(opts).map((o) => h('button', {
            class: 'choice',
            onclick: (e) => {
              if (o === n) {
                const st = stickerFor('num', it, 'count');
                const isNew = store.markDone(`num:${n}:count`, st);
                celebrate({ sticker: st, isNew, onAgain: () => render(), onNext: () => go(`#/num/${n}/find`), nextLabel: '찾기 놀이' });
              } else { sfx.wrong(); shake(e.currentTarget); sayKo('다시 세어 볼까요?'); }
            },
          }, o)));
          choices.classList.remove('hidden');
        }, 700);
      }
    };
    field.append(b);
  }
  setTimeout(() => sayKo('하나씩 눌러서 세어 보세요'), 300);
  return screen('activity count-screen theme-bg-blue',
    topbar(`👆 ${n} 세어 보기`, `#/num/${n}`, 'blue'),
    h('main', { class: 'act-main count-main' }, field),
    h('footer', { class: 'act-foot' }, buddyMini(), status, choices));
}

function findScreen(it) {
  const n = it.n;
  const targets = n <= 10 ? 4 : 3;
  const total = 12;
  const near = [n - 1, n + 1, n + 10, n - 10, Number(String(n).split('').reverse().join('')), n + 2, n - 2]
    .filter((x) => x >= 1 && x <= 20 && x !== n);
  const pool = [...new Set([...near, ...Array.from({ length: 20 }, (_, i) => i + 1).filter((x) => x !== n)])];
  const others = shuffle(pool.slice(0, 6).concat(shuffle(pool.slice(6)))).slice(0, total - targets);
  const nums = shuffle([...Array(targets).fill(n), ...others]);
  const colors = ['#ff8fb8', '#ffd84d', '#7ed3ff', '#9be38a', '#c6a6ff', '#ffb36b'];
  let found = 0;
  const left = h('b', {}, targets);
  const status = h('div', { class: 'count-status' }, `${n}을 모두 찾아요! 남은 개수 `, left);
  const field = h('div', { class: 'find-field' }, nums.map((v, i) => {
    const b = h('button', { class: 'balloon', style: { '--c': colors[i % colors.length], '--d': `${(i % 4) * 0.4}s` } }, h('span', {}, v));
    b.onclick = () => {
      if (b.classList.contains('found')) return;
      if (v === n) {
        b.classList.add('found');
        found++; left.textContent = targets - found;
        sfx.pop(); sayKo(found === targets ? '다 찾았어요!' : `${found}개 찾았어요`);
        if (found === targets) {
          setTimeout(() => {
            const st = stickerFor('num', it, 'find');
            const isNew = store.markDone(`num:${n}:find`, st);
            const nx = n < 20 ? n + 1 : null;
            celebrate({ sticker: st, isNew, onAgain: () => render(), onNext: () => go(nx ? `#/num/${nx}` : '#/num'), nextLabel: nx ? `숫자 ${nx}` : '숫자 목록' });
          }, 600);
        }
      } else { sfx.wrong(); shake(b); sayKo(`이건 ${v}이에요`); }
    };
    return b;
  }));
  setTimeout(() => sayKo(`숫자 ${n}을 모두 찾아 보세요`), 300);
  return screen('activity find-screen theme-bg-blue',
    topbar(`🔍 ${n} 찾기`, `#/num/${n}`, 'blue'),
    h('main', { class: 'act-main' }, field),
    h('footer', { class: 'act-foot' }, buddyMini(), status));
}

function stickers() {
  const list = store.stickers();
  const have = new Set(list.map((s) => s.buddy).filter(Boolean));
  const friends = hasBuddies()
    ? h('section', { class: 'friend-dex' },
      h('p', { class: 'sticker-count' }, `친구 ${have.size} / ${BUDDIES.length}`),
      h('div', { class: 'friend-row' }, BUDDIES.map((b) => have.has(b.id)
        ? h('button', { class: 'friend got', onclick: (e) => { bounce(e.currentTarget); sayKo(b.name); } }, h('img', { src: b.img, alt: '' }))
        : h('div', { class: 'friend' }, h('img', { src: b.img, alt: '' })))))
    : null;
  return screen('grid',
    topbar('⭐ 내 스티커', '#/', 'purple'),
    h('main', { class: 'scroll' }, friends,
      list.length
        ? [h('p', { class: 'sticker-count' }, `스티커 ${list.length}개를 모았어요!`),
          h('div', { class: 'sticker-book' }, list.map((s) =>
            h('button', { class: s.mine ? 'sticker mine' : 'sticker', onclick: (e) => { bounce(e.currentTarget); speak(s.word, s.lang === 'en' ? 'en-US' : 'ko-KR'); } },
              h('img', { src: s.img, alt: s.word }))))]
        : h('div', { class: 'empty' }, h('div', { class: 'big-star' }, '⭐'), '놀이를 끝내면 스티커를 받아요!')));
}

function buddyPick() {
  const cur = currentBuddy();
  return screen('grid',
    topbar('💛 친구 고르기', '#/', 'purple'),
    h('main', { class: 'scroll' },
      h('div', { class: 'buddy-pick' }, BUDDIES.map((b) =>
        h('button', {
          class: 'buddy-card' + (cur && cur.id === b.id ? ' on' : ''),
          onclick: (e) => {
            setBuddy(b.id); sfx.good(); bounce(e.currentTarget);
            sayKo(`${subject(b.name)} 같이 놀재요!`);
            document.querySelectorAll('.buddy-card').forEach((c) => c.classList.toggle('on', c === e.currentTarget));
            setTimeout(() => go('#/'), 1100);
          },
        }, h('img', { src: b.img, alt: '' }))))));
}

// ---------- router ----------
function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const [sec, id, act, sub] = parts;
  if (!sec) return home();
  if (sec === 'stickers') return stickers();
  if (sec === 'buddy' && hasBuddies()) return buddyPick();
  if (!SECTIONS[sec]) return home();
  if (!id) return grid(sec);
  const it = itemOf(sec, id);
  if (!it) return grid(sec);
  if (!act) return detail(sec, it);
  if (act === 'trace') return traceScreen(sec, it);
  if (act === 'color' && sec !== 'num') return sub == null ? colorPick(sec, it) : colorScreen(sec, it, Math.min(+sub || 0, it.colors.length - 1));
  if (act === 'count' && sec === 'num') return countScreen(it);
  if (act === 'find' && sec === 'num') return findScreen(it);
  return detail(sec, it);
}

function render() {
  cleanup.forEach((f) => f());
  cleanup = [];
  document.querySelectorAll('.celebrate, .mini-cheer').forEach((e) => e.remove());
  app.replaceChildren(route());
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', render);
document.addEventListener('contextmenu', (e) => e.preventDefault());
const fontsReady = document.fonts
  ? Promise.all([document.fonts.load('40px Fredoka'), document.fonts.load('40px Jua', '가')]).catch(() => {})
  : Promise.resolve();
Promise.race([fontsReady, new Promise((r) => setTimeout(r, 2500))]).then(render);

if (Capacitor.isNativePlatform()) {
  App.addListener('backButton', () => {
    const open = document.querySelector('.celebrate');
    if (open) { open.remove(); return; }
    if (!location.hash || location.hash === '#/' || location.hash === '#') App.exitApp();
    else history.back();
  });
} else if (import.meta.env.PROD) {
  import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true })).catch(() => {});
}
