// Что сделать сегодня. Чистые функции: карточки и время на входе, список дел на выходе
const D = 864e5; export const day = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
export const RULES = { remind: 4, giveUp: 6, afterTalk: 2, saved: 2 };
export const STATUS = { saved: 'Отложена', sent: 'Жду ответа', talk: 'Переписка', test: 'Тестовое', interview: 'Созвон', offer: 'Предложение', closed: 'Закрыта' };
const off = d => [0, 6].includes(d.getDay()) || (d.getMonth() === 0 && d.getDate() <= 8);
/** Сколько рабочих дней прошло между датами. Выходные и 1–8 января не считаются */
export function workdays(a, b) { let n = 0; const d = new Date(day(a)), e = day(b); while (d.getTime() < e) { d.setDate(d.getDate() + 1); if (!off(d)) n++; } return n; }
/** card: { id, title, company, status, events: [{ type, at, due? }] }. Типы событий совпадают со статусами, плюс remind и thanks */
export function action(c, now) {
  const E = [...c.events].sort((a, b) => a.at - b.at), last = t => E.findLast(e => e.type === t), at = t => last(t)?.at, w = t => workdays(t, now), hm = t => new Date(t).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  const due = last(c.status)?.due, left = due && Math.round((day(due) - day(now)) / D);
  if (c.status === 'interview' && due) { if (due > now && left <= 1) return { rank: left ? 2 : 0, do: `Созвон ${left ? 'завтра' : 'сегодня'} в ${hm(due)}`, why: 'Перечитайте вакансию и откройте свои работы', hot: true }; if (due <= now && w(due) >= RULES.afterTalk && !(at('thanks') > due)) return { rank: 3, do: 'Спросить о решении', why: `Созвон был ${days(w(due))} назад`, type: 'thanks', letter: 'after' }; if (at('thanks') > due && w(at('thanks')) >= RULES.giveUp) return { rank: 6, do: 'Закрыть', why: 'После созвона так и не ответили', type: 'closed' }; return null; }
  if (c.status === 'test' && due) { if (left < 0) return { rank: 1, do: 'Сдать тестовое или попросить перенос', why: `Срок прошёл ${Math.abs(left)} дн. назад`, hot: true }; if (left <= 1) return { rank: 1, do: 'Сдать тестовое', why: left ? 'Срок завтра' : 'Срок сегодня', hot: true }; return null; }
  if (c.status === 'offer') return { rank: 2, do: 'Ответить на предложение', why: `Ждут ответа ${days(w(at('offer')))}`, hot: true };
  if (c.status === 'sent') { const r = at('remind'), s = at('sent'); if (r > s) return w(r) >= RULES.giveUp ? { rank: 6, do: 'Закрыть и не ждать', why: `Напоминание осталось без ответа, прошло ${days(w(r))}`, type: 'closed' } : null; return w(s) >= RULES.remind ? { rank: 4, do: 'Напомнить о себе', why: `Молчат ${days(w(s))}`, type: 'remind', letter: 'remind' } : null; }
  if (c.status === 'talk') { const l = E.at(-1).at; return w(l) >= RULES.remind ? { rank: 4, do: 'Продолжить переписку', why: `Тишина ${days(w(l))}`, type: 'remind', letter: 'remind' } : null; }
  if (c.status === 'saved') return w(at('saved')) >= RULES.saved ? { rank: 5, do: 'Откликнуться или убрать', why: `Лежит ${days(w(at('saved')))}`, type: 'sent' } : null;
  return null;
}
export const days = n => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'рабочий день' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'рабочих дня' : 'рабочих дней'}`;
export const today = (cards, now) => cards.map(c => ({ card: c, ...action(c, now) })).filter(a => a.do).sort((a, b) => a.rank - b.rank || a.card.events[0].at - b.card.events[0].at);
/** Нижняя и верхняя граница доли по Уилсону: на десяти откликах «30 %» может значить и 11, и 60 */
export function wilson(k, n, z = 1.96) { if (!n) return [0, 1]; const p = k / n, q = 1 + z * z / n, c = p + z * z / (2 * n), s = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)); return [Math.max(0, (c - s) / q), Math.min(1, (c + s) / q)]; }
const answered = c => c.events.some(e => ['talk', 'test', 'interview', 'offer'].includes(e.type)) || c.events.some(e => e.type === 'closed' && e.by === 'them');
export function compare(cards) {
  const g = {}; for (const c of cards) if (c.letter && c.events.some(e => e.type === 'sent')) { const x = g[c.letter] ??= { letter: c.letter, sent: 0, got: 0 }; x.sent++; if (answered(c)) x.got++; }
  const rows = Object.values(g).map(x => ({ ...x, share: x.got / x.sent, range: wilson(x.got, x.sent) })).sort((a, b) => b.share - a.share);
  if (rows.length < 2) return { rows, verdict: 'Чтобы сравнить письма, нужны хотя бы два варианта.' };
  const [a, b] = rows; return { rows, winner: a.range[0] > b.range[1] ? a.letter : null, verdict: a.range[0] > b.range[1] ? `Письмо «${a.letter}» работает лучше: разница больше случайной.` : `Рано выбирать. При таком числе откликов разница может быть случайной.` };
}
export const letters = {
  remind: c => `Здравствуйте! Пишу по вакансии «${c.title}», отклик отправлен несколько дней назад. Она ещё открыта? Могу за день показать решение одной вашей задачи.`,
  after: c => `Здравствуйте! Спасибо за разговор о вакансии «${c.title}». Подскажите, когда ждать решения? Если нужны ещё примеры работ, пришлю сегодня.`
};
