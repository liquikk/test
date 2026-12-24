// Связь с таблицей и Telegram. Вставьте оба файла в «Расширения → Apps Script», заполните свойства скрипта и один раз запустите install.
const SHEETS = {
  'График': [['Сотрудник']],
  'Люди': [['Имя', 'Telegram', 'Точки', 'Звать на замены', 'Выручал']],
  'Правила': [['Правило', 'Значение', 'Зачем'], ['Часов в неделю', 40, 'Обычная рабочая неделя'], ['Отдых между сменами, ч', 11, 'Чтобы не выходить с закрытия на открытие'], ['Смен подряд', 5, 'Шестая подряд уже тяжёлая'], ['Отдых раз в неделю, ч', 42, 'Статья 110 Трудового кодекса'], ['Спрашивать за раз', 2, 'Остальных не беспокоим'], ['Ждать ответа, мин', 20, 'Потом спрашиваем следующих'], ['Писать с', 8, 'Раньше все спят'], ['Писать до', 22, ''], ['Срочно, если до смены, ч', 3, 'Спросить всех сразу и позвать старшего'], ['Чат старшего', '', 'Номер подскажет бот']],
  'Поиск': [['Номер', 'День', 'Точка', 'С', 'До', 'Кто не выйдет', 'Состояние', 'Спросили', 'Отказались', 'Следующая волна', 'Кто вышел']],
  'Журнал': [['Когда', 'Что случилось']],
};
const prop_ = k => PropertiesService.getScriptProperties().getProperty(k), sheet_ = n => SpreadsheetApp.getActive().getSheetByName(n), zone_ = () => SpreadsheetApp.getActive().getSpreadsheetTimeZone();
const dayOf_ = d => { const [y, m, n] = Utilities.formatDate(d, zone_(), 'yyyy-MM-dd').split('-').map(Number); return Date.UTC(y, m - 1, n) / 864e5; };
const nowHour_ = () => { const d = new Date(), [h, m] = Utilities.formatDate(d, zone_(), 'HH:mm').split(':').map(Number); return { day: dayOf_(d), hour: h + m / 60, at: dayOf_(d) * 24 + h + m / 60 }; };
const isDate_ = v => Object.prototype.toString.call(v) === '[object Date]';
const list_ = v => String(v ?? '').split(',').map(s => s.trim()).filter(Boolean);
function log_(text) { sheet_('Журнал').appendRow([new Date(), text]); }

/** Читает таблицу один раз за запуск: каждое обращение к Google занимает доли секунды */
function load_() {
  const g = sheet_('График').getDataRange().getValues(), p = sheet_('Люди').getDataRange().getValues().slice(1), r = Object.fromEntries(sheet_('Правила').getDataRange().getValues().slice(1).map(x => [x[0], x[1]])), days = g[0].slice(1).map(d => isDate_(d) ? dayOf_(d) : null), grid = {}, rowOf = {};
  g.slice(1).forEach((x, i) => { if (x[0]) { grid[x[0]] = x.slice(1); rowOf[x[0]] = i + 2; } });
  const n = (k, d) => { const v = Number(r[k]); return r[k] === '' || !Number.isFinite(v) ? d : v; };
  return { days, grid, rowOf, people: p.filter(x => x[0]).map((x, i) => ({ name: x[0], chat: String(x[1] || ''), shops: list_(x[2]), ask: String(x[3]).trim().toLowerCase() !== 'нет', last: isDate_(x[4]) ? x[4].getTime() : 0, row: i + 2 })),
    rules: { week: n('Часов в неделю', 40), rest: n('Отдых между сменами, ч', 11), row: n('Смен подряд', 5), weekly: n('Отдых раз в неделю, ч', 42), batch: n('Спрашивать за раз', 2), wait: n('Ждать ответа, мин', 20), dayFrom: n('Писать с', 8), dayTo: n('Писать до', 22), urgent: n('Срочно, если до смены, ч', 3) }, senior: String(r['Чат старшего'] || ''),
    searches: sheet_('Поиск').getDataRange().getValues().slice(1).map((x, i) => ({ row: i + 2, id: x[0], day: isDate_(x[1]) ? dayOf_(x[1]) : null, shop: x[2], from: x[3], to: x[4], who: x[5], state: x[6], asked: list_(x[7]), said: list_(x[8]), next: isDate_(x[9]) ? x[9].getTime() : 0, done: x[10] })) };
}
function save_(s) { sheet_('Поиск').getRange(s.row, 7, 1, 5).setValues([[s.state, s.asked.join(', '), s.said.join(', '), s.next ? new Date(s.next) : '', s.done || '']]); }
function setCell_(T, name, day, text) { sheet_('График').getRange(T.rowOf[name], T.days.indexOf(day) + 2).setValue(text); T.grid[name][T.days.indexOf(day)] = text; }

