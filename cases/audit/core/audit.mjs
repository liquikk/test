// Что автоматизировать первым. Чистая функция: процессы на входе, деньги, часы и решение на выходе
export const BASE = { rate: 450, build: 1500, months: 12 };
/** p: { name, minutes, times, errors, errorCost, share, control, hours, service, stable, digital, judgement }
 *  minutes на один раз, times в месяц, share какую долю возьмёт робот (0..1), control минут на проверку одного раза, hours на внедрение, service ₽ в месяц */
export function clean(p) { const n = (v, a, b, d = 0) => { const x = Number(v); return Number.isFinite(x) ? Math.min(b, Math.max(a, x)) : d; }; return { name: String(p.name ?? '').slice(0, 60) || 'Без названия', minutes: n(p.minutes, 0, 2400), times: n(p.times, 0, 100000), errors: n(p.errors, 0, 10000), errorCost: n(p.errorCost, 0, 1e6), share: n(p.share, 0, 1, .5), control: n(p.control, 0, 240), hours: n(p.hours, 0, 2000), service: n(p.service, 0, 1e6), stable: p.stable !== false, digital: p.digital !== false, judgement: !!p.judgement, link: /^\.\.\/[\w-]+\/$/.test(p.link ?? '') ? p.link : '' }; }
export function count(raw, base = BASE) {
  const p = { ...clean(raw), id: raw.id }, at = k => { const share = Math.min(.95, p.share * k), now = p.minutes * p.times / 60, after = now * (1 - share) + p.control * p.times / 60, lost = p.errors * p.errorCost, save = (now - after) * base.rate + lost * share - p.service, cost = p.hours * base.build * (k < 1 ? 1.5 : k > 1 ? .85 : 1); return { now, after, free: now - after, save, cost, payback: save > 0 ? cost / save : Infinity }; };
  const mid = at(1), low = at(.7), high = at(1.15), d = decide(p, mid, low); return { ...p, ...mid, low, high, ...d };
}
function decide(p, m, low) {
  const V = (verdict, why) => ({ verdict, why });
  if (!p.times || !p.minutes) return V('none', 'Нет данных: сколько раз в месяц и сколько минут');
  if (p.judgement) return V('leave', 'Здесь платят за разговор и опыт. Робот может подготовить цифры, решает человек');
  if (!p.stable) return V('order', 'Каждый делает по-своему. Сначала договориться об одном порядке, иначе робот закрепит беспорядок');
  if (!p.digital) return V('order', 'Данные живут на бумаге или в голове. Сначала перенести их в таблицу');
  if (m.save <= 0) return V('leave', 'Обслуживание дороже, чем сберегаемое время');
  if (m.payback > 12) return V('leave', m.payback > 60 ? 'Не окупится и за пять лет' : `Окупится через ${months(m.payback)}. За это время процесс изменится`);
  if (low.payback <= 6) return V('first', `Даже при плохом раскладе вернёт деньги за ${months(low.payback)}`);
  return V('next', `Окупится за ${months(m.payback)}, при плохом раскладе за ${Number.isFinite(low.payback) ? months(low.payback) : 'неизвестный срок'}`);
}
export const months = x => { const n = Math.max(1, Math.ceil(x)); return n > 60 ? 'больше пяти лет' : `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'месяц' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'месяца' : 'месяцев'}`; };
export const VERDICT = { first: 'Начать с этого', next: 'Взять следом', order: 'Сначала навести порядок', leave: 'Не трогать', none: 'Не хватает данных' };
const RANK = { first: 0, next: 1, order: 2, leave: 3, none: 4 };
/** План: порядок, часы и деньги нарастающим итогом. В расчёт идут только «начать» и «следом» */
export function plan(list, base = BASE) {
  const rows = list.map(p => count(p, base)).sort((a, b) => RANK[a.verdict] - RANK[b.verdict] || a.payback - b.payback || b.free - a.free), go = rows.filter(r => ['first', 'next'].includes(r.verdict)), sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
  const T = { now: sum(rows, r => r.now), free: sum(go, r => r.free), save: sum(go, r => r.save), cost: sum(go, r => r.cost), low: sum(go, r => Math.max(0, r.low.save)), high: sum(go, r => r.high.save), lowCost: sum(go, r => r.low.cost) };
  let done = 0; const cash = []; let bal = 0; for (let m = 0, i = 0, left = go[0]?.cost ?? 0; m <= base.months; m++) { cash.push(Math.round(bal)); bal += sum(go.slice(0, done), r => r.save); let budget = 40 * base.build; while (i < go.length && budget > 0) { const pay = Math.min(left, budget); bal -= pay; left -= pay; budget -= pay; if (left <= 0) { i++; done = i; left = go[i]?.cost ?? 0; } } }
  return { rows, go, total: { ...T, payback: T.save > 0 ? T.cost / T.save : Infinity }, cash };
}
