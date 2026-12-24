# Меняет случайный значок на кепке медведя на конверт: python badge.py вход.png выход.jpg x y радиус наклон сжатие
import sys
from PIL import Image, ImageDraw, ImageFilter
src, out, x, y, r, tilt, sq = sys.argv[1], sys.argv[2], *map(float, sys.argv[3:8]); I = Image.open(src).convert('RGB'); k = 8; n = int(r * 3 * k); L = Image.new('RGBA', (n, n)); d = ImageDraw.Draw(L); c = n / 2; R = r * k
d.ellipse([c - R, c - R, c + R, c + R], fill=(214, 150, 22, 255)); d.ellipse([c - R * .93, c - R * .97, c + R * .93, c + R * .89], fill=(255, 206, 62, 255)); d.ellipse([c - R * .76, c - R * .78, c + R * .76, c + R * .72], fill=(247, 190, 44, 255))
w, h = R * .5, R * .35; d.rounded_rectangle([c - w, c - h - R * .02, c + w, c + h - R * .02], R * .07, fill=(255, 250, 236, 255)); d.line([(c - w * .88, c - h * .78), (c, c + h * .18), (c + w * .88, c - h * .78)], fill=(176, 40, 30, 255), width=int(R * .09), joint='curve')
L = L.resize((int(n * sq), n), Image.LANCZOS).rotate(tilt, expand=True, resample=Image.BICUBIC); L = L.resize((L.width // k, L.height // k), Image.LANCZOS); s = Image.new('RGBA', L.size, (110, 10, 14, 0)); s.putalpha(L.getchannel('A').filter(ImageFilter.GaussianBlur(r * .09)).point(lambda v: int(v * .55)))
I = I.convert('RGBA'); p = (int(x - L.width / 2), int(y - L.height / 2)); I.alpha_composite(s, (p[0], p[1] + max(1, int(r * .09)))); I.alpha_composite(L, p); I.convert('RGB').save(out, quality=91)
