// Кому, когда и какое письмо. Чистая функция: на входе события клиента и время, на выходе письмо или причина молчания.
const H = 36e5, D = 24 * H;
export const RULES = { gapDays: 3, savedAfterHours: 3, savedMaxDays: 7, checkAfterDays: 10, returnDays: 14, quiet: [21, 9], campaign: ['2026-12-01', '2026-12-19'] };
export const LETTERS = { gift: 'Подарок', saved: 'Собранный кит', sleep: 'Инструкция', check: 'Первые ночи' };
const SERVICE = new Set(['sleep']); // служебное письмо по заказу уходит и без согласия на рекламу

const hour = (t, tz) => Number(new Intl.DateTimeFormat('ru-RU', { hour: 'numeric', hour12: false, timeZone: tz }).format(t));
export const isQuiet = (t, tz = 'Europe/Moscow') => { const h = hour(t, tz); return h >= RULES.quiet[0] || h < RULES.quiet[1]; };

/** contact: { tz, events: [{ type, at, data }], sent: [{ letter, at, key }] }. at в миллисекундах */
export function next(contact, now) {
  const E = contact.events.filter(e => e.at <= now).sort((a, b) => a.at - b.at), S = contact.sent ?? [], last = t => E.findLast(e => e.type === t), after = (t, x) => E.some(e => e.type === t && e.at >= x), was = k => S.some(s => s.key === k), no = why => ({ letter: null, why });
  const consent = last('consent'), off = last('unsubscribed'), ads = consent && (!off || off.at < consent.at), out = [];
  const dl = last('delivered'); if (dl && now - dl.at < 3 * D && !was('sleep:' + dl.at)) out.push({ letter: 'sleep', key: 'sleep:' + dl.at, why: 'Посылку получили, пора рассказать про таймер', data: dl.data });
  const trouble = dl && (after('returned', dl.at) || after('complaint', dl.at));
  if (dl && now - dl.at >= RULES.checkAfterDays * D && now - dl.at < (RULES.returnDays - 1) * D && !trouble && !was('check:' + dl.at)) out.push({ letter: 'check', key: 'check:' + dl.at, why: 'Прошло 10 дней, ещё можно вернуть', data: { ...dl.data, returnUntil: dl.at + RULES.returnDays * D } });
  const cf = last('configured'); if (cf && now - cf.at >= RULES.savedAfterHours * H && now - cf.at < RULES.savedMaxDays * D && !after('bought', cf.at) && !S.some(s => s.letter === 'saved' && s.at > now - 30 * D)) out.push({ letter: 'saved', key: 'saved:' + cf.at, why: 'Собрал кита и не заказал', data: cf.data });
  const day = new Date(now).toISOString().slice(0, 10); if (day >= RULES.campaign[0] && day <= RULES.campaign[1] && !last('bought') && !was('gift:2026')) out.push({ letter: 'gift', key: 'gift:2026', why: 'Новогодняя рассылка, ещё ничего не покупал' });
  if (!out.length) return no(trouble ? 'Был возврат или жалоба: с просьбами об отзыве не лезем' : 'Повода писать нет');
  const allowed = out.filter(o => SERVICE.has(o.letter) || ads); if (!allowed.length) return no(off ? 'Клиент отписался' : 'Нет согласия на рассылку');
  const o = allowed[0]; if (isQuiet(now, contact.tz)) return no('Ночь у клиента, письмо уйдёт после 9 утра');
  const prev = S.filter(s => !SERVICE.has(s.letter)).reduce((a, s) => Math.max(a, s.at), 0); if (!SERVICE.has(o.letter) && now - prev < RULES.gapDays * D) return no('Недавно уже писали, ждём три дня');
  return o;
}
/** Проживает отрезок времени по часу и собирает письма. Нужна проверкам и демо */
export function live(contact, from, to, step = H) { const c = { ...contact, sent: [...(contact.sent ?? [])] }; for (let t = from; t <= to; t += step) { const r = next(c, t); if (r.letter) c.sent.push({ letter: r.letter, at: t, key: r.key, why: r.why, data: r.data }); } return c.sent; }
