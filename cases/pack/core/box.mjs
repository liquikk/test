// Коробка ночника: размеры, панели, сгибы, созвездие. Из этого файла получаются макет для печати, объёмная модель и проверки. Всё в миллиметрах
export const SIZE = { L: 184, W: 140, H: 126, board: 1.5, glue: 16, tuck: 24, dust: 62, bleed: 3 }, LAMP = { L: 170, W: 130, H: 110 };
const { L, W, H, glue, tuck, dust } = SIZE, lid = W - 1.5, Y = tuck + lid, X = { back: glue, left: glue + L - 1, front: glue + L - 1 + W, right: glue + L - 1 + W + L };
export const AT = { back: [X.back, Y, L - 1, H], left: [X.left, Y, W, H], front: [X.front, Y, L, H], right: [X.right, Y, W - .5, H], lid: [X.front + 1, tuck, L - 2, lid], base: [X.front + 1, Y + H, L - 2, lid] };
export const SHEET = { w: X.right + W - .5, h: 2 * Y + H };
const arc = (cx, cy, r, a, b, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const t = (a + (b - a) * i / n) * Math.PI / 180; return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; });
const flap = (x, w, y, s) => [[x + 1, y], [x + 4, y - s * 18], [x + 12, y - s * dust], [x + w - 16, y - s * dust], [x + w - 1.5, y - s * 16], [x + 1 + w - 2, y]], tongue = (x, w, y, s) => { const r = 15, e = y - s * tuck; return [[x + 1, y], ...arc(x + 1 + r, e + s * r, r, 180, s > 0 ? 270 : 90), ...arc(x + w - 1 - r, e + s * r, r, s > 0 ? 270 : 90, s > 0 ? 360 : 0), [x + w - 1, y]]; };
const rect = ([x, y, w, h]) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], notch = arc(X.back + (L - 1) / 2, Y, 11, 180, 0);
// Крышка и дно держатся за переднюю стенку. Если прикрепить их сзади, их клапаны встанут за звёздами и закроют пять из тринадцати
/** Панели: контур, к чему прикреплена, линия сгиба и сторона, в которую уходит панель. */
export const PANELS = [
  { id: 'front', poly: rect(AT.front) },
  { id: 'left', poly: rect(AT.left), on: 'front', hinge: [X.front, Y], dir: [-1, 0], step: 0 }, { id: 'back', poly: [[X.back, Y], ...notch, [X.back + L - 1, Y], [X.back + L - 1, Y + H], [X.back, Y + H]], on: 'left', hinge: [X.left, Y], dir: [-1, 0], step: 0 }, { id: 'right', poly: rect(AT.right), on: 'front', hinge: [X.right, Y], dir: [1, 0], step: 0 },
  { id: 'glue', poly: [[X.back, Y + 1], [0, Y + 9], [0, Y + H - 9], [X.back, Y + H - 1]], on: 'back', hinge: [X.back, Y], dir: [-1, 0], step: 0 },
  ...[['left', X.left, W], ['right', X.right, W - .5]].flatMap(([s, x, w]) => [{ id: s + 'Top', poly: flap(x, w, Y + 1.5, 1), on: s, hinge: [x, Y + 1.5], dir: [0, -1], step: 2 }, { id: s + 'Low', poly: flap(x, w, Y + H - 1.5, -1), on: s, hinge: [x, Y + H - 1.5], dir: [0, 1], step: 1 }]),
  { id: 'base', poly: rect(AT.base), on: 'front', hinge: [X.front, Y + H], dir: [0, 1], step: 1.4 }, { id: 'baseTuck', poly: tongue(AT.base[0], L - 2, Y + H + lid, -1), on: 'base', hinge: [X.front, Y + H + lid], dir: [0, 1], step: 1.4 },
  { id: 'lid', poly: rect(AT.lid), on: 'front', hinge: [X.front, Y], dir: [0, -1], step: 3 }, { id: 'lidTuck', poly: tongue(AT.lid[0], L - 2, tuck, 1), on: 'lid', hinge: [X.front, tuck], dir: [0, -1], step: 3 }];
