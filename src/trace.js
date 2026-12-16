// Finger tracing: the child paints over a big hollow letter until most of it is covered.
import { h } from './lib.js';
import { sfx } from './sound.js';

const INK = ['#ff6b9d', '#4d96ff', '#2fbf71', '#ff9f43', '#a26bff'];

export function createTracer({ glyphs, font, onGlyphDone, onAllDone }) {
  const wrap = h('div', { class: 'trace-wrap' });
  const guide = h('canvas', { class: 'trace-guide' });
  const ink = h('canvas', { class: 'trace-ink' });
  const dots = h('div', { class: 'trace-dots' });
  wrap.append(guide, ink);

  let idx = 0;
  let W = 0, H = 0, dpr = 1;
  let fontPx = 100, gx = 0, gy = 0, brush = 20;
  const LOW = 4; // low-resolution factor for the coverage check
  let maskLo, maskLoose, inkLo; // offscreen canvases
  let drawing = false, last = null, locked = false;
  let color = INK[0];

  const gctx = guide.getContext('2d');
  const ictx = ink.getContext('2d');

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
    for (const c of [guide, ink]) {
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
    clearInk();
    renderDots();
  }

  function clearInk() {
    ictx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ictx.clearRect(0, 0, W, H);
    if (inkLo) inkLo.ctx.clearRect(0, 0, inkLo.w, inkLo.h);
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

  function check() {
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
    return cov >= 0.7 && out <= 0.35;
  }

  function finishGlyph() {
    locked = true;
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
    if (!locked && check()) finishGlyph();
  };
  ink.addEventListener('pointerup', up);
  ink.addEventListener('pointercancel', up);

  const ro = new ResizeObserver(() => layout());
  ro.observe(wrap);

  wrap._debug = () => ({ maskLo, LOW });
  return {
    el: wrap,
    dots,
    clear: () => { if (!locked) { clearInk(); sfx.tap(); } },
    restart: () => { idx = 0; locked = false; drawGuide(); },
    destroy: () => ro.disconnect(),
  };
}

// A canvas that is never attached to the page (works everywhere, unlike OffscreenCanvas getImageData quirks).
function OffscreenCanvasLike(w, hgt) {
  const c = document.createElement('canvas');
  c.width = w; c.height = hgt;
  this.w = w; this.h = hgt;
  this.ctx = c.getContext('2d', { willReadFrequently: true });
}
