# Правки после нейросети: живой взгляд еноту и чистое место под надпись. python touch.py eye|erase вход выход числа
import sys, random
from PIL import Image, ImageDraw, ImageFilter
mode, src, out, *n = sys.argv[1:]; n = [float(v) for v in n]; I = Image.open(src).convert('RGB')
if mode == 'eye':  # центр, полуоси, наклон
    x, y, a, b, tilt = n; k = 6; s = int(b * 2.6) * k; L = Image.new('RGBA', (s, s)); d = ImageDraw.Draw(L); c = s / 2
    el = lambda cx, cy, ra, rb, col: d.ellipse([c + (cx - ra) * k, c + (cy - rb) * k, c + (cx + ra) * k, c + (cy + rb) * k], fill=col)
    el(0, 0, a, b, (24, 15, 18, 255))
    for i in range(24): t = i / 23; el(0, b * .1 * t, a * (.88 - .06 * t), b * (.88 - .06 * t), (int(70 + 118 * t), int(34 + 62 * t), int(18 + 14 * t), 255))
    el(a * .02, -b * .02, a * .56, b * .58, (22, 12, 14, 255))
    G = Image.new('RGBA', L.size); e = ImageDraw.Draw(G); e.ellipse([c - a * .7 * k, c + b * .2 * k, c + a * .7 * k, c + b * .95 * k], fill=(255, 186, 92, 120)); G = G.filter(ImageFilter.GaussianBlur(7 * k)); m = Image.new('L', L.size); ImageDraw.Draw(m).ellipse([c - a * .84 * k, c - b * .84 * k, c + a * .84 * k, c + b * .84 * k], fill=255); L.paste(Image.alpha_composite(L, G), (0, 0), m); d = ImageDraw.Draw(L)
    el(-a * .3, -b * .36, a * .27, b * .25, (255, 255, 255, 255)); el(a * .36, b * .34, a * .11, b * .1, (255, 246, 226, 235))
    L = L.rotate(tilt, resample=Image.BICUBIC).resize((s // k, s // k), Image.LANCZOS); I = I.convert('RGBA'); I.alpha_composite(L, (int(x - L.width / 2), int(y - L.height / 2))); I = I.convert('RGB')
else:  # прямоугольник x0 y0 x1 y1: каждую строку заливаем переходом от левого края к правому
    x0, y0, x1, y1 = map(int, n); B = I.filter(ImageFilter.GaussianBlur(9)); P = Image.new('RGB', I.size); q = P.load(); b = B.load(); random.seed(4)
    for y in range(y0, y1):
        l, r = b[x0 - 4, y], b[x1 + 4, y]
        for x in range(x0, x1): t = (x - x0) / (x1 - x0); g = random.gauss(0, 1.1); q[x, y] = tuple(int(l[i] + (r[i] - l[i]) * t + g) for i in range(3))
    m = Image.new('L', I.size); ImageDraw.Draw(m).rectangle([x0 + 9, y0 + 9, x1 - 9, y1 - 9], fill=255); I.paste(P, (0, 0), m.filter(ImageFilter.GaussianBlur(4)))
I.save(out, quality=92)
