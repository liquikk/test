// Правила «Метро крота». Поле строками: . земля, # камень, * кристалл, a…f станции парами
export const LINES = 'abcdef';
export function read(rows) {
  const h = rows.length, w = rows[0].length, rock = new Set(), gems = [], ends = {}; rows.forEach((r, y) => [...r].forEach((c, x) => { const i = y * w + x; if (c === '#') rock.add(i); else if (c === '*') gems.push(i); else if (LINES.includes(c)) (ends[c] ??= []).push(i); }));
  for (const [k, e] of Object.entries(ends)) if (e.length !== 2) throw new Error(`У линии ${k} станций ${e.length}, нужно две`); return { w, h, rows, rock, gems, ends, keys: Object.keys(ends).sort() };
}
export const near = (L, a, b) => { const dx = Math.abs(a % L.w - b % L.w), dy = Math.abs(Math.floor(a / L.w) - Math.floor(b / L.w)); return dx + dy === 1; };
export const around = (L, i) => { const x = i % L.w, y = Math.floor(i / L.w), o = []; if (x) o.push(i - 1); if (x < L.w - 1) o.push(i + 1); if (y) o.push(i - L.w); if (y < L.h - 1) o.push(i + L.w); return o; };
export const begin = L => ({ paths: Object.fromEntries(L.keys.map(k => [k, []])) });
export const owner = (L, S, i) => L.keys.find(k => S.paths[k].includes(i)) ?? null;
export const station = (L, i) => L.keys.find(k => L.ends[k].includes(i)) ?? null;
export const joined = (L, S, k) => { const p = S.paths[k]; return p.length > 1 && L.ends[k].includes(p[0]) && L.ends[k].includes(p.at(-1)); };
/** Нажали на клетку: со станции линия начинается заново, с середины туннеля продолжается оттуда */
export function grab(L, S, i) { const s = station(L, i); if (s) { const p = S.paths[s]; const keep = p[0] !== i && p.at(-1) === i && !joined(L, S, s); return { key: s, S: keep ? S : put(S, s, [i]) }; } const k = owner(L, S, i); return k ? { key: k, S: put(S, k, S.paths[k].slice(0, S.paths[k].indexOf(i) + 1)) } : null; }
const put = (S, k, p) => ({ paths: { ...S.paths, [k]: p } });
/** Шаг копки. Возвращает новое состояние или null, если сюда нельзя */
export function dig(L, S, k, i) {
  const p = S.paths[k]; if (!p.length || i < 0 || i >= L.w * L.h) return null; if (p.at(-2) === i) return put(S, k, p.slice(0, -1)); const own = p.indexOf(i); if (own >= 0) return own < p.length - 1 ? put(S, k, p.slice(0, own + 1)) : null;
  if (!near(L, p.at(-1), i) || L.rock.has(i) || joined(L, S, k)) return null; const s = station(L, i); if (s && s !== k) return null; const o = owner(L, S, i); if (o) return null; return put(S, k, [...p, i]);
}
export const length = S => Object.values(S.paths).reduce((s, p) => s + Math.max(0, p.length - 1), 0);
export const taken = (L, S) => L.gems.filter(g => owner(L, S, g)).length;
export function result(L, S, best) { const lines = L.keys.filter(k => joined(L, S, k)).length, gems = taken(L, S), done = lines === L.keys.length && gems === L.gems.length, n = length(S); return { lines, gems, length: n, done, stars: !done ? 0 : n <= best ? 3 : n <= best + 2 ? 2 : 1 }; }
