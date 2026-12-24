// Демо сводки. Расчёт и тексты импортируются из logic/digest.js, того же файла, что вставлен в узлы n8n.
import { checkData, calc, acceptConclusion, message, parseCsv, rub, dayName } from '../logic/digest.js';
const $ = id => document.getElementById(id), get = u => fetch(u).then(r => r.text());
const [SALES, STOCK, AI] = await Promise.all([get('../data/sales.csv'), get('../data/stock.csv'), fetch('ai-samples.json').then(r => r.ok ? r.json() : {}).catch(() => ({}))]);
const totals = {}; for (const r of parseCsv(SALES)) totals[r['дата']] = (totals[r['дата']] ?? 0) + +r['сумма']; const days = Object.keys(totals).sort(), max = Math.max(...Object.values(totals));
let day = days.at(-1), sent = new Set(), busy = 0;
const STEPS = [
  ['data', 'Прочитать таблицы', { ok: 'Таблицы отвечают', flaky: 'Дважды не ответят', dead: 'Не отвечают совсем' }],
  ['check', 'Проверить данные', { ok: 'Данные в порядке', empty: 'За день нет строк', shop: 'Лесная не прислала', dirty: 'Пять битых строк' }],
  ['calc', 'Посчитать', null],
  ['ai', 'Попросить вывод у модели', { ok: 'Модель отвечает', dead: 'Модель недоступна', lie: 'Модель выдумала число' }],
  ['send', 'Отправить в Telegram', { ok: 'Telegram отвечает', flaky: 'Один раз не ответит' }]];
const state = Object.fromEntries(STEPS.map(s => [s[0], 'ok']));
$('steps').innerHTML = STEPS.map(([k, t, o]) => `<li data-k="${k}"><div class="stepc"><b>${t}</b><span></span>${o ? `<select aria-label="${t}: что произойдёт">${Object.entries(o).map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select>` : ''}</div></li>`).join('');
$('steps').onchange = e => { state[e.target.closest('li').dataset.k] = e.target.value; go(true); };
$('chart').innerHTML = days.map(d => `<button role="option" data-d="${d}" aria-label="${dayName(d)}: ${rub(totals[d])}"><i style="height:${totals[d] / max * 100}%"></i><b style="bottom:calc(${totals[d] / max * 122}px + 24px)">${rub(totals[d])}</b><small>${+d.slice(8)}</small></button>`).join('');
$('chart').onclick = e => { const b = e.target.closest('button'); if (b) { day = b.dataset.d; go(true); } };
const wait = ms => new Promise(r => setTimeout(r, matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : ms));
const say = (html, adm) => { const m = document.createElement('div'); m.className = 'm them' + (adm ? ' adm' : ''); m.innerHTML = html; $('chat').append(m); $('chat').scrollTop = 1e6; };

async function go(fresh) {
  const my = ++busy, dead = () => my !== busy; if (fresh) { sent = new Set(); $('chat').replaceChildren(); }
  for (const b of $('chart').children) b.setAttribute('aria-selected', b.dataset.d === day);
  const li = k => $('steps').querySelector(`[data-k=${k}]`), set = (k, s, t) => { li(k).dataset.s = s; li(k).querySelector('span').textContent = t; };
  for (const [k] of STEPS) set(k, '', '');
  if (sent.has(day)) { set('data', 'ok', 'Этот день уже отправлен. Второго сообщения не будет'); return; }
  const fail = (step, why) => say(`<b>Сводка за ${day} не ушла</b>\nШаг: ${step}\nПричина: ${why}\nПопыток было 4. Проверьте доступ и запустите процесс ещё раз, дубля не будет.`, true);
  set('data', 'run', 'Читаем продажи и остатки'); await wait(300); if (dead()) return;
  if (state.data !== 'ok') for (let i = 1; i <= (state.data === 'dead' ? 4 : 2); i++) { set('data', 'bad', `Попытка ${i}: нет ответа, пауза 3 секунды`); await wait(550); if (dead()) return; }
  if (state.data === 'dead') { set('data', 'bad', 'Четыре попытки не удались, пишем о сбое'); return fail('Продажи', 'сервис таблиц не отвечает (503)'); }
  let s = SALES; const L = SALES.trim().split('\n');
  if (state.check === 'empty') s = L.filter(l => !l.startsWith(day)).join('\n'); if (state.check === 'shop') s = L.filter(l => !l.startsWith(day + ';Лесная')).join('\n');
  if (state.check === 'dirty') s = [...L, `${day};Сайт;LM-01;три;7470`, `${day};Сайт;LM-02;-4;-9960`, L.find(l => l.startsWith(day)), `${day};Сайт;LM-99;1;5000`, '22.12.2026;Сайт;LM-01;1;2490'].join('\n');
  set('data', 'ok', state.data === 'flaky' ? 'Ответ с третьей попытки' : `Прочитано строк: ${s.trim().split('\n').length - 1}`); set('check', 'run', ''); await wait(300); if (dead()) return;
  const x = checkData(s, STOCK, day); if (!x.ok) { set('check', 'bad', 'Дальше не идём, чтобы не прислать «0 ₽»'); return say(`<b>Сводки за ${day} не будет</b>\n${x.reason}. Когда данные появятся, запустите процесс ещё раз.`); }
  set('check', 'ok', x.problems.length ? `Отложено строк с ошибками: ${x.problems.length}` : 'Ошибок в строках нет'); set('calc', 'run', ''); await wait(250); if (dead()) return;
  const c = calc(x); set('calc', 'ok', `${rub(c.total)}, тревог: ${c.low.length + c.silent.length + (c.drop ? 1 : 0)}`); set('ai', 'run', ''); await wait(450); if (dead()) return;
  const clean = state.check === 'ok' || state.check === 'dirty', raw = state.ai === 'dead' ? '' : state.ai === 'lie' ? 'Выручка выросла на 999%, это рекорд года.' : clean ? AI[day] ?? '' : '', concl = acceptConclusion(raw, c);
  set('ai', state.ai === 'ok' ? 'ok' : 'bad', concl.by === 'модель' ? 'Все числа в ответе есть в расчёте' : state.ai === 'ok' ? 'Для этого дня записи нет, взят вывод по шаблону' : `Взят вывод по шаблону: ${concl.why}`); set('send', 'run', ''); await wait(300); if (dead()) return;
  if (state.send === 'flaky') { set('send', 'bad', 'Попытка 1: нет ответа, пауза 3 секунды'); await wait(650); if (dead()) return; }
  say(message(c, concl)); sent.add(day); set('send', 'ok', state.send === 'flaky' ? 'Доставлено со второй попытки, сообщение одно' : 'Доставлено');
}
$('run').onclick = () => go(false); go(true);
