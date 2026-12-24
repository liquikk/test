// Цены, ступени и сумма прописью. Работает на сервере и в браузере
export const COLORS = { туман: '#b9c7cf', молоко: '#f1ead9', пудра: '#e3b3ae', мох: '#8fa07a', слива: '#7c5672', уголь: '#4c5058' };
const whale = (id, c) => ({ id, name: `Ночник «Тихон», ${c}`, family: 'Тихон', color: c, list: 2490 });
// id: номер товара в каталоге Битрикс24
export const CATALOG = { 'LM-01': whale(101, 'туман'), 'LM-02': whale(102, 'молоко'), 'LM-03': whale(103, 'пудра'), 'LM-04': whale(104, 'мох'), 'LM-05': { id: 105, name: 'Проектор «Млечный путь»', list: 3290 }, 'LM-08': { id: 108, name: 'Гирлянда «Светлячки», 5 м', list: 890 }, 'LM-10': { id: 110, name: 'Лампа «Подсолнух»', list: 3490 }, 'LM-14': { id: 114, name: 'Плед «Туман», 130×170', list: 3990 }, 'LM-15': { id: 115, name: 'Подушка «Облако»', list: 1690 }, 'LM-17': { id: 117, name: 'Кружка «Тихая»', list: 690 } };
/** Номер товара в каталоге Битрикс24 → наш артикул */
export const skuOf = id => Object.keys(CATALOG).find(k => CATALOG[k].id === +id) ?? null;
/** Ступени: цвета одной модели складываются */
export const TIERS = { Тихон: [[1, 2490], [12, 1490], [48, 1350]] };
export const MAX = 999;
const tierOf = (T, n) => T.findLast(([from]) => n >= from) ?? T[0];

export function price(items) {
  const count = {}; for (const i of items) { const f = CATALOG[i.sku]?.family; if (f) count[f] = (count[f] ?? 0) + i.qty; }
  const lines = items.filter(i => i.qty > 0).map(i => { const c = CATALOG[i.sku], T = TIERS[c.family], p = T ? tierOf(T, count[c.family])[1] : c.list; return { sku: i.sku, name: c.name, color: c.color ?? null, qty: i.qty, list: c.list, price: p, sum: p * i.qty }; });
  return { lines, total: lines.reduce((a, l) => a + l.sum, 0), full: lines.reduce((a, l) => a + l.list * l.qty, 0), hints: Object.entries(count).map(([f, n]) => hint(f, n)).filter(Boolean) };
}
/** Подсказка о следующей ступени. Перед порогом больше штук стоят дешевле, и об этом честно сказать клиенту */
export function hint(family, n) {
  const T = TIERS[family], now = tierOf(T, n), next = T.find(([from]) => from > n); if (!next || n < 1) return null; const add = next[0] - n, then = next[0] * next[1], cost = n * now[1];
  return { family, add, at: next[0], price: next[1], cheaper: then < cost ? cost - then : 0, near: add <= Math.max(3, next[0] * .25) };
}
const plural = (n, a, b, c) => { const x = n % 10, y = n % 100; return x === 1 && y !== 11 ? a : x > 1 && x < 5 && (y < 12 || y > 14) ? b : c; };
export { plural };
export const rub = n => n.toLocaleString('ru-RU').replace(/\s/g, '\u00a0') + '\u00a0₽';
const U = ['', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять', 'десять', 'одиннадцать', 'двенадцать', 'тринадцать', 'четырнадцать', 'пятнадцать', 'шестнадцать', 'семнадцать', 'восемнадцать', 'девятнадцать'], D = ['', '', 'двадцать', 'тридцать', 'сорок', 'пятьдесят', 'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто'], H = ['', 'сто', 'двести', 'триста', 'четыреста', 'пятьсот', 'шестьсот', 'семьсот', 'восемьсот', 'девятьсот'];
const tri = (n, fem) => [H[Math.floor(n / 100)], ...(n % 100 < 20 ? [U[n % 100]] : [D[Math.floor(n % 100 / 10)], U[n % 10]])].map(w => fem ? { один: 'одна', два: 'две' }[w] ?? w : w).filter(Boolean);
export function words(n) { const m = Math.floor(n / 1e6), t = Math.floor(n / 1e3) % 1000, r = n % 1000, w = [...(m ? [...tri(m), plural(m, 'миллион', 'миллиона', 'миллионов')] : []), ...(t ? [...tri(t, 1), plural(t, 'тысяча', 'тысячи', 'тысяч')] : []), ...tri(r)]; if (!w.length) w.push('ноль'); const s = `${w.join(' ')} ${plural(n, 'рубль', 'рубля', 'рублей')}`; return s[0].toUpperCase() + s.slice(1); }
export const countWord = n => n > 0 && n < 100 ? tri(n).join(' ').replace(/^./, c => c.toUpperCase()) : String(n);
/** Рабочие дни: выходные и новогодние праздники не считаем */
export function addWorkdays(t, n) { const d = new Date(t); while (n) { d.setUTCDate(d.getUTCDate() + 1); const w = d.getUTCDay(), off = w === 0 || w === 6 || (d.getUTCMonth() === 0 && d.getUTCDate() < 9) || (d.getUTCMonth() === 11 && d.getUTCDate() === 31); if (!off) n--; } return d.getTime(); }