/** Отправка: три попытки. false значит, что человек не получил сообщение */
function send_(chat, text, buttons, quiet) {
  if (!chat) return false; const body = { chat_id: chat, text, disable_notification: !!quiet }; if (buttons) body.reply_markup = { inline_keyboard: buttons.map(r => r.map(([t, d]) => ({ text: t, callback_data: d }))) };
  for (let i = 0; i < 3; i++) {
    let r; try { r = UrlFetchApp.fetch(`https://api.telegram.org/bot${prop_('BOT_TOKEN')}/sendMessage`, { method: 'post', contentType: 'application/json', payload: JSON.stringify(body), muteHttpExceptions: true }); } catch (e) { Utilities.sleep(1000 * (i + 1)); continue; }
    const c = r.getResponseCode(); if (c === 200) return true; if (c === 400 || c === 403) return false;
    let wait = 1; try { wait = JSON.parse(r.getContentText()).parameters?.retry_after ?? 1; } catch (e) { /* ответ не JSON */ } Utilities.sleep(Math.min(wait, 20) * 1000);
  }
  return false;
}
/** Старшему сообщение должно дойти обязательно: если Telegram лежит, повторим при следующем запуске */
function senior_(T, text, quiet) { if (send_(T.senior, text, null, quiet)) return; const q = JSON.parse(prop_('QUEUE') || '[]'); q.push(text); PropertiesService.getScriptProperties().setProperty('QUEUE', JSON.stringify(q.slice(-20))); log_('Не дошло старшему, повторим: ' + text); }

