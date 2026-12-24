// Расчёт сводки. Этот файл вставляется в узлы Code внутри n8n и импортируется в браузерном демо: формулы одни и те же.
// Суммы считает код. Языковая модель получает готовые числа и только объясняет их словами.
const RULES = { lowStockDays: 7, dropPct: 30, rateDays: 7 };

function parseCsv(text) {
  const lines = String(text ?? '').replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim());
  if (!lines.length) return [];
  const sep = lines[0].includes(';') ? ';' : ',', head = lines[0].split(sep).map(h => h.trim().toLowerCase());
  return lines.slice(1).map(l => Object.fromEntries(l.split(sep).map((v, i) => [head[i], v.trim()])));
}
const addDays = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const rub = n => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + '\u00a0₽';
const plural = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? b : c;
const dayName = iso => new Date(iso + 'T00:00:00Z').toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

/** Проверка до расчёта: плохие строки откладываем, при пустом дне сводку не считаем */
function checkData(salesText, stockText, day) {
  const sales = parseCsv(salesText), stock = parseCsv(stockText), problems = [], good = [], seen = new Set();
  const names = Object.fromEntries(stock.map(r => [r['артикул'], r['название']]));
  if (!stock.length || !('остаток' in stock[0])) return { ok: false, reason: 'Таблица остатков пустая или в ней нет колонки «остаток»' };
  if (!sales.length) return { ok: false, reason: 'Таблица продаж пустая' };
  for (const c of ['дата', 'точка', 'артикул', 'штук', 'сумма']) if (!(c in sales[0])) return { ok: false, reason: `В таблице продаж нет колонки «${c}»` };
  sales.forEach((r, i) => {
    const qty = Number(r['штук']), sum = Number(String(r['сумма']).replace(/\s/g, '').replace(',', '.')), key = [r['дата'], r['точка'], r['артикул']].join('|'), n = i + 2;
    if (!/^\d{4}-\d\d-\d\d$/.test(r['дата'])) problems.push(`строка ${n}: непонятная дата «${r['дата']}»`);
    else if (!(qty > 0) || !(sum >= 0) || r['сумма'] === '') problems.push(`строка ${n}: не число или минус`);
    else if (!names[r['артикул']]) problems.push(`строка ${n}: неизвестный артикул ${r['артикул']}`);
    else if (seen.has(key)) problems.push(`строка ${n}: повтор`);
    else { seen.add(key); good.push({ day: r['дата'], shop: r['точка'], sku: r['артикул'], qty, sum }); }
  });
  if (!good.some(r => r.day === day)) return { ok: false, reason: `За ${dayName(day)} нет ни одной продажи. Похоже, данные ещё не выгрузились` };
  return { ok: true, day, sales: good, stock: stock.map(r => ({ sku: r['артикул'], name: r['название'], left: Number(r['остаток']) })), problems };
}

function calc({ day, sales, stock, problems }) {
  const name = Object.fromEntries(stock.map(s => [s.sku, s.name])), of = f => sales.filter(f).reduce((a, r) => a + r.sum, 0);
  const shops = [...new Set(sales.map(r => r.shop))], total = of(r => r.day === day);
  // сравниваем с тем же днём недели: понедельник с воскресеньем сравнивать нечестно
  const past = [7, 14, 21].map(n => addDays(day, -n)).filter(d => sales.some(r => r.day === d));
  const usual = past.length ? past.reduce((a, d) => a + of(r => r.day === d), 0) / past.length : null;
  const pct = (a, b) => b ? Math.round((a - b) / b * 100) : null;
  const byShop = shops.map(s => { const now = of(r => r.day === day && r.shop === s), was = past.length ? past.reduce((a, d) => a + of(r => r.day === d && r.shop === s), 0) / past.length : null; return { shop: s, sum: now, usual: was && Math.round(was), change: pct(now, was), silent: !sales.some(r => r.day === day && r.shop === s) }; });
  byShop.sort((a, b) => (b.usual ?? 0) - (a.usual ?? 0));
  const items = {}; for (const r of sales) if (r.day === day) { items[r.sku] ??= { name: name[r.sku], qty: 0, sum: 0 }; items[r.sku].qty += r.qty; items[r.sku].sum += r.sum; }
  const top = Object.values(items).sort((a, b) => b.sum - a.sum || a.name.localeCompare(b.name)).slice(0, 3);
  const from = addDays(day, -RULES.rateDays + 1), low = [];
  for (const s of stock) { const q = sales.filter(r => r.sku === s.sku && r.day >= from && r.day <= day).reduce((a, r) => a + r.qty, 0), rate = q / RULES.rateDays; if (rate > 0 && s.left / rate < RULES.lowStockDays) low.push({ name: s.name, left: s.left, days: Math.floor(s.left / rate) }); }
  low.sort((a, b) => a.days - b.days || a.left - b.left);
  const change = pct(total, usual), orders = sales.filter(r => r.day === day).reduce((a, r) => a + r.qty, 0);
  return { day, total, qty: orders, usual: usual && Math.round(usual), change, shops: byShop, top, low, silent: byShop.filter(s => s.silent).map(s => s.shop), drop: change !== null && change <= -RULES.dropPct, dropShops: byShop.filter(s => !s.silent && s.change !== null && s.change <= -RULES.dropPct).map(s => s.shop), problems };
}