// ---------- складывание: матрицы 4 × 4 по столбцам, как в three.js
const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; }, shift = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
function turn([x, y], [dx, dy], a) { const u = [-(-dy) * 1, dx, 0], c = Math.cos(a), s = Math.sin(a), [p, q] = [u[0], u[1]], R = [c + p * p * (1 - c), p * q * (1 - c), -q * s, 0, p * q * (1 - c), c + q * q * (1 - c), p * s, 0, q * s, -p * s, c, 0, 0, 0, 0, 1]; return mul(mul(shift(x, -y, 0), R), shift(-x, y, 0)); }
const ease = t => t * t * (3 - 2 * t);
/** Положение панелей при t от 0 (лист) до 1 (закрытая коробка). open: насколько приоткрыта крышка, 0..1. Ось Y вверх, лицо смотрит на зрителя. */
export function fold(t, open = 0) { const M = {}, k = s => ease(Math.min(1, Math.max(0, t * 5 - s))); for (const p of PANELS) { if (!p.on) { M[p.id] = shift(0, 0, 0); continue; } let a = k(p.step) * Math.PI / 2; if (p.id === 'lid') a *= 1 - open; if (p.id === 'lidTuck') a *= 1 - open * .75; if (/Top$/.test(p.id)) a *= 1 - Math.max(0, open * 3 - 2) * 1.15; M[p.id] = mul(M[p.on], turn(p.hinge, p.dir, a)); } return M; }
export const place = (M, [x, y], z = 0) => [M[0] * x + M[4] * -y + M[8] * z + M[12], M[1] * x + M[5] * -y + M[9] * z + M[13], M[2] * x + M[6] * -y + M[10] * z + M[14]];
// ---------- созвездие Кита: прямое восхождение (часы), склонение (градусы), блеск
export const STARS = { alpha: ['Менкар', 3 + 2 / 60 + 17 / 3600, 4.09, 2.5], beta: ['Дифда', 43.6 / 60, -17.99, 2.0], gamma: ['', 2 + 43.3 / 60, 3.24, 3.5], delta: ['', 2 + 39.5 / 60, .33, 4.1], zeta: ['', 1 + 51.5 / 60, -10.34, 3.7], eta: ['', 1 + 8.6 / 60, -10.18, 3.4], theta: ['', 1 + 24 / 60, -8.18, 3.6], iota: ['', 19.4 / 60, -8.82, 3.6], lambda: ['', 2 + 59.7 / 60, 8.91, 4.7], mu: ['', 2 + 44.9 / 60, 10.11, 4.3], xi2: ['', 2 + 28.2 / 60, 8.46, 4.3], omicron: ['Мира', 2 + 19.3 / 60, -2.98, 3.0], tau: ['', 1 + 44.1 / 60, -15.94, 3.5] };
export const LINES = [['alpha', 'lambda'], ['lambda', 'mu'], ['mu', 'xi2'], ['xi2', 'gamma'], ['gamma', 'alpha'], ['gamma', 'delta'], ['delta', 'omicron'], ['omicron', 'zeta'], ['zeta', 'theta'], ['theta', 'eta'], ['eta', 'iota'], ['iota', 'beta'], ['beta', 'tau'], ['tau', 'zeta']];
const RA0 = 1.72 * 15, DE0 = -4, rad = Math.PI / 180, MAP = 3.6;
/** Проекция неба на переднюю стенку: север вверху, восток слева, как на карте звёздного неба. */
export function sky(raHours, dec) { const a = (raHours * 15 - RA0) * rad, d = dec * rad, d0 = DE0 * rad, c = Math.sin(d0) * Math.sin(d) + Math.cos(d0) * Math.cos(d) * Math.cos(a), x = Math.cos(d) * Math.sin(a) / c, y = (Math.cos(d0) * Math.sin(d) - Math.sin(d0) * Math.cos(d) * Math.cos(a)) / c; return [X.front + L / 2 - x / rad * MAP, Y + 61 - y / rad * MAP]; }
export const HOLES = Object.entries(STARS).map(([id, [name, ra, de, mag]]) => ({ id, name, mag, at: sky(ra, de), d: Math.round((10 - (mag - 2) * 1.7) * 10) / 10 }));
/** Кружок не вырезан до конца: пятая часть окружности остаётся сгибом, и он отгибается внутрь, а не отрывается. */
export const HOLD = 72;
export const star = (h, n = 36) => { const a = (180 + HOLD / 2) * rad, b = (360 - HOLD) * rad; return Array.from({ length: n + 1 }, (_, i) => [h.at[0] + h.d / 2 * Math.cos(a + b * i / n), h.at[1] + h.d / 2 * Math.sin(a + b * i / n)]); };
export function ean13(d12) { const s = [...d12].reduce((a, c, i) => a + +c * (i % 2 ? 3 : 1), 0), code = d12 + (10 - s % 10) % 10, A = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'], P = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'][+code[0]], R = x => [...x].map(b => 1 - b).join(''), G = x => [...R(x)].reverse().join(''); return { code, bars: '101' + [...code.slice(1, 7)].map((c, i) => P[i] === 'L' ? A[c] : G(A[c])).join('') + '01010' + [...code.slice(7)].map(c => R(A[c])).join('') + '101' }; }
export const CODE = ean13('200000000017');
// ---------- проверки, которые обычно делает технолог
export const inside = ([x, y], P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [a, b] = P[i], [d, e] = P[j]; if ((b > y) !== (e > y) && x < (d - a) * (y - b) / (e - b) + a) c = !c; } return c; };
export const toEdge = ([x, y], P) => Math.min(...P.map(([a, b], i) => { const [c, d] = P[(i + 1) % P.length], l = (c - a) ** 2 + (d - b) ** 2, t = l ? Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / l)) : 0; return Math.hypot(x - a - t * (c - a), y - b - t * (d - b)); }));
/** Сколько развёрток помещается на лист, если не чередовать повороты. */
export const perSheet = (w, h, gap = 6, grip = 12) => Math.max(...[[SHEET.w, SHEET.h], [SHEET.h, SHEET.w]].map(([a, b]) => Math.floor((w + gap) / (a + gap)) * Math.floor((h - grip + gap) / (b + gap))));
