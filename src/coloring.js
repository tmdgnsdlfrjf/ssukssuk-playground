// Tap-to-fill coloring on the line art taken from the worksheets.
import { h, loadImage, store } from './lib.js';
import { sfx } from './sound.js';

export const PALETTE = [
  '#ff5a5f', '#ff9f43', '#ffd93d', '#8ee26b', '#2fbf71', '#5ac8fa', '#3b7dff',
  '#a26bff', '#ff8fc7', '#a0673f', '#ffd2b0', '#9aa0a6', '#3a3a3a', '#ffffff',
];

export async function createColoring({ src, saveKey }) {
  const img = await loadImage(src);
  const s = Math.min(1.6, Math.max(1, 1000 / Math.max(img.width, img.height)));
  const W = Math.round(img.width * s), H = Math.round(img.height * s);

  const fill = h('canvas', { class: 'color-fill', width: W, height: H });
  const line = h('canvas', { class: 'color-line', width: W, height: H });
  const box = h('div', { class: 'color-box' }, fill, line);
  const wrap = h('div', { class: 'color-wrap' }, box);

  const lctx = line.getContext('2d', { willReadFrequently: true });
  lctx.drawImage(img, 0, 0, W, H);
  const la = lctx.getImageData(0, 0, W, H).data;

  // --- regions: connected areas not blocked by lines ---
  const N = W * H;
  const wall = new Uint8Array(N);
  for (let i = 0; i < N; i++) wall[i] = la[i * 4 + 3] > 110 ? 1 : 0;
  const label = new Int32Array(N).fill(-1);
  let count = 0;
  const stack = new Int32Array(N);
  for (let start = 0; start < N; start++) {
    if (wall[start] || label[start] !== -1) continue;
    let sp = 0; stack[sp++] = start; label[start] = count;
    while (sp) {
      const p = stack[--sp];
      const x = p % W;
      if (x > 0) { const q = p - 1; if (!wall[q] && label[q] === -1) { label[q] = count; stack[sp++] = q; } }
      if (x < W - 1) { const q = p + 1; if (!wall[q] && label[q] === -1) { label[q] = count; stack[sp++] = q; } }
      if (p >= W) { const q = p - W; if (!wall[q] && label[q] === -1) { label[q] = count; stack[sp++] = q; } }
      if (p < N - W) { const q = p + W; if (!wall[q] && label[q] === -1) { label[q] = count; stack[sp++] = q; } }
    }
    count++;
  }
  // line pixels take the colour of a neighbouring region so no white halo shows under anti-aliased edges
  const owner = new Int32Array(N).fill(-1);
  for (let pass = 0; pass < 3; pass++) {
    for (let p = 0; p < N; p++) {
      if (label[p] !== -1 || owner[p] !== -1) continue;
      const x = p % W;
      const nb = [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p >= W ? p - W : -1, p < N - W ? p + W : -1];
      for (const q of nb) {
        if (q < 0) continue;
        const l = label[q] !== -1 ? label[q] : (pass > 0 ? owner[q] : -1);
        if (l !== -1) { owner[p] = l; break; }
      }
    }
  }
  // pixel lists per region
  const sizes = new Int32Array(count);
  const own = (p) => (label[p] !== -1 ? label[p] : owner[p]);
  for (let p = 0; p < N; p++) { const l = own(p); if (l !== -1) sizes[l]++; }
  const offs = new Int32Array(count + 1);
  for (let i = 0; i < count; i++) offs[i + 1] = offs[i] + sizes[i];
  const pix = new Int32Array(offs[count]);
  const cur = offs.slice(0, count);
  for (let p = 0; p < N; p++) { const l = own(p); if (l !== -1) pix[cur[l]++] = p; }

  const fctx = fill.getContext('2d');
  const fimg = fctx.createImageData(W, H);
  const fd = fimg.data;
  for (let i = 0; i < N * 4; i++) fd[i] = 255;
  const colors = {}; // region -> palette index
  const history = [];

  const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  function paint(region, ci) {
    const [r, g, b] = ci == null ? [255, 255, 255] : hex(PALETTE[ci]);
    for (let k = offs[region]; k < offs[region + 1]; k++) {
      const o = pix[k] * 4; fd[o] = r; fd[o + 1] = g; fd[o + 2] = b;
    }
    if (ci == null || ci === PALETTE.length - 1) delete colors[region]; else colors[region] = ci;
  }
  const flush = () => fctx.putImageData(fimg, 0, 0);

  const saved = saveKey && store.getColors(saveKey);
  if (saved) for (const [rg, ci] of Object.entries(saved)) if (+rg < count) paint(+rg, ci);
  flush();

  let current = 0;
  const persist = () => saveKey && store.setColors(saveKey, { ...colors });

  line.addEventListener('pointerdown', (e) => {
    const r = line.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * W);
    const y = Math.floor(((e.clientY - r.top) / r.height) * H);
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    let p = y * W + x;
    let region = label[p];
    if (region === -1) {
      // tapped on a line: look around for the nearest region
      for (let d = 1; d < 8 && region === -1; d++) {
        for (const q of [p - d, p + d, p - d * W, p + d * W]) if (q >= 0 && q < N && label[q] !== -1) { region = label[q]; break; }
      }
      if (region === -1) return;
    }
    const prev = colors[region] ?? null;
    if (prev === current) return;
    history.push([region, prev]);
    if (history.length > 60) history.shift();
    paint(region, current);
    flush();
    persist();
    sfx.fill();
  });

  // keep the picture as large as possible inside the available space
  const ro = new ResizeObserver(() => {
    const r = wrap.getBoundingClientRect();
    const k = Math.min(r.width / W, r.height / H);
    box.style.width = Math.floor(W * k) + 'px';
    box.style.height = Math.floor(H * k) + 'px';
  });
  ro.observe(wrap);

  return {
    el: wrap,
    setColor: (i) => { current = i; },
    undo() {
      const last = history.pop();
      if (!last) return;
      paint(last[0], last[1]); flush(); persist(); sfx.tap();
    },
    reset() {
      for (const rg of Object.keys(colors)) paint(+rg, null);
      history.length = 0; flush(); persist(); sfx.tap();
    },
    coloredCount: () => Object.keys(colors).length,
    // small picture of the child's own work, kept as a sticker
    snapshot(size = 160) {
      const k = size / Math.max(W, H);
      const c = document.createElement('canvas');
      c.width = Math.round(W * k); c.height = Math.round(H * k);
      const x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      x.drawImage(fill, 0, 0, c.width, c.height);
      x.drawImage(line, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.75);
    },
    destroy: () => ro.disconnect(),
  };
}