/** Что видит модель: готовые факты без необходимости считать */
function promptFor(c) {
  return [
    { role: 'system', content: 'Ты помощник владельца небольшого магазина. По готовым цифрам напиши вывод на русском: два коротких предложения, до 45 слов. Цифры за вчерашний день. Первое предложение: что главное произошло вчера. Второе: что заказать сегодня, только из списка «заказать_сегодня», названия точно как в списке. Не считай сам и не добавляй чисел, которых нет в данных. Без приветствий, списков и разметки.' },
    { role: 'user', content: JSON.stringify({ 'день': dayName(c.day), 'продажи_руб': c.total, 'обычно_в_этот_день_недели_руб': c.usual, 'разница_процентов': c.change, 'по_точкам': c.shops.map(s => ({ 'точка': s.shop, 'руб': s.sum, 'разница_процентов': s.change })), 'лучшие_товары': c.top.map(t => t.name), 'заказать_сегодня': c.low.map(l => ({ 'товар': l.name, 'осталось_штук': l.left, 'хватит_на_дней': l.days })), 'не_прислали_данные': c.silent }) }
  ];
}
function plainConclusion(c) {
  const a = c.silent.length ? `Нет данных: ${c.silent.join(', ')}, итог неполный.` : c.change === null ? 'Сравнить не с чем: мало истории.' : c.drop ? `Продажи заметно ниже обычного, на ${Math.abs(c.change)}%.` : Math.abs(c.change) <= 10 ? 'День прошёл как обычно.' : `День ${c.change > 0 ? 'лучше' : 'слабее'} обычного на ${Math.abs(c.change)}%.`;
  return a + (c.low.length ? ` Закажите в первую очередь: ${c.low[0].name}.` : ' Срочных дел по остаткам нет.');
}
// Товар узнаём по названию в кавычках и цвету: модель склоняет слова, но кавычки и цвет не меняет
const mentions = (text, name) => {
  const t = text.toLowerCase(), q = (name.match(/«(.+?)»/) || [])[1], color = (name.match(/цвет (\S+)/) || [])[1];
  return t.includes((q || name).toLowerCase()) && (!color || new RegExp(`цвет[а-я]*\\s+${color}`, 'i').test(t));
};
/** Вывод модели принимается, если каждое число в нём есть в расчёте, а к заказу советуют только то, что кончается */
function acceptConclusion(text, c) {
  const t = String(text ?? '').replace(/<think>[\s\S]*?<\/think>/g, '').replace(/[*_#`]/g, '').trim();
  if (t.length < 20) return { text: plainConclusion(c), by: 'шаблон', why: 'модель не ответила' };
  if (t.length > 420) return { text: plainConclusion(c), by: 'шаблон', why: 'слишком длинный ответ' };
  const known = new Set(); const put = n => { if (n != null) { known.add(String(Math.abs(n))); known.add(String(Math.round(Math.abs(n) / 1000))); } };
  [c.total, c.usual, c.change, c.qty, Number(c.day.slice(8)), Number(c.day.slice(0, 4))].forEach(put); c.shops.forEach(s => [s.sum, s.usual, s.change].forEach(put)); c.top.forEach(x => [x.sum, x.qty].forEach(put)); c.low.forEach(l => [l.left, l.days].forEach(put));
  for (const n of [...c.low, ...c.top].flatMap(x => x.name.match(/\d+/g) || [])) known.add(n);
  const alien = (t.replace(/(\d)[\s\u00a0](?=\d{3}\b)/g, '$1').match(/\d+(?:[.,]\d+)?/g) || []).filter(n => !known.has(n.replace(/[.,]0+$/, '')));
  if (alien.length) return { text: plainConclusion(c), by: 'шаблон', why: `в ответе модели числа не из расчёта: ${alien.join(', ')}` };
  const order = t.split(/(?<=[.!?])\s+/).filter(x => /заказ|закаж|пополн/i.test(x)).join(' ');
  if (order) {
    const extra = c.top.filter(x => !c.low.some(l => l.name === x.name) && mentions(order, x.name));
    if (extra.length) return { text: plainConclusion(c), by: 'шаблон', why: `советует заказать то, чего хватает: ${extra[0].name}` };
  }
  return { text: t, by: 'модель', why: '' };
}
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function message(c, concl) {
  const sign = n => n === null ? '' : n > 0 ? `, +${n}%` : n < 0 ? `, −${-n}%` : ', как обычно', L = [];
  L.push(`<b>Продажи, ${dayName(c.day)}</b>`, `${rub(c.total)}${c.change === null ? '' : ` (обычно ${rub(c.usual)}${sign(c.change)})`}`, '');
  for (const s of c.shops) L.push(s.silent ? `${esc(s.shop)}: нет данных` : `${esc(s.shop)}: ${rub(s.sum)}${sign(s.change)}`);
  L.push('', '<b>Лучше всего продавались</b>', ...c.top.map(t => `${esc(t.name)}: ${t.qty} шт., ${rub(t.sum)}`));
  const al = []; if (c.silent.length) al.push(`Не прислали данные: ${c.silent.map(esc).join(', ')}`);
  if (c.drop) al.push(`Продажи ниже обычного на ${-c.change}%`); else if (c.dropShops.length) al.push(`Просели точки: ${c.dropShops.map(esc).join(', ')}`);
  for (const l of c.low.slice(0, 5)) al.push(`${esc(l.name)}: осталось ${l.left} шт., хватит на ${l.days} ${plural(l.days, 'день', 'дня', 'дней')}`);
  if (al.length) L.push('', '<b>Обратите внимание</b>', ...al);
  if (c.problems.length) L.push('', `Не учтено строк с ошибками: ${c.problems.length} (${esc(c.problems.slice(0, 2).join('; '))}${c.problems.length > 2 ? ' и другие' : ''})`);
  L.push('', esc(concl.text)); return L.join('\n');
}
//--- ниже строки не попадают в n8n
export { RULES, parseCsv, addDays, rub, dayName, checkData, calc, promptFor, plainConclusion, acceptConclusion, message };
