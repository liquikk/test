// Правила записи на занятие. Чистые функции: одно занятие и команда на входе, новое занятие и сообщения на выходе.
// Этот же файл работает на сервере внутри транзакции и в браузере, в примере на сайте
export const MIN = 60e3, HOUR = 60 * MIN, HOLD = 10 * MIN, OFFER = 30 * MIN, LATE = 24 * HOUR, MAX = 4, ZONE = 'Europe/Moscow';
const fmt = o => new Intl.DateTimeFormat('ru-RU', { timeZone: ZONE, ...o });
export const when = t => `${fmt({ weekday: 'short', day: 'numeric', month: 'long' }).format(t)}, ${clock(t)}`;
export const clock = t => fmt({ hour: '2-digit', minute: '2-digit' }).format(t);
export const places = n => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'место' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 > 20) ? 'места' : 'мест'}`;
const fail = (code, text) => ({ ok: false, code, text }), live = (b, now) => b.status === 'booked' || (b.status === 'hold' && b.until > now), msg = (to, kind, text, at) => ({ to, kind, text, at });
export const newSession = (id, at, seats, extra = {}) => ({ id, at, seats, books: [], wait: [], sent: [], n: 0, ...extra });
/** Кто на каком месте: free, mine, hold (мои, ещё не подтверждены), taken. Место, предложенное человеку из очереди, остальные видят занятым */
export function map(s, user, now) { const m = Array.from({ length: s.seats }, (_, i) => { const b = s.books.find(b => b.seat === i && live(b, now)); return !b ? 'free' : b.user !== user ? 'taken' : b.status === 'hold' ? 'hold' : 'mine'; }); for (let k = reserved(s, now, user), i = 0; k > 0 && i < m.length; i++) if (m[i] === 'free') { m[i] = 'taken'; k--; } return m; }
export const free = (s, now) => s.seats - s.books.filter(b => live(b, now)).length - reserved(s, now);
/** Места, которые прямо сейчас предложены людям из очереди: остальным их не показываем как свободные */
const reserved = (s, now, except) => s.wait.filter(w => w.offer > now && w.user !== except).reduce((a, w) => a + w.want, 0);
const mine = (s, user, now) => s.books.filter(b => b.user === user && live(b, now));

export function act(s, cmd, now) {
  s = structuredClone(s); const out = [], { user, name = 'Гость' } = cmd, done = (text, more = {}) => ({ ok: true, text, session: s, out, ...more }); s.books = s.books.filter(b => b.status !== 'hold' || b.until > now);
  if (cmd.do !== 'cancel' && s.at <= now) return fail('past', 'Занятие уже началось. Выберите другое.');
  switch (cmd.do) {
    case 'hold': { // Нажали на место: держим десять минут, повторное нажатие отпускает
      const i = cmd.seat; if (!Number.isInteger(i) || i < 0 || i >= s.seats) return fail('seat', 'Такого места нет.'); const b = s.books.find(b => b.seat === i);
      if (b?.user === user) { if (b.status === 'booked') return fail('mine', 'Это место уже ваше.'); s.books = s.books.filter(x => x !== b); return done('Место отпущено.'); }
      if (b) return fail('taken', 'Это место только что заняли.' + (free(s, now) > 0 ? ' Выберите соседнее.' : '')); if (mine(s, user, now).length >= MAX) return fail('limit', `Один гость берёт до ${MAX} мест. Для большой компании напишите студии.`);
      if (s.seats - s.books.length - reserved(s, now, user) < 1) return fail('offered', 'Свободное место сейчас предложено человеку из очереди.'); const until = Math.min(now + HOLD, s.at); for (const x of s.books) if (x.user === user && x.status === 'hold') x.until = until; s.books.push({ seat: i, user, name, status: 'hold', at: now, until }); return done(`Держим место до ${clock(until)}.`); }
    case 'confirm': { // Второе нажатие и повтор запроса не создают вторую запись
      const seats = cmd.seats ?? [], m = s.books.filter(b => b.user === user); if (seats.length && seats.every(i => m.some(b => b.seat === i && b.status === 'booked'))) return done('Вы уже записаны.', { again: true });
      if (!seats.length) return fail('empty', 'Сначала выберите место.'); if (seats.some(i => !Number.isInteger(i) || i < 0 || i >= s.seats)) return fail('seat', 'Такого места нет.'); if (new Set([...m.map(b => b.seat), ...seats]).size > MAX) return fail('limit', `Один гость берёт до ${MAX} мест.`);
      const lost = seats.filter(i => s.books.some(b => b.seat === i && b.user !== user)); if (lost.length) return fail('taken', `Время вышло, и ${lost.length > 1 ? 'места' : 'место'} ${lost.map(i => i + 1).join(', ')} уже ${lost.length > 1 ? 'заняты' : 'занято'}. Запись не создана, выберите другое.`);
      if (s.seats - s.books.filter(b => !seats.includes(b.seat)).length - reserved(s, now, user) < seats.length) return fail('offered', 'Свободное место сейчас предложено человеку из очереди.');
      s.books = s.books.filter(b => !(b.user === user && b.status === 'hold')); for (const i of seats) if (!m.some(b => b.seat === i && b.status === 'booked')) s.books.push({ seat: i, user, name, status: 'booked', at: now }); s.wait = s.wait.filter(w => w.user !== user);
      const all = s.books.filter(b => b.user === user).length; out.push(msg(user, 'booked', `Вы записаны: «${s.title ?? 'Занятие'}», ${when(s.at)}. ${places(all)[0].toUpperCase() + places(all).slice(1)} за вами. Отменить можно за сутки.`, now), msg('studio', 'new', `${name}: ${places(seats.length)}, ${when(s.at)}. Свободно ${free(s, now)} из ${s.seats}.`, now)); return done('Вы записаны.'); }
    case 'cancel': {
      const b = s.books.filter(b => b.user === user && b.status === 'booked'); if (!b.length) return fail('none', 'У вас нет записи на это занятие.'); if (s.at - now < LATE) { if (!s.sent.includes('late:' + user)) { s.sent.push('late:' + user); out.push(msg('studio', 'late', `${name} просит отменить запись меньше чем за сутки: ${when(s.at)}, ${places(b.length)}. Решите сами.`, now)); } return { ...fail('late', 'До занятия меньше суток. Передали просьбу студии, вам ответит человек.'), session: s, out }; }
      s.books = s.books.filter(x => x.user !== user); out.push(msg(user, 'cancelled', `Запись на ${when(s.at)} отменена.`, now), msg('studio', 'cancel', `${name}: отмена, ${places(b.length)}, ${when(s.at)}.`, now)); offer(s, now, out); return done('Запись отменена.'); }
    case 'wait': { const want = Math.min(MAX, Math.max(1, cmd.want | 0 || 1)); if (s.wait.some(w => w.user === user)) return done('Вы уже в очереди.', { again: true }); if (mine(s, user, now).length) return fail('mine', 'Вы уже записаны на это занятие.'); if (free(s, now) >= want) return fail('free', 'Места есть, очередь не нужна.'); s.wait.push({ user, name, want, at: now, offer: 0 }); return done(`Вы в очереди, номер ${s.wait.length}. Напишем, если место освободится.`); }
    case 'leave': s.wait = s.wait.filter(w => w.user !== user); offer(s, now, out); return done('Вы вышли из очереди.');
  } return fail('unknown', 'Неизвестная команда.');
}
/** Предлагает свободные места первому в очереди, кому их хватает. Ответить нужно за полчаса */
function offer(s, now, out) { for (const w of s.wait) { if (w.offer || s.at - now < HOUR) continue; if (s.seats - s.books.filter(b => live(b, now)).length - reserved(s, now) < w.want) continue; w.offer = Math.min(now + OFFER, s.at); out.push(msg(w.user, 'offer', `Освободилось: ${when(s.at)}. ${places(w.want)[0].toUpperCase() + places(w.want).slice(1)} за вами до ${clock(w.offer)}.`, now)); } }
/** Вызывается раз в минуту: снимает брони, двигает очередь, шлёт напоминания. Повторный вызов ничего не дублирует */
export function tick(s, now) {
  s = structuredClone(s); const out = []; s.books = s.books.filter(b => b.status !== 'hold' || b.until > now); for (const w of s.wait.filter(w => w.offer && w.offer <= now)) out.push(msg(w.user, 'missed', `Место на ${when(s.at)} перешло следующему в очереди.`, now)); s.wait = s.wait.filter(w => !w.offer || w.offer > now); offer(s, now, out);
  const left = s.at - now, people = [...new Set(s.books.filter(b => b.status === 'booked').map(b => b.user))];
  for (const [key, on, text] of [['day', left <= 24 * HOUR && left > 3 * HOUR, `Завтра`], ['soon', left <= 2 * HOUR && left > 0, `Скоро`]]) if (on) for (const u of people) { const k = `${key}:${u}`; if (s.sent.includes(k)) continue; const b = s.books.filter(b => b.user === u && b.status === 'booked'); if (key === 'day' && now - Math.max(...b.map(b => b.at)) < 3 * HOUR) continue; s.sent.push(k); out.push(msg(u, key, key === 'day' ? `Напоминаем: «${s.title ?? 'Занятие'}», ${when(s.at)}. ${places(b.length)[0].toUpperCase() + places(b.length).slice(1)}. Фартук дадим.` : `Ждём вас в ${clock(s.at)}. Краски уже на столе.`, now)); }
  return { session: s, out };
}
