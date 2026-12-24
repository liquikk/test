// Ищет самую короткую сеть: все пары соединены, все кристаллы собраны, туннели не пересекаются
import { around } from './rules.mjs';
const INF = 1e9;
export function solve(L, { limit = 60, budget = 4e6 } = {}) {
  const N = L.w * L.h, nb = Array.from({ length: N }, (_, i) => around(L, i).filter(j => !L.rock.has(j))), busy = new Uint8Array(N), K = L.keys, gem = new Uint8Array(N); for (const g of L.gems) gem[g] = 1; for (const k of K) for (const e of L.ends[k]) busy[e] = 1;
  const far = (from, to) => { const d = new Int16Array(N).fill(-1), q = [from]; d[from] = 0; for (let h = 0; h < q.length; h++) for (const j of nb[q[h]]) if (d[j] < 0) { if (j === to) return d[q[h]] + 1; if (busy[j]) continue; d[j] = d[q[h]] + 1; q.push(j); } return INF; };
  let steps = 0, out = null; const base = K.map(k => far(...L.ends[k])); if (base.some(b => b >= INF)) return null; const path = K.map(k => [L.ends[k][0]]); const rest = K.map((_, i) => base.slice(i + 1).reduce((a, b) => a + b, 0));
  const open = (n, end) => { for (const j of nb[n]) if (j === end || !busy[j]) return true; return false; };
  function go(li, at, used, left, cap) {
    if (++steps > budget) throw 'budget'; const end = L.ends[K[li]][1]; const d = far(at, end); if (d >= INF || used + d + rest[li] > cap) return false;
    // Чётность: на клетчатом поле длина пути до станции меняется только на чётное число
    for (const j of nb[at].slice().sort((a, b) => (gem[b] - gem[a]))) {
      if (j === end) { path[li].push(j); if (li + 1 === K.length) { if (!left) { out = path.map(p => [...p]); return true; } } else { let ok = true; for (let q = li + 1; q < K.length && ok; q++) if (far(...L.ends[K[q]]) >= INF) ok = false; if (ok && go(li + 1, L.ends[K[li + 1]][0], used + 1, left, cap)) return true; } path[li].pop(); continue; }
      if (busy[j]) continue; busy[j] = 1; path[li].push(j); if (open(j, end) && go(li, j, used + 1, left - gem[j], cap)) return true; path[li].pop(); busy[j] = 0;
    } return false;
  }
  const first = base.reduce((a, b) => a + b, 0);
  try { for (let cap = first; cap <= limit; cap += 1) { path.forEach((p, i) => { p.length = 1; p[0] = L.ends[K[i]][0]; }); busy.fill(0); for (const k of K) for (const e of L.ends[k]) busy[e] = 1; if (go(0, L.ends[K[0]][0], 0, L.gems.length, cap)) return { best: out.reduce((s, p) => s + p.length - 1, 0), paths: Object.fromEntries(K.map((k, i) => [k, out[i]])), first, steps }; } } catch (e) { if (e !== 'budget') throw e; return { best: null, steps }; }
  return null;
}
export const random = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/** Прокладывает случайные туннели, прячет на них кристаллы и ставит камни в пустых местах. Поэтому решение есть всегда */
export function make(seed, { w, h, lines, gems, rocks }) {
  const R = random(seed), N = w * h, int = n => Math.floor(R() * n), G = { w, h, rock: new Set() }, used = new Set(), paths = [];
  for (let l = 0, tries = 0; l < lines && tries < 400; tries++) { let at = int(N); if (used.has(at)) continue; const p = [at], want = 3 + int(Math.ceil((w + h) * .7)); for (let s = 0; s < want; s++) { const o = around(G, p.at(-1)).filter(j => !used.has(j) && !p.includes(j) && around(G, j).filter(q => p.includes(q)).length === 1); if (!o.length) break; p.push(o[int(o.length)]); } if (p.length < 4) continue; p.forEach(i => used.add(i)); paths.push(p); l++; }
  if (paths.length < lines) return null; const c = Array(N).fill('.'); paths.forEach((p, i) => { c[p[0]] = c[p.at(-1)] = 'abcdef'[i]; }); const inner = paths.flatMap(p => p.slice(1, -1)); for (let g = 0; g < gems && inner.length; g++) c[inner.splice(int(inner.length), 1)[0]] = '*'; const free = [...Array(N).keys()].filter(i => !used.has(i)); for (let r = 0; r < rocks && free.length; r++) c[free.splice(int(free.length), 1)[0]] = '#';
  return Array.from({ length: h }, (_, y) => c.slice(y * w, y * w + w).join(''));
}
