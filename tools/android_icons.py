"""Write launcher icons and splash images into the Android project from the worksheet pictures."""
import os, glob
from PIL import Image, ImageDraw
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
res = os.path.join(root, 'android/app/src/main/res')
A = os.path.join(root, 'public/assets/')
pics = [Image.open(A + 'en/a0.webp').convert('RGBA'), Image.open(A + 'ko/00-0.webp').convert('RGBA'), Image.open(A + 'en/d1.webp').convert('RGBA')]
BG = (183, 148, 246, 255)

def art(size, scale=1.0):
    im = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    spots = [(0.34, 0.40), (0.66, 0.40), (0.50, 0.66)]
    for p, (cx, cy) in zip(pics, spots):
        q = p.copy(); q.thumbnail((int(size * 0.34 * scale), int(size * 0.34 * scale)), Image.LANCZOS)
        im.alpha_composite(q, (int(size * (0.5 + (cx - 0.5) * scale) - q.width / 2), int(size * (0.5 + (cy - 0.53) * scale) - q.height / 2)))
    return im

def legacy(size, round_=False):
    im = Image.new('RGBA', (size, size), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    if round_: d.ellipse((0, 0, size - 1, size - 1), fill=BG)
    else: d.rounded_rectangle((0, 0, size - 1, size - 1), radius=size // 5, fill=BG)
    d.ellipse((size * .1, size * .1, size * .9, size * .9), fill=(246, 241, 255, 255))
    im.alpha_composite(art(size, 0.95))
    return im

dens = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
for k, f in dens.items():
    d = os.path.join(res, f'mipmap-{k}')
    legacy(int(48 * f)).save(os.path.join(d, 'ic_launcher.png'))
    legacy(int(48 * f), True).save(os.path.join(d, 'ic_launcher_round.png'))
    fg_size = int(108 * f)
    fg = Image.new('RGBA', (fg_size, fg_size), (0, 0, 0, 0)); dd = ImageDraw.Draw(fg)
    dd.ellipse((fg_size * .2, fg_size * .2, fg_size * .8, fg_size * .8), fill=(246, 241, 255, 255))
    fg.alpha_composite(art(fg_size, 0.62))
    fg.save(os.path.join(d, 'ic_launcher_foreground.png'))
for path in glob.glob(os.path.join(res, 'drawable*/splash.png')):
    w, hgt = Image.open(path).size
    sp = Image.new('RGBA', (w, hgt), (246, 241, 255, 255))
    s = min(w, hgt)
    a = art(int(s * 0.7)); sp.alpha_composite(a, ((w - a.width) // 2, (hgt - a.height) // 2))
    sp.convert('RGB').save(path)
bgx = os.path.join(res, 'values/ic_launcher_background.xml')
open(bgx, 'w').write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#B794F6</color>\n</resources>\n')
print('icons ok')