/** Вход от Telegram. HtmlService нужен, потому что ContentService отвечает переадресацией и Telegram шлёт то же самое снова */
function doPost(e) {
  const ok = HtmlService.createHtmlOutput('ok'); if (!prop_('KEY') || e?.parameter?.key !== prop_('KEY')) return ok;
  let u; try { u = JSON.parse(e.postData.contents); } catch (x) { return ok; }
  const lock = LockService.getScriptLock(); lock.waitLock(25000);
  try { const c = CacheService.getScriptCache(), k = 'u' + u.update_id; if (c.get(k)) return ok; handle_(u); c.put(k, '1', 21600); } catch (x) { log_('Ошибка: ' + x.message); } finally { lock.releaseLock(); }
  return ok;
}
function handle_(u) {
  const m = u.message, q = u.callback_query, chat = String(m?.chat?.id ?? q?.message?.chat?.id ?? ''); if (!chat || (m && m.chat.type !== 'private')) return;
  if (q) UrlFetchApp.fetch(`https://api.telegram.org/bot${prop_('BOT_TOKEN')}/answerCallbackQuery`, { method: 'post', contentType: 'application/json', payload: JSON.stringify({ callback_query_id: q.id }), muteHttpExceptions: true });
  const T = load_(), me = T.people.find(p => p.chat === chat); if (!me) return send_(chat, `Вас нет в графике. Передайте старшему этот номер: ${chat}`);
  const [cmd, arg] = String(q?.data ?? '').split(':'), n = nowHour_(), ahead = shiftsOf(T.grid[me.name] ?? [], T.days).filter(s => start(s) > n.at);
  if (cmd === 'sick') { const s = ahead.find(x => x.day === +arg); return s ? send_(chat, `Снять вас со смены?\n${cap_(shiftName(s))}`, [[['Да, не смогу', `off:${s.day}`]], [['Нет, выйду', 'stay']]]) : send_(chat, 'Этой смены у вас уже нет.'); }
  if (cmd === 'off') { const s = ahead.find(x => x.day === +arg); return s ? open_(T, me, s) : send_(chat, 'Этой смены у вас уже нет.'); }
  if (cmd === 'stay') return send_(chat, 'Хорошо, смена остаётся за вами.');
  if (cmd === 'yes' || cmd === 'no' || cmd === 'back') { const s = T.searches.find(x => String(x.id) === arg); return s ? { yes: take_, no: refuse_, back: back_ }[cmd](T, me, s) : undefined; }
  if (/не смогу|заболел|болею/i.test(m?.text ?? '')) return ahead.length ? send_(chat, 'На какую смену не выйдете?', ahead.slice(0, 7).map(s => [[shiftName(s), `sick:${s.day}`]])) : send_(chat, 'Впереди у вас нет смен.');
  send_(chat, ahead.length ? 'Ваши смены:\n' + ahead.slice(0, 7).map(s => cap_(shiftName(s))).join('\n') + '\n\nНе получается выйти? Напишите «не смогу».' : 'Впереди у вас нет смен.');
}
const cap_ = s => s[0].toUpperCase() + s.slice(1);

