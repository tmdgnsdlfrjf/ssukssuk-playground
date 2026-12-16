"""Build src/strokes.json: stroke-order paths that follow each character's centre line.

Needs Pillow, numpy, scipy and scikit-image. Run: python3 tools/build_strokes.py [preview.png]
Points are in font-size units from the pen origin on the baseline (x right, y down), so the
app can place them on any fillText() at any size.
"""
import heapq, json, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from skimage.morphology import skeletonize
from scipy.ndimage import uniform_filter1d

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
from stroke_spec import EN, KO, FONT  # noqa: E402

S = 400  # render size in px
OX, OY = S // 2, S * 3 // 2  # pen origin


def render(ch, font):
    f = ImageFont.truetype(os.path.join(ROOT, 'fonts-src', font), S)
    im = Image.new('L', (S * 2, S * 2), 0)
    ImageDraw.Draw(im).text((OX, OY), ch, font=f, fill=255, anchor='ls')
    a = np.array(im) > 127
    ys, xs = np.nonzero(a)
    return a, (xs.min(), ys.min(), xs.max(), ys.max())


def path_on(sk, a, b):
    """Shortest 8-connected path on skeleton pixels from a to b (row, col)."""
    H, W = sk.shape
    dist = {a: 0.0}; prev = {}; pq = [(0.0, a)]
    while pq:
        d, p = heapq.heappop(pq)
        if p == b: break
        if d > dist.get(p, 1e18): continue
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if not dx and not dy: continue
                q = (p[0] + dy, p[1] + dx)
                if 0 <= q[0] < H and 0 <= q[1] < W and sk[q]:
                    nd = d + (1.4142 if dx and dy else 1.0)
                    if nd < dist.get(q, 1e18):
                        dist[q] = nd; prev[q] = p; heapq.heappush(pq, (nd, q))
    if b not in dist: raise ValueError('no path')
    out = [b]
    while out[-1] != a: out.append(prev[out[-1]])
    return out[::-1]


def simplify(pts, eps):
    if len(pts) < 3: return pts
    a, b = np.array(pts[0]), np.array(pts[-1])
    ab = b - a; n = np.hypot(*ab) or 1.0
    d = [abs(ab[0] * (p[1] - a[1]) - ab[1] * (p[0] - a[0])) / n for p in pts[1:-1]]
    i = int(np.argmax(d)) + 1
    if d[i - 1] > eps: return simplify(pts[:i + 1], eps)[:-1] + simplify(pts[i:], eps)
    return [pts[0], pts[-1]]


def build(ch, strokes, font):
    a, (x0, y0, x1, y1) = render(ch, font)
    sk = skeletonize(a)
    sy, sx = np.nonzero(sk)
    def snap(u, v):
        px, py = x0 + u * (x1 - x0), y0 + v * (y1 - y0)
        i = int(np.argmin((sx - px) ** 2 + (sy - py) ** 2))
        return (int(sy[i]), int(sx[i]))
    out = []
    for st in strokes:
        if len(st) == 1:  # a dot: centre of the blob around the waypoint
            r, c = snap(*st[0]); out.append([[round((c - OX) / S, 4), round((r - OY) / S, 4)]]); continue
        way = [snap(u, v) for u, v in st]
        pts = [way[0]]
        for p, q in zip(way, way[1:]):
            if p == q: continue
            seg = path_on(sk, p, q)
            # a waypoint on a little side branch makes the path go out and straight back: cut that
            while len(pts) > 1 and len(seg) > 1 and seg[1] == pts[-2]:
                pts.pop(); seg = seg[1:]
            pts += seg[1:]
        arr = np.array([(c, r) for r, c in pts], float)
        if len(arr) > 9: arr = uniform_filter1d(arr, size=9, axis=0, mode='nearest')
        arr = simplify([tuple(p) for p in arr], 1.2)
        out.append([[round((x - OX) / S, 4), round((y - OY) / S, 4)] for x, y in arr])
    return out


def main():
    res = {}
    for table, font in ((EN, FONT['en']), (KO, FONT['ko'])):
        for ch, strokes in table.items():
            res[ch] = build(ch, strokes, font)
    with open(os.path.join(ROOT, 'src', 'strokes.json'), 'w', encoding='utf-8') as f:
        json.dump(res, f, ensure_ascii=False, separators=(',', ':'))
    print('strokes for', len(res), 'characters')
    if len(sys.argv) > 1: preview(res, sys.argv[1])


def preview(res, out, cell=200, cols=12):
    from stroke_spec import EN, KO
    chars = list(EN) + list(KO)
    rows = (len(chars) + cols - 1) // cols
    sh = Image.new('RGB', (cols * cell, rows * cell), 'white')
    d = ImageDraw.Draw(sh)
    cols_c = [(255, 80, 120), (40, 120, 255), (30, 170, 90), (255, 140, 0), (150, 80, 255), (0, 170, 190)]
    for i, ch in enumerate(chars):
        font = FONT['en'] if ch in EN else FONT['ko']
        k = 0.55 if font == FONT['en'] else 0.6
        size = int(cell * k)
        f = ImageFont.truetype(os.path.join(ROOT, 'fonts-src', font), size)
        ox, oy = (i % cols) * cell + cell * 0.18, (i // cols) * cell + cell * 0.8
        d.text((ox, oy), ch, font=f, fill=(225, 220, 240), anchor='ls')
        for j, st in enumerate(res[ch]):
            c = cols_c[j % len(cols_c)]
            p = [(ox + x * size, oy + y * size) for x, y in st]
            if len(p) == 1:
                d.ellipse([p[0][0] - 4, p[0][1] - 4, p[0][0] + 4, p[0][1] + 4], fill=c)
            else:
                d.line(p, fill=c, width=2)
                (ax, ay), (bx, by) = p[-2], p[-1]
                ang = np.arctan2(by - ay, bx - ax)
                for s in (2.6, -2.6):
                    d.line([(bx, by), (bx + 9 * np.cos(ang + s), by + 9 * np.sin(ang + s))], fill=c, width=2)
            d.ellipse([p[0][0] - 7, p[0][1] - 7, p[0][0] + 7, p[0][1] + 7], fill=c)
            d.text((p[0][0], p[0][1]), str(j + 1), fill='white', anchor='mm')
        d.text(((i % cols) * cell + 6, (i // cols) * cell + 4), ch, fill='black')
    sh.save(out)


if __name__ == '__main__':
    main()
