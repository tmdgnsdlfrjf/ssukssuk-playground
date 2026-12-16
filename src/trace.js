// Finger tracing: the child paints over a big hollow letter until most of it is covered.
import { h } from './lib.js';
import { sfx } from './sound.js';
import STROKES from './strokes.json';

const INK = ['#ff6b9d', '#4d96ff', '#2fbf71', '#ff9f43', '#a26bff'];

export function createTracer({ glyphs, font, onGlyphDone, onAllDone, onStroke }) {
  const wrap = h('div', { class: 'trace-wrap' });
  const guide = h('canvas', { class: 'trace-guide' });
  const ink = h('canvas', { class: 'trace-ink' });
  const arrows = h('canvas', { class: 'trace-arrows' });
  const hint = h('canvas', { class: 'trace-hint' });
  const dots = h('div', { class: 'trace-dots' });
  wrap.append(guide, ink, arrows, hint);

  let idx = 0;
  let W = 0, H = 0, dpr = 1;
  let fontPx = 100, gx = 0, gy = 0, brush = 20;
  const LOW = 4; // low-resolution factor for the coverage check
  let maskLo, maskLoose, inkLo; // offscreen canvases
  let drawing = false, last = null, locked = false;
  let color = INK[0];

  const gctx = guide.getContext('2d');
  const ictx = ink.getContext('2d');
  const actx = arrows.getContext('2d');
  const hctx = hint.getContext('2d');
  // stroke-order guide: paths in screen px for the current glyph, and which one to write next
  let paths = [], cur = 0, badgeR = 12;
  let anim = 0, animStart = 0;
  const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function fontSpec(px) { return `${px}px ${font}`; }

  function measure(ctx, g) {
    ctx.font = fontSpec(100);
    const m = ctx.measureText(g);
    return {
      left: m.actualBoundingBoxLeft, right: m.actualBoundingBoxRight,
      asc: m.actualBoundingBoxAscent, desc: m.actualBoundingBoxDescent,
    };
  }

  function layout() {
    const r = wrap.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    for (const c of [guide, arrows, ink, hint]) {
      c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
      c.style.width = W + 'px'; c.style.height = H + 'px';
    }
    drawGuide();
  }

  function drawGuide() {
    const g = glyphs[idx];
    color = INK[idx % INK.length];
    const m = measure(gctx, g);
    const bw = m.left + m.right, bh = m.asc + m.desc;
    const k = Math.min((W * 0.78) / bw, (H * 0.76) / bh);
    fontPx = 100 * k;
    gx = W / 2 - ((m.right - m.left) / 2) * k;
    gy = H / 2 + ((m.asc - m.desc) / 2) * k;
    brush = Math.max(14, fontPx * 0.115);

    const c = gctx;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    // worksheet-style guide lines
    c.save();
    c.strokeStyle = '#e6dcff'; c.lineWidth = 2; c.setLineDash([10, 10]);
    for (const y of [gy - m.asc * k, gy - (m.asc * k) / 2, gy]) {
      c.beginPath(); c.moveTo(12, y); c.lineTo(W - 12, y); c.stroke();
    }
    c.restore();
    c.font = fontSpec(fontPx);
    c.textBaseline = 'alphabetic';
    c.textAlign = 'left';
    c.fillStyle = '#f3edff';
    c.fillText(g, gx, gy);
    c.lineJoin = 'round';
    c.strokeStyle = '#a58ae0'; c.lineWidth = Math.max(3, fontPx * 0.012);
    c.setLineDash([Math.max(8, fontPx * 0.04), Math.max(6, fontPx * 0.03)]);
    c.strokeText(g, gx, gy);
    c.setLineDash([]);

    // low-res masks for checking coverage
    const lw = Math.ceil(W / LOW), lh = Math.ceil(H / LOW);
    maskLo = new OffscreenCanvasLike(lw, lh);
    maskLoose = new OffscreenCanvasLike(lw, lh);
    inkLo = new OffscreenCanvasLike(lw, lh);
    for (const [cv, extra] of [[maskLo, 0], [maskLoose, brush * 1.1]]) {
      const x = cv.ctx;
      x.font = fontSpec(fontPx / LOW);
      x.fillStyle = '#000';
      x.fillText(g, gx / LOW, gy / LOW);
      if (extra) { x.lineJoin = 'round'; x.lineWidth = extra / LOW; x.strokeStyle = '#000'; x.strokeText(g, gx / LOW, gy / LOW); }
    }
    buildPaths(g);
    clearInk();
    renderDots();
  }

  // ---------- stroke-order arrows ----------
  function buildPaths(g) {
    paths = [];
    gctx.font = fontSpec(fontPx);
    for (let i = 0; i < g.length; i++) {
      const off = i ? gctx.measureText(g.slice(0, i)).width : 0;
      for (const st of STROKES[g[i]] || []) {
        const pts = st.map(([x, y]) => ({ x: gx + off + x * fontPx, y: gy + y * fontPx }));
        const lens = [0];
        for (let j = 1; j < pts.length; j++) lens.push(lens[j - 1] + Math.hypot(pts[j].x - pts[j - 1].x, pts[j].y - pts[j - 1].y));
        paths.push({ pts, lens, len: lens[lens.length - 1] });
      }
    }
    badgeR = Math.max(11, Math.min(22, fontPx * 0.045));
    cur = 0;
    drawArrows();
    restartHint();
  }

  function pointAt(p, d) {
    const { pts, lens } = p;
    if (pts.length === 1 || d <= 0) return pts[0];
    if (d >= p.len) return pts[pts.length - 1];
    let j = 1;
    while (lens[j] < d) j++;
    const t = (d - lens[j - 1]) / (lens[j] - lens[j - 1] || 1);
    return { x: pts[j - 1].x + (pts[j].x - pts[j - 1].x) * t, y: pts[j - 1].y + (pts[j].y - pts[j - 1].y) * t };
  }

  function drawPath(c, p, color, width, dashed) {
    const { pts } = p;
    c.save();
    c.strokeStyle = color; c.fillStyle = color; c.lineWidth = width; c.lineCap = 'round'; c.lineJoin = 'round';
    if (pts.length > 1) {
      const head = Math.max(10, width * 3.2);
      const tip = pts[pts.length - 1];
      const back = pointAt(p, p.len - head * 1.2);
      const a = Math.atan2(tip.y - back.y, tip.x - back.x);
      // line up to the arrow head
      c.setLineDash(dashed ? [width * 2.2, width * 2] : []);
      c.beginPath();
      const stop = p.len - head * 0.8;
      c.moveTo(pts[0].x, pts[0].y);
      for (let j = 1; j < pts.length && p.lens[j] < stop; j++) c.lineTo(pts[j].x, pts[j].y);
      const e = pointAt(p, stop); c.lineTo(e.x, e.y);
      c.stroke();
      c.setLineDash([]);
      c.beginPath();
      c.moveTo(tip.x, tip.y);
      c.lineTo(tip.x - head * Math.cos(a - 0.45), tip.y - head * Math.sin(a - 0.45));
      c.lineTo(tip.x - head * Math.cos(a + 0.45), tip.y - head * Math.sin(a + 0.45));
      c.closePath(); c.fill();
    }
    c.restore();
  }

  // where the number sits: just behind the start, so two strokes starting together don't overlap
  function badgePos(p) {
    const s = p.pts[0];
    if (p.pts.length === 1) return { x: s.x, y: s.y - badgeR * 1.9 };
    const q = pointAt(p, Math.min(p.len, badgeR * 2));
    const a = Math.atan2(q.y - s.y, q.x - s.x);
    return { x: s.x - Math.cos(a) * badgeR * 1.35, y: s.y - Math.sin(a) * badgeR * 1.35 };
  }

  function drawBadge(c, p, n, color, big) {
    const b = badgePos(p), r = badgeR * (big ? 1.15 : 0.9);
    c.save();
    c.fillStyle = color; c.strokeStyle = '#fff'; c.lineWidth = Math.max(2, r * 0.18);
    c.beginPath(); c.arc(b.x, b.y, r, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = '#fff'; c.font = `${Math.round(r * 1.25)}px Fredoka, sans-serif`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(String(n), b.x, b.y + r * 0.06);
    c.restore();
  }

  function drawArrows() {
    const c = actx;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    const thin = Math.max(2.5, fontPx * 0.011), thick = Math.max(4, fontPx * 0.02);
    paths.forEach((p, i) => {
      if (i < cur) return; // already written
      const now = i === cur;
      if (p.pts.length === 1) {
        c.save(); c.strokeStyle = now ? '#ff7a3d' : '#b9aee0'; c.lineWidth = now ? thick : thin;
        c.setLineDash([thin * 1.5, thin * 1.5]);
        c.beginPath(); c.arc(p.pts[0].x, p.pts[0].y, Math.max(8, fontPx * 0.05), 0, Math.PI * 2); c.stroke(); c.restore();
      } else drawPath(c, p, now ? '#ff7a3d' : '#b9aee0', now ? thick : thin, true);
    });
    // numbers on top of every line
    for (let i = paths.length - 1; i > cur; i--) drawBadge(c, paths[i], i + 1, '#b9aee0', false);
    if (cur < paths.length) drawBadge(c, paths[cur], cur + 1, '#ff7a3d', true);
  }

  // a little dot that runs along the stroke to write next, showing the direction
  function restartHint() {
    cancelAnimationFrame(anim);
    hctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    hctx.clearRect(0, 0, W, H);
    if (still || locked || cur >= paths.length) return;
    animStart = performance.now();
    anim = requestAnimationFrame(tickHint);
  }

  function tickHint(now) {
    const c = hctx, p = paths[cur];
    c.clearRect(0, 0, W, H);
    if (!p || locked) return;
    if (!drawing) {
      const run = Math.max(700, Math.min(1800, p.len * 4));
      const t = (now - animStart) % (run + 900);
      const r = Math.max(9, fontPx * 0.04);
      if (t <= run) {
        const e = t / run, k = e < 0.5 ? 2 * e * e : 1 - Math.pow(-2 * e + 2, 2) / 2;
        const q = p.pts.length === 1 ? p.pts[0] : pointAt(p, p.len * k);
        c.fillStyle = 'rgba(255,122,61,0.25)';
        c.beginPath(); c.arc(q.x, q.y, r * 1.9, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#ff7a3d'; c.strokeStyle = '#fff'; c.lineWidth = 3;
        c.beginPath(); c.arc(q.x, q.y, r, 0, Math.PI * 2); c.fill(); c.stroke();
      }
    }
    anim = requestAnimationFrame(tickHint);
  }

  // has the child's ink gone along this stroke?
  function strokeCovered(p) {
    const k = inkLo.ctx.getImageData(0, 0, inkLo.w, inkLo.h).data;
    const at = (q) => {
      const x = Math.round(q.x / LOW), y = Math.round(q.y / LOW);
      if (x < 0 || y < 0 || x >= inkLo.w || y >= inkLo.h) return false;
      return k[(y * inkLo.w + x) * 4 + 3] > 60;
    };
    if (p.pts.length === 1) return at(p.pts[0]);
    const step = Math.max(4, brush * 0.4);
    let n = 0, hit = 0;
    for (let d = 0; d <= p.len; d += step) { n++; if (at(pointAt(p, d))) hit++; }
    return hit / Math.max(1, n) >= 0.75;
  }

  function advanceStrokes() {
    const before = cur;
    while (cur < paths.length && strokeCovered(paths[cur])) cur++;
    if (cur !== before) {
      drawArrows();
      restartHint();
      if (cur < paths.length) { sfx.tap(); onStroke && onStroke(cur); }
    }
  }

  function clearInk() {
    ictx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ictx.clearRect(0, 0, W, H);
    if (inkLo) inkLo.ctx.clearRect(0, 0, inkLo.w, inkLo.h);
    if (cur) { cur = 0; drawArrows(); restartHint(); }
  }

  function renderDots() {
    dots.replaceChildren(
      ...glyphs.map((g, i) => h('span', { class: 'dot' + (i < idx ? ' done' : i === idx ? ' now' : '') }, g)),
    );
  }

  function stroke(a, b) {
    for (const [x, w, s] of [[ictx, brush, 1], [inkLo.ctx, brush / LOW, 1 / LOW]]) {
      x.strokeStyle = color; x.lineCap = 'round'; x.lineJoin = 'round'; x.lineWidth = w;
      x.beginPath(); x.moveTo(a.x * s, a.y * s); x.lineTo(b.x * s, b.y * s); x.stroke();
    }
  }

  function pos(e) {
    const r = ink.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  // followedAll: every stroke has been gone along, so a thinner line is enough
  function check(followedAll) {
    const n = maskLo.w * maskLo.h;
    const m = maskLo.ctx.getImageData(0, 0, maskLo.w, maskLo.h).data;
    const ml = maskLoose.ctx.getImageData(0, 0, maskLo.w, maskLo.h).data;
    const k = inkLo.ctx.getImageData(0, 0, maskLo.w, maskLo.h).data;
    let glyph = 0, covered = 0, inkAll = 0, outside = 0;
    for (let i = 3; i < n * 4; i += 4) {
      const inG = m[i] > 100, inLoose = ml[i] > 60, inked = k[i] > 60;
      if (inG) { glyph++; if (inked) covered++; }
      if (inked) { inkAll++; if (!inLoose) outside++; }
    }
    const cov = covered / Math.max(1, glyph);
    const out = outside / Math.max(1, inkAll);
    return cov >= (followedAll ? 0.45 : 0.7) && out <= 0.35;
  }

  function finishGlyph() {
    locked = true;
    cur = paths.length; drawArrows(); restartHint();
    wrap.classList.add('glow');
    const isLast = idx === glyphs.length - 1;
    onGlyphDone && onGlyphDone(glyphs[idx], idx, isLast);
    setTimeout(() => {
      wrap.classList.remove('glow');
      if (isLast) { onAllDone && onAllDone(); }
      else { idx++; drawGuide(); locked = false; }
    }, 1200);
  }

  ink.addEventListener('pointerdown', (e) => {
    if (locked) return;
    ink.setPointerCapture(e.pointerId);
    drawing = true; last = pos(e);
    stroke(last, { x: last.x + 0.1, y: last.y + 0.1 });
  });
  ink.addEventListener('pointermove', (e) => {
    if (!drawing || locked) return;
    const p = pos(e); stroke(last, p); last = p;
  });
  const up = () => {
    if (!drawing) return;
    drawing = false;
    if (locked) return;
    advanceStrokes();
    if (check(paths.length > 0 && cur >= paths.length)) finishGlyph();
  };
  ink.addEventListener('pointerup', up);
  ink.addEventListener('pointercancel', up);

  const ro = new ResizeObserver(() => layout());
  ro.observe(wrap);

  wrap._debug = () => ({ maskLo, LOW, paths, cur });
  return {
    el: wrap,
    dots,
    clear: () => { if (!locked) { clearInk(); sfx.tap(); } },
    restart: () => { idx = 0; locked = false; drawGuide(); },
    destroy: () => { ro.disconnect(); cancelAnimationFrame(anim); },
  };
}

// A canvas that is never attached to the page (works everywhere, unlike OffscreenCanvas getImageData quirks).
function OffscreenCanvasLike(w, hgt) {
  const c = document.createElement('canvas');
  c.width = w; c.height = hgt;
  this.w = w; this.h = hgt;
  this.ctx = c.getContext('2d', { willReadFrequently: true });
}
