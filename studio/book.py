# Кадр с книгой: чужую лампу, которую нарисовала нейросеть, закрывает связанный узор и настоящий кит
# python studio/book.py книга.png кит-сверху.png итог.jpg
import sys, numpy as np
from PIL import Image, ImageFilter
src, whale, out = sys.argv[1:4]; W, H = 1080, 1350; lin = lambda a: np.power(np.clip(a, 0, 1), 2.2); srgb = lambda a: np.power(np.clip(a, 0, 1), 1 / 2.2)
blur = lambda a, r: np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255
B = np.asarray(Image.open(src).convert('RGB').resize((1210, 1210), Image.LANCZOS)).astype(np.float32) / 255; Y, X = np.mgrid[0:1210, 0:1210].astype(np.float32)
# 1. Лампа справа вверху: на её место ложится вязка из нижнего левого угла того же кадра, яркость берётся у соседних петель
low = blur(B, 34); q = lambda a: np.roll(np.roll(a.mean(-1, keepdims=True), -826, 0), 926, 1); P = q(B) / np.maximum(q(low), .03); near = low[:, 895:925].mean(1, keepdims=True) * np.interp(X, [930, 1210], [.85, .4])[..., None] * np.array([.9, .97, 1.35])
m = blur(((X > 943) & (Y < 360)).astype(np.float32), 10)[..., None]; B = B * (1 - m) + np.clip(P, .15, 2.4) * near * m
# 2. Холст 4:5: книга внизу, сверху место под заголовок
C = np.zeros((H, W, 3), np.float32); ox, oy = 96, H - 1210; C[oy:] = B[:, ox:ox + W]; C[:oy] = B[:oy, ox:ox + W][::-1] * np.linspace(.05, 1, oy)[:, None, None]; Y, X = np.mgrid[0:H, 0:W].astype(np.float32); L = lin(C)
# 3. Свет кита на вязке и странице, его тень
cx, cy = 905, 452; d = lambda ax, ay, x=cx, y=cy: np.exp(-(((X - x) / ax) ** 2 + ((Y - y) / ay) ** 2)); g = (d(230, 200, cx - 30, cy + 40) * 1.7 + d(480, 420) * .7)[..., None]; L = L * (1 + g * np.array([1.0, .62, .25])); L *= (1 - .62 * d(150, 62, cx + 10, cy + 40))[..., None]
K = Image.open(whale).convert('RGBA'); K = K.crop(K.getbbox()); s = 350 / K.width; K = K.resize((350, int(K.height * s)), Image.LANCZOS); c = Image.new('RGBA', (W, H)); c.paste(K, (cx - 190, cy - K.height // 2)); k = np.asarray(c).astype(np.float32) / 255; a = k[..., 3:4]; L = L * (1 - a) + lin(k[..., :3]) * 1.5 * a
hot = blur(srgb(np.clip(L - .30, 0, 1)), 24); o = srgb(L + lin(hot) * .16) + np.random.default_rng(5).normal(0, .007, (H, W, 1)); Image.fromarray((np.clip(o, 0, 1) * 255).astype(np.uint8)).save(out, quality=88)
