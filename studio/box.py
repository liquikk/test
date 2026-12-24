# Кадр с подарком: нейросеть нарисовала коробку, здесь к ней добавлены бирка с именем и настоящий кит с подписанной подставкой
# python studio/box.py коробка.png кит.png рукописный-шрифт.ttf итог.jpg
import sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
src, whale, font, out = sys.argv[1:5]; W, H, OY, S = 1080, 1350, 190, 1080 / 896; lin = lambda a: np.power(np.clip(a, 0, 1), 2.2); srgb = lambda a: np.power(np.clip(a, 0, 1), 1 / 2.2)
A = lambda im: np.asarray(im).astype(np.float32) / 255; blur = lambda a, r: A(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)))
B = A(Image.open(src).convert('RGB').resize((W, W), Image.LANCZOS)); C = np.zeros((H, W, 3), np.float32); C[OY:OY + W] = B; C[:OY] = blur(B[:OY][::-1], 14); C[OY + W:] = B[::-1][:H - OY - W]
Y, X = np.mgrid[0:H, 0:W].astype(np.float32); m = np.exp(-(((X - 1010) / 46) ** 2 + ((Y - 186) / 40) ** 2) ** 2)[..., None]; C = C * (1 - m) + np.array([.075, .13, .17]) * m; L = lin(C);  # половинка огонька на стыке убрана
d = lambda ax, ay, cx, cy: np.exp(-(((X - cx) / ax) ** 2 + ((Y - cy) / ay) ** 2)); P = lambda x, y: (x * 1.35, OY + y * 1.35)
def over(L, rgba, gain=1.0): a = rgba[..., 3:4]; return L * (1 - a) + lin(rgba[..., :3]) * gain * a
# 1. Бирка: картон, отверстие, нитка от узла банта, имя от руки
k = 3; T = Image.new('RGBA', (230 * k, 130 * k)); t = ImageDraw.Draw(T); t.polygon([(28 * k, 0), (230 * k, 0), (230 * k, 130 * k), (28 * k, 130 * k), (0, 94 * k), (0, 36 * k)], fill=(246, 241, 228, 255)); t.ellipse([14 * k, 57 * k, 30 * k, 73 * k], fill=(0, 0, 0, 0)); t.ellipse([10 * k, 53 * k, 34 * k, 77 * k], outline=(178, 146, 96, 255), width=3 * k)
f = ImageFont.truetype(font, 82 * k); t.text((132 * k, 58 * k), 'Мише', font=f, fill=(27, 42, 92, 255), anchor='mm'); T = T.rotate(-13, expand=True, resample=Image.BICUBIC); T = T.resize((T.width // k, T.height // k), Image.LANCZOS); px, py = P(384, 520); layer = Image.new('RGBA', (W, H)); layer.paste(T, (int(px), int(py))); tag = A(layer)
s = Image.new('RGBA', (W * 2, H * 2)); a, b = P(337, 374), (px + 41, py + 57); q = [(((1 - u) ** 2 * a[0] + 2 * (1 - u) * u * (a[0] + 6) + u * u * b[0]) * 2, ((1 - u) ** 2 * a[1] + 2 * (1 - u) * u * (b[1] - 40) + u * u * b[1]) * 2) for u in np.linspace(0, 1, 50)]; ImageDraw.Draw(s).line(q, fill=(226, 214, 186, 255), width=5, joint='curve'); thread = A(s.resize((W, H), Image.LANCZOS))
sh = blur(np.maximum(np.roll(np.roll(tag[..., 3], 9, 0), 7, 1), np.roll(np.roll(thread[..., 3], 5, 0), 5, 1)), 6); L = L * (1 - .45 * sh)[..., None]; L = over(L, thread, .8); L = over(L, tag, .80)
# 2. Кит: стоит перед коробкой слева, на подставке то же имя
K = Image.open(whale).convert('RGBA'); s = .335; K = K.resize((int(K.width * s), int(K.height * s)), Image.LANCZOS); base = (745 * s, 862 * s); cx, cy = 236, 1128; layer = Image.new('RGBA', (W, H)); layer.paste(K, (int(cx - base[0]), int(cy - base[1]))); kit = A(layer).copy()
L = L * (1 - .85 * d(140, 15, cx + 6, cy) - .22 * d(230, 46, cx + 26, cy - 8))[..., None]; shade = 1 - .22 * d(170, 200, cx + 210, cy - 120)
kit[..., :3] = srgb(lin(kit[..., :3]) ** 1.22 * np.array([.74, .67, .62]) * shade[..., None]); L = over(L, kit)
f2 = ImageFont.truetype(font, 23 * k); N = Image.new('RGBA', (120 * k, 40 * k)); ImageDraw.Draw(N).text((60 * k, 20 * k), 'Миша', font=f2, fill=(74, 40, 16, 235), anchor='mm'); N = N.resize((120, 40), Image.LANCZOS); layer = Image.new('RGBA', (W, H)); layer.paste(N, (int(cx - 62), int(cy - 32))); L = over(L, A(layer))
o = srgb(L) + np.random.default_rng(6).normal(0, .006, (H, W, 1)); Image.fromarray((np.clip(o, 0, 1) * 255).astype(np.uint8)).save(out, quality=88)