/** Человек не выйдет: дыра в графике, начинаем искать */
function open_(T, me, s) {
  setCell_(T, me.name, s.day, 'болеет ' + cellText(s)); const id = Math.max(0, ...T.searches.map(x => +x.id || 0)) + 1, d = sheet_('График').getRange(1, T.days.indexOf(s.day) + 2).getValue();
  sheet_('Поиск').appendRow([id, d, s.shop, s.from, s.to, me.name, 'ищем', '', '', new Date(), '']); const S = { row: T.searches.length + 2, id, day: s.day, shop: s.shop, from: s.from, to: s.to, who: me.name, state: 'ищем', asked: [], said: [], next: 0, done: '' }; T.searches.push(S);
  log_(`${me.name} не выйдет: ${shiftName(s)}`); send_(me.chat, `Вы сняты со смены: ${shiftName(s)}. Выздоравливайте, замену ищу я.`, [[['Всё-таки выйду', `back:${id}`]]]); step_(T, S);
}
/** Один шаг поиска: спросить следующих или позвать старшего */
function step_(T, S) {
  const n = nowHour_(), shift = { day: S.day, shop: S.shop, from: S.from, to: S.to }, left = start(shift) - n.at, C = candidates(shift, T.people, T.grid, T.days, T.rules), fresh = C.yes.filter(c => !S.asked.includes(c.name));
  if (left <= 0) { S.state = 'не нашли'; save_(S); return senior_(T, `Смена началась без замены: ${shiftName(shift)}. Не выйдет: ${S.who}.`); }
  let size = wave(S, n.hour, left, T.rules);
  if (!size) { if (S.state === 'ищем') { S.state = 'ждём утра'; senior_(T, `${S.who} не выйдет: ${shiftName(shift)}. Сейчас поздно, людей спрошу в ${T.rules.dayFrom}:00.`, true); } const up = Math.floor(n.at / 24) * 24 + T.rules.dayFrom + (n.hour >= T.rules.dayTo ? 24 : 0); S.next = Date.now() + (up - n.at) * 36e5; return save_(S); }
  if (S.state === 'ждём утра') S.state = 'ищем';
  let sent = 0; for (const c of fresh) { if (sent >= size) break; const p = T.people.find(x => x.name === c.name); S.asked.push(c.name);
    if (send_(p.chat, `Нужна замена: ${shiftName(shift)}.\nВыйдете?`, [[['Выйду', `yes:${S.id}`], ['Не могу', `no:${S.id}`]]])) sent++; else { S.said.push(c.name); log_(`${c.name}: сообщение не дошло, спрашиваю следующего`); } }
  const waiting = S.asked.filter(x => !S.said.includes(x));
  if (sent) { S.next = Date.now() + T.rules.wait * 6e4; if (size === Infinity && S.state === 'ищем') { S.state = 'срочно'; senior_(T, `Срочно: ${shiftName(shift)}, до начала меньше ${T.rules.urgent} ч. Спросил всех, кому можно выйти: ${S.asked.join(', ')}.`); } return save_(S); }
  if (S.state !== 'нужен старший') { S.state = 'нужен старший'; senior_(T, `Замены пока нет: ${shiftName(shift)}.\n${waiting.length ? `Молчат: ${waiting.join(', ')}.\n` : ''}${S.said.length ? `Не могут: ${S.said.join(', ')}.\n` : ''}Не спрашивал:\n${C.no.filter(x => x.name !== S.who).map(x => `${x.name}: ${x.why}`).join('\n') || 'таких нет'}`); }
  S.next = Date.now() + T.rules.wait * 6e4; save_(S);
}
const closed_ = S => ['нашли', 'отбой', 'не нашли'].includes(S.state);
function take_(T, me, S) {
  if (S.done === me.name) return send_(me.chat, 'Вы уже записаны на эту смену.'); if (closed_(S)) return send_(me.chat, 'Уже не нужно, но спасибо.'); if (!S.asked.includes(me.name)) return;
  const shift = { day: S.day, shop: S.shop, from: S.from, to: S.to }, no = whyNot(me, shift, T.grid[me.name], T.days, T.rules); if (no.length) { if (!S.said.includes(me.name)) S.said.push(me.name); save_(S); return send_(me.chat, `Пока вы думали, график изменился. Поставить вас нельзя: ${no.join(', ')}.`); }
  S.state = 'нашли'; S.done = me.name; save_(S); setCell_(T, me.name, S.day, cellText(shift)); setCell_(T, S.who, S.day, 'болеет'); sheet_('Люди').getRange(me.row, 5).setValue(new Date()); log_(`Замена: вместо ${S.who} выйдет ${me.name}. ${cap_(shiftName(shift))}`);
  send_(me.chat, `Спасибо! Смена ваша: ${shiftName(shift)}. График уже исправлен.`); S.asked.filter(x => x !== me.name && !S.said.includes(x)).forEach(x => send_(T.people.find(p => p.name === x)?.chat, `Замена на ${dayName(S.day)} уже нашлась. Спасибо!`)); senior_(T, `Замена есть: ${shiftName(shift)}.\nНе выйдет: ${S.who}.\nВыйдет: ${me.name}.`);
}
function refuse_(T, me, S) { if (closed_(S) || !S.asked.includes(me.name) || S.said.includes(me.name)) return; S.said.push(me.name); send_(me.chat, 'Понятно, спрошу других.'); if (S.asked.every(x => S.said.includes(x))) step_(T, S); else save_(S); }
function back_(T, me, S) {
  if (S.who !== me.name) return; if (S.done) return send_(me.chat, `Вас уже заменяет ${S.done}. Если хотите вернуть смену, договоритесь со старшим.`); if (closed_(S)) return;
  S.state = 'отбой'; save_(S); setCell_(T, me.name, S.day, `${S.shop} ${S.from}-${S.to}`); log_(`${me.name} всё-таки выйдет, поиск остановлен`); send_(me.chat, 'Смена снова ваша.'); S.asked.filter(x => !S.said.includes(x)).forEach(x => send_(T.people.find(p => p.name === x)?.chat, `Замена на ${dayName(S.day)} больше не нужна. Спасибо!`)); senior_(T, `${me.name} всё-таки выйдет: ${shiftName({ day: S.day, shop: S.shop, from: S.from, to: S.to })}.`);
}

