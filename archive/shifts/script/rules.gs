// Правила графика. Здесь нет обращений к Google и Telegram, поэтому файл одинаково работает в таблице, в проверках и в демо.
const SHOPS = { 'С': 'Садовая', 'Л': 'Лесная' };

/** «С 10-20» → смена, «болеет С 10-20» → дыра в графике, «отпуск» → человека нет, пусто → свободен */
function parseCell(raw) {
  const t = String(raw ?? '').trim().replace(/[–—]/g, '-').replace(/\s+/g, ' ');
  if (!t) return { kind: 'free' };
  const m = t.match(/^(болеет )?([СЛ]) (\d{1,2})-(\d{1,2})$/i);
  if (m) { const from = +m[3], to = +m[4]; if (from < to && to <= 24) return { kind: m[1] ? 'hole' : 'shift', shop: m[2].toUpperCase(), from, to }; }
  if (/^(отпуск|болеет|нельзя)$/i.test(t)) return { kind: 'away', why: t.toLowerCase() };
  return { kind: 'bad', text: t };
}
const cellText = s => `${s.shop} ${s.from}-${s.to}`;

/** Смены одного человека по порядку. days: номера дней, row: ячейки, extra: смена, которую примеряем */
function shiftsOf(row, days, extra) {
  const out = []; row.forEach((c, i) => { const p = parseCell(c); if (p.kind === 'shift') out.push({ day: days[i], from: p.from, to: p.to, shop: p.shop }); });
  if (extra) out.push(extra); return out.sort((a, b) => a.day - b.day || a.from - b.from);
}
const start = s => s.day * 24 + s.from, end = s => s.day * 24 + s.to;
const monday = day => day - (day + 3) % 7; // 1 января 1970 года был четверг

/** Почему человеку нельзя поставить эту смену. Пустой список значит «можно» */
function whyNot(person, shift, row, days, rules) {
  const no = [], i = days.indexOf(shift.day), here = parseCell(row[i]);
  if (!person.ask) no.push('замены не берёт');
  if (!person.shops.includes(shift.shop)) no.push(`не работает на точке ${SHOPS[shift.shop]}`);
  if (here.kind === 'shift') no.push('уже работает в этот день'); if (here.kind === 'hole' || here.why === 'болеет') no.push('болеет'); if (here.why === 'отпуск') no.push('в отпуске'); if (here.why === 'нельзя') no.push('в этот день не может');
  if (no.length) return no;
  const S = shiftsOf(row, days, shift), k = S.indexOf(shift), prev = S[k - 1], next = S[k + 1];
  if (prev && start(shift) - end(prev) < rules.rest) no.push(`после прошлой смены отдых ${start(shift) - end(prev)} ч, нужно ${rules.rest}`);
  if (next && start(next) - end(shift) < rules.rest) no.push(`до следующей смены отдых ${start(next) - end(shift)} ч, нужно ${rules.rest}`);
  const w = monday(shift.day), week = S.filter(s => s.day >= w && s.day < w + 7), hours = week.reduce((a, s) => a + s.to - s.from, 0);
  if (hours > rules.week) no.push(`вышло бы ${hours} ч за неделю, можно ${rules.week}`);
  let run = 1; for (let d = shift.day - 1; S.some(s => s.day === d); d--) run++; for (let d = shift.day + 1; S.some(s => s.day === d); d++) run++;
  if (run > rules.row) no.push(`вышло бы ${run} ${plural(run, 'смена', 'смены', 'смен')} подряд`);
  const gap = longestRest(week, w); if (gap < rules.weekly) no.push(`за неделю не осталось ${rules.weekly} ч отдыха подряд`);
  return no;
}
/** Самый длинный отдых за календарную неделю. Воскресный вечер и утро понедельника считаются */
function longestRest(week, w) { let best = 0, at = w * 24; for (const s of week) { best = Math.max(best, start(s) - at); at = end(s); } return Math.max(best, (w + 7) * 24 - at); }

/** Кого звать первым: у кого меньше часов на этой неделе, потом кто дольше не выручал */
function candidates(shift, people, grid, days, rules) {
  const w = monday(shift.day), yes = [], no = [];
  people.forEach(p => { const row = grid[p.name] ?? days.map(() => ''), reasons = whyNot(p, shift, row, days, rules); if (reasons.length) return no.push({ name: p.name, why: reasons.join(', ') });
    yes.push({ name: p.name, hours: shiftsOf(row, days).filter(s => s.day >= w && s.day < w + 7).reduce((a, s) => a + s.to - s.from, 0), last: p.last ?? 0 }); });
  yes.sort((a, b) => a.hours - b.hours || a.last - b.last || a.name.localeCompare(b.name)); return { yes, no };
}
/** Ночью людей не будим. Если до смены меньше трёх часов, спрашиваем всех сразу */
function wave(search, hour, left, rules) {
  if (hour < rules.dayFrom || hour >= rules.dayTo) return 0;
  return left <= rules.urgent ? Infinity : rules.batch;
}
function plural(n, one, few, many) { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a > 1 && a < 5 && (b < 12 || b > 14) ? few : many; }
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'], WEEK = ['понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота', 'воскресенье'];
function dayName(day) { const d = new Date(day * 864e5); return `${WEEK[(day + 3) % 7]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; }
const shiftName = s => `${dayName(s.day)}, ${SHOPS[s.shop]}, с ${s.from} до ${s.to}`;
