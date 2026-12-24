# Ставит снятого в Blender кита в комнату, которую нарисовала нейросеть: гасит чужие огни, добавляет свет ночника, тень и отражение
# python studio/room.py комната.png кит.png итог.png
import sys, numpy as np
from PIL import Image, ImageFilter
room, whale, out = sys.argv[1:4]; R = np.asarray(Image.open(room).convert('RGB')).astype(np.float32) / 255; H, W, _ = R.shape; Y, X = np.mgrid[0:H, 0:W].astype(np.float32); lin = lambda a: np.power(a, 2.2); srgb = lambda a: np.power(np.clip(a, 0, 1), 1 / 2.2); blur = lambda a, r: np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255
# 1. Звёзды на стене светились. Теперь это просто бумага: светить должен только кит
warm = np.clip((R[..., 0] - R[..., 2] + .10) * 5, 0, 1) * (Y < 290) * (X > 690) * (X < 890); m = blur(warm, 5); m = np.clip(m * 2.2, 0, 1)[..., None]; core = blur(np.clip((R[..., 0] - .62) * 6, 0, 1) * (Y < 290) * (X > 690) * (X < 890), .7)[..., None]
wall = np.stack([np.interp(X, [600, 700, 890, 905], [v, v, w, w]) for v, w in zip((.135, .215, .36), (.165, .235, .36))], -1); halo = blur(np.clip((R[..., 0] - .30) * 5, 0, 1) * (Y < 290) * (X > 690) * (X < 890), 9)[..., None]; R = R * (1 - np.clip(halo * 2.4, 0, 1)) + wall * np.clip(halo * 2.4, 0, 1); R = R * (1 - core) + np.array([.46, .52, .64]) * core
# 2. Свет ночника: ложится на стол, край подушки, стойку кровати и занавеску
L = lin(R); cx, cy = 868, 716; d = lambda ax, ay, x=cx, y=cy: np.exp(-(((X - x) / ax) ** 2 + ((Y - y) / ay) ** 2)); table = (((X - 877) / 250) ** 2 + ((Y - 712) / 80) ** 2 < 1).astype(np.float32); table = blur(table, 1.2)
spill = table * (d(150, 40, cx - 20, cy + 26) * 4.6 + d(270, 95) * 1.9) + (1 - table) * (d(250, 190, cx - 40, cy - 150) * 1.35 + d(480, 330, cx - 90, cy - 170) * .55) * (Y < 806); base = .8 * L.mean(-1, keepdims=True) + .2 * L; L = L * (1 + .12 * spill[..., None]) + base * spill[..., None] * np.array([1.75, .98, .2]); L += (table * d(120, 34, cx - 24, cy + 28) * .09)[..., None] * np.array([1, .5, .12])
# 3. Кит, его тень и отражение в лакированной столешнице
S = .432; I = Image.open(whale).convert('RGBA'); I = I.resize((int(I.width * S), int(I.height * S)), Image.LANCZOS); ox, oy = int(cx - 745 * S), int(cy + 12 - 862 * S)
def put(img, x, y): c = Image.new('RGBA', (W, H)); c.paste(img, (x, y)); return np.asarray(c).astype(np.float32) / 255
sh = d(105, 13, cx - 4, cy + 10) * table; L *= (1 - .62 * sh)[..., None]; F = put(I.transpose(Image.FLIP_TOP_BOTTOM), ox, int(cy + 8 - (I.height - 862 * S))); fa = blur(F[..., 3], 2.4) * table * np.clip(1 - (Y - cy) / 70, 0, 1) * .20 * (Y > cy); fc = np.asarray(Image.fromarray((F[..., :3] * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3))).astype(np.float32) / 255; L = L * (1 - fa[..., None]) + lin(fc) * fa[..., None]
K = put(I, ox, oy); a = K[..., 3:4]; L = L * (1 - a) + lin(K[..., :3]) * 1.06 * a
# 4. Мягкое сияние вокруг и общее зерно, чтобы картинки сошлись в одну
glow = np.asarray(Image.fromarray((srgb(np.clip(L - .32, 0, 1)) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(26))).astype(np.float32) / 255; o = srgb(L + lin(glow) * .17); o += np.random.default_rng(3).normal(0, .008, (H, W, 1)); Image.fromarray((np.clip(o, 0, 1) * 255).astype(np.uint8)).save(out)
