"""Subset the Korean font to only the characters used by the app (keeps the download small)."""
import glob, os, subprocess
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
chars = set()
for f in glob.glob(os.path.join(root, 'src', '**', '*.*'), recursive=True) + [os.path.join(root, 'index.html')]:
    try: chars |= set(open(f, encoding='utf-8').read())
    except Exception: pass
chars |= set(chr(c) for c in range(0x20, 0x7f))
chars |= set(chr(c) for c in range(0x3131, 0x3164))  # all compatibility jamo
text = ''.join(sorted(c for c in chars if c.isprintable()))
tmp = os.path.join(root, 'fonts-src', '.chars.txt')
open(tmp, 'w', encoding='utf-8').write(text)
out = os.path.join(root, 'public', 'fonts')
os.makedirs(out, exist_ok=True)
subprocess.check_call(['pyftsubset', os.path.join(root, 'fonts-src', 'Jua-Regular.ttf'), f'--text-file={tmp}',
                       '--flavor=woff2', f'--output-file={os.path.join(out, "jua.woff2")}'])
subprocess.check_call(['pyftsubset', os.path.join(root, 'fonts-src', 'Fredoka-SemiBold.ttf'), '--unicodes=*',
                       '--flavor=woff2', f'--output-file={os.path.join(out, "fredoka.woff2")}'])
print('fonts subset:', len(text), 'chars')