/** Раз в пять минут: повторяет то, что не дошло, двигает поиски, вечером напоминает о завтрашней смене */
function tick() {
  const lock = LockService.getScriptLock(); if (!lock.tryLock(1000)) return;
  try { const P = PropertiesService.getScriptProperties(), T = load_(), n = nowHour_(), q = JSON.parse(prop_('QUEUE') || '[]'); if (q.length) P.setProperty('QUEUE', JSON.stringify(q.filter(t => !send_(T.senior, t))));
    T.searches.filter(S => !closed_(S) && S.next <= Date.now()).forEach(S => step_(T, S));
    if (n.hour >= 19 && n.hour < T.rules.dayTo && prop_('REMINDED') !== String(n.day)) { P.setProperty('REMINDED', String(n.day)); T.people.forEach(p => { const s = shiftsOf(T.grid[p.name] ?? [], T.days).find(x => x.day === n.day + 1); if (s) send_(p.chat, `Завтра смена: ${SHOPS[s.shop]}, с ${s.from} до ${s.to}.`); }); }
  } finally { lock.releaseLock(); }
}
/** Старший правит график руками: ячейка подсвечивается, причина лежит в примечании */
function checkEdit(e) {
  const r = e.range; if (r.getSheet().getName() !== 'График' || r.getRow() < 2 || r.getColumn() < 2 || r.getNumRows() * r.getNumColumns() > 1) return; const T = load_(), name = Object.keys(T.rowOf).find(k => T.rowOf[k] === r.getRow()), i = r.getColumn() - 2, p = parseCell(r.getValue()), me = T.people.find(x => x.name === name); let note = '';
  if (p.kind === 'bad') note = 'Не понимаю запись. Пишите так: С 10-20, Л 10-20, отпуск, болеет, нельзя.'; else if (p.kind === 'shift' && me) { const row = [...T.grid[name]]; row[i] = ''; note = whyNot({ ...me, ask: true }, { day: T.days[i], shop: p.shop, from: p.from, to: p.to }, row, T.days, T.rules).join('\n'); }
  r.setNote(note).setBackground(note ? '#ffd9d2' : null);
}
/** Запустить один раз: листы, расписание запусков и адрес для Telegram */
function install() {
  const B = SpreadsheetApp.getActive(); Object.keys(SHEETS).forEach(n => { if (B.getSheetByName(n)) return; const s = B.insertSheet(n), v = SHEETS[n]; s.getRange(1, 1, v.length, v[0].length).setValues(v.map(r => [...r])); s.setFrozenRows(1); });
  ScriptApp.getProjectTriggers().filter(t => ['tick', 'checkEdit'].includes(t.getHandlerFunction())).forEach(t => ScriptApp.deleteTrigger(t)); ScriptApp.newTrigger('tick').timeBased().everyMinutes(5).create(); ScriptApp.newTrigger('checkEdit').forSpreadsheet(B).onEdit().create();
  if (!prop_('KEY')) PropertiesService.getScriptProperties().setProperty('KEY', Utilities.getUuid()); const url = prop_('WEB_URL'); if (!prop_('BOT_TOKEN') || !url) return log_('Заполните BOT_TOKEN и WEB_URL в свойствах скрипта и запустите install ещё раз');
  const r = UrlFetchApp.fetch(`https://api.telegram.org/bot${prop_('BOT_TOKEN')}/setWebhook`, { method: 'post', contentType: 'application/json', payload: JSON.stringify({ url: `${url}?key=${prop_('KEY')}`, allowed_updates: ['message', 'callback_query'], drop_pending_updates: true }), muteHttpExceptions: true }); log_('Telegram: ' + r.getContentText());
}
