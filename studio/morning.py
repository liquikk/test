# Утренний кадр: выключенный кит на тумбе из картинки нейросети. python studio/morning.py комната.png кит.png маска.png итог.png
import sys, numpy as np
from PIL import Image, ImageFilter
room, whale, mask, out = sys.argv[1:5]; R = np.asarray(Image.open(room).convert('RGB')).astype(np.float32) / 255; H, W, _ = R.shape; Y, X = np.mgrid[0:H, 0:W].astype(np.float32); lin = lambda a: np.power(np.clip(a, 0, 1), 2.2); srgb = lambda a: np.power(np.clip(a, 0, 1), 1 / 2.2)
def blur(a, r):
    b = (np.clip(a, 0, 1) * 255).astype(np.uint8); return np.asarray(Image.fromarray(b).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255
# 1. Просили берёзовую тумбу, и нейросеть оставила на ножках кору. Закрашиваем её деревом с соседних мест
for x0, x1, y0, y1 in ((20, 78, 579, 768), (163, 220, 647, 768), (526, 576, 584, 768)):
    P = R[y0:y1, x0:x1]; k = np.arange(x1 - x0) / (x1 - x0); g = P.mean(-1); prof = np.percentile(P, 62, axis=0); prof = np.stack([np.convolve(np.pad(prof[:, c], 4, 'edge'), np.ones(9) / 9, 'valid') for c in range(3)], -1); wood = prof[None] * np.array([1.0, .93, .82]) * (1.02 - .10 * (np.arange(y1 - y0)[:, None, None] / (y1 - y0)))
    ed = np.abs(np.diff(np.pad(P.mean(0), ((1, 0), (0, 0)), 'edge'), axis=0)).mean(-1); inside = np.zeros((y1 - y0, x1 - x0), np.float32); inside[:, 3:-3] = 1; grain = np.random.default_rng(x0).normal(0, 1, (1, x1 - x0, 1)) * .010 + blur(np.random.default_rng(x0 + 1).random((y1 - y0, x1 - x0)), 2)[..., None] * .06 - .03; a = blur(inside, 1.5)[..., None]; dark = (P[..., 0] - P[..., 2] > .03) | (g < .5); body = blur(((np.abs(P - prof[None]).mean(-1) < .5) & (k[None] > .02)).astype(np.float32), 1)[..., None]; R[y0:y1, x0:x1] = P * (1 - a * body) + (wood + grain) * a * body
# 2. Тень от окна сзади: короткая, к зрителю, плюс плотная полоска под подставкой
S = .352; cx, cy = 292, 590; L = lin(R); e = lambda x, y, ax, ay: np.exp(-(((X - x) / ax) ** 2 + ((Y - y) / ay) ** 2)); top = blur(((Y > 497) & (Y < 642) & (Y < 548 + (X - 6) * .56) & (Y < 712 - (X - 170) * .245 + 200) & (X > 8) & (X < 586)).astype(np.float32), 1.5)
L *= (1 - top * np.clip(.62 * e(cx - 14, cy + 5, 92, 10) + .30 * e(cx - 26, cy + 20, 125, 26), 0, .8))[..., None]
# 3. Кит. Его собственная тень из Blender падала в другую сторону, поэтому берём только тело по маске
A = np.asarray(Image.open(mask).convert('RGBA'))[..., 3]; I = np.asarray(Image.open(whale).convert('RGBA')).copy(); I[..., 3] = A; I = Image.fromarray(I); I = I.resize((int(I.width * S), int(I.height * S)), Image.LANCZOS); c = Image.new('RGBA', (W, H)); c.paste(I, (int(cx - 745 * S), int(cy + 10 - 862 * S))); K = np.asarray(c).astype(np.float32) / 255; a = K[..., 3:4]; k = lin(K[..., :3])
rim = np.clip(a[..., 0] - blur(np.roll(a[..., 0], 9, 0), 5), 0, 1); v = np.clip((Y - (cy - 170)) / 170, 0, 1); m = k.mean(-1, keepdims=True); k = (m + (k - m) * .72) * (.93 - .36 * v)[..., None] * np.array([1.0, .985, .95]) + rim[..., None] * .22 * np.array([1, .98, .93]) + .012
L = L * (1 - a) + k * a; o = srgb(L); veil = blur(np.clip(o.mean(-1) - .82, 0, 1) * 5, 34)[..., None]; o = o + (1 - o) * veil * .16 + np.random.default_rng(5).normal(0, .006, (H, W, 1)); Image.fromarray((np.clip(o, 0, 1) * 255).astype(np.uint8)).save(out)
