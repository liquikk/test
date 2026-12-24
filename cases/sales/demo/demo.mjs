import { check, plan, past, rub, until } from '../logic/sales.js'; import { portal } from './portal.mjs';
const $ = id => document.getElementById(id), esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), json = f => fetch('../tests/' + f).then(r => r.ok ? r.json() : { rows: [] }).catch(() => ({ rows: [] })), NOW = Date.parse('2026-12-24T14:20:00+03:00');
const [a, b] = await Promise.all([json('result-messages.json'), json('result-fresh.json')]), Q = [...a.rows, ...b.rows], P = portal(); let me = null, busy = false, lost = false;
const landing = (() => { try { const x = JSON.parse(sessionStorage.getItem('lumeka-lead')); sessionStorage.removeItem('lumeka-lead'); return x; } catch { return null; } })(); if (landing) Q.unshift({ id: 'site', text: landing.text, raw: landing.raw, phone: landing.phone, name: landing.name, site: true });
$('list').innerHTML = Q.map((q, i) => `<li><button type="button" data-i="${i}" title="${esc(q.text)}"><span>${q.site ? 'С лендинга: ' : ''}${esc(q.text)}</span></button></li>`).join('');

/** Запросы к порталу с теми же сбоями, что и в проверках */
function call(m, p) { P.S.calls.push(m); if (!$('crm').checked) throw Error('нет связи'); const r = P.run[m](structuredClone(p)); if (m === 'crm.deal.add' && $('lose').checked && !lost) { lost = true; $('lose').checked = false; throw Error('ответ потерялся'); } return r; }
const pause = ms => new Promise(r => setTimeout(r, matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : ms));

/** Тот же путь, что в процессе n8n: найти сделку, разобрать, проверить, записать, поставить задачу */
async function handle(text) {
  if (busy) return; busy = true; const log = [], L = (t, c = '') => log.push([t, c]); lost = false; let deal = null; me.said.push(text); draw();
  try { deal = call('crm.deal.list', { filter: { '=ORIGIN_ID': me.origin, '=CLOSED': 'N' } })[0] ?? null; if (deal) L(`Нашлась открытая сделка ${deal.ID}, дополняем её`); } catch { L('Битрикс24 не отвечает, разбираем без истории', 'bad'); }
  const before = deal ? past(deal.COMMENTS) : me.said.slice(0, -1), src = { text: [...before, text].join('\n'), name: me.name ?? '', phone: me.phone ?? null, origin: me.origin, channel: me.site ? 'Форма на сайте' : 'Telegram' }, on = $('llm').checked && me.raw;
  if (on) L('Модель разложила слова по полям'); else L(me.raw ? 'Модель не отвечает, работает разбор по правилам' : 'Для своего текста записанного ответа модели нет, работает разбор по правилам', me.raw ? 'bad' : ''); await pause(350);
  const r = check(on ? me.raw : '', src, NOW), p = plan(r, src, NOW); L('Код проверил поля, посчитал цену и срок'); let saved = false;
  if (r.kind !== 'заказ') L('Это не покупка: сделку не создаём, сообщаем менеджеру');
  else for (let t = 1; t <= 3 && !saved; t++) { try {
    let contact = +deal?.CONTACT_ID || null; if (!contact && r.phone) { const f = call('crm.duplicate.findbycomm', { type: 'PHONE', values: [r.phone] }); contact = f.CONTACT?.[0] ?? null; if (contact) L('Клиент уже есть в базе'); else { contact = call('crm.contact.add', { fields: { NAME: r.name || 'Без имени', PHONE: [{ VALUE: r.phone }] } }); L('Создан контакт'); } }
    const have = call('crm.deal.list', { filter: { '=ORIGIN_ID': me.origin, '=CLOSED': 'N' } })[0], fields = { ...p.deal, ...(contact && { CONTACT_ID: contact }) }; if (t > 1 && have) L('Сделка нашлась, второй не будет', 'good');
    const id = have ? (call('crm.deal.update', { id: have.ID, fields }), have.ID) : String(call('crm.deal.add', { fields })); call('crm.deal.productrows.set', { id, rows: p.rows }); L(have ? `Сделка ${id} обновлена` : `Создана сделка ${id}`);
    const task = call('tasks.task.list', { filter: { UF_CRM_TASK: 'D_' + id } }).tasks[0], tf = { ...p.task, UF_CRM_TASK: ['D_' + id] }; if (task) { call('tasks.task.update', { taskId: task.id, fields: tf }); L('Задача обновлена'); } else { call('tasks.task.add', { fields: tf }); L('Менеджеру поставлена задача'); } saved = true;
  } catch (e) { L(`Попытка ${t}: ${e.message}`, 'bad'); await pause(450); } }
  if (r.kind === 'заказ' && !saved) L('Три попытки не удались. Менеджер получил заявку целиком и занесёт её сам', 'good');
  me.reply.push(p.reply); me.last = { r, p, log, saved }; busy = false; draw();
}
function draw() {
  $('list').querySelectorAll('button').forEach(b => b.setAttribute('aria-current', Q[b.dataset.i] === me.q));
  $('chat').innerHTML = me.said.map((t, i) => `<div class="m me">${esc(t)}</div>${me.reply[i] ? `<div class="m">${esc(me.reply[i])}</div>` : ''}`).join('') || '<div class="m">Напишите, что хотите купить. Например: «три пледа и две кружки, 8 916 123-45-67»</div>'; $('chat').scrollTop = 1e6;
  if (!me.last) { $('result').innerHTML = ''; return; } const { r, p, log, saved } = me.last, deal = P.S.deals.find(d => d.ORIGIN_ID === me.origin), task = deal && P.S.tasks.find(t => t.UF_CRM_TASK[0] === 'D_' + deal.ID), con = deal && P.S.contacts.find(c => +c.ID === +deal.CONTACT_ID);
  const row = (k, v, w) => v ? `<tr><td>${k}</td><td>${esc(v)}</td><td>${w}</td></tr>` : '';
  $('result').innerHTML = `<div class="card"><h2>${{ заказ: r.big ? 'Крупная заявка' : r.urgent ? 'Срочная заявка' : 'Заявка', жалоба: 'Жалоба, не заявка', другое: 'Не заявка' }[r.kind]}</h2><table class="parse">${row('Товары', r.items.map(i => `${i.name} × ${i.qty || '?'}`).join(', '), 'модель, сверено с каталогом')}${row('Сумма', r.total ? rub(r.total) : '', 'посчитал код по прайсу')}${row('Телефон', r.phone, 'нашёл код')}${row('Имя', r.name, 'есть в тексте или в профиле')}${row('Компания', r.company, 'есть в тексте')}${row('Город', r.city, 'есть в тексте')}${row('Срок', r.when && r.when + (r.date ? `, это ${r.date.split('-').reverse().join('.')}` : ''), 'дату посчитал код')}${row('Бюджет', r.budget ? rub(r.budget) : '', 'есть в тексте')}${row('Не хватает', r.missing.join(', '), 'спросили клиента')}${row('Коротко', r.summary, 'написала модель')}</table>${r.notes.length ? `<ul class="warn">${r.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}</div>` +
    (deal ? `<div class="b24"><div class="card"><p class="no">Битрикс24, сделка ${deal.ID}</p><h3>${esc(deal.TITLE)}</h3><p class="no">${con ? `Контакт: ${esc(con.NAME)}, ${con.PHONE[0].VALUE}` : 'Контакта пока нет'}</p><ul class="goods">${deal.rows.map(x => `<li><span>${esc(x.PRODUCT_NAME)} × ${x.QUANTITY}</span><b>${rub(x.PRICE * x.QUANTITY)}</b></li>`).join('')}${deal.rows.length ? `<li><span>Всего</span><b>${rub(deal.OPPORTUNITY)}</b></li>` : ''}</ul></div>${task ? `<div class="card"><p class="no">Битрикс24, задача ${task.id}</p><h3>${esc(task.TITLE)}</h3><p class="due">${until(Date.parse(task.DEADLINE), NOW)}</p><p class="pre">${esc(task.DESCRIPTION.split('\n\nСлова клиента')[0])}</p></div>` : ''}</div>` : '') +
    `<div class="b24"><div class="phone"><div class="m"><small>Чат менеджеров</small>${!saved && r.kind === 'заказ' ? '<b>Битрикс24 не отвечает, занесите сделку вручную</b>\n' : ''}${p.chat}</div></div><div class="card"><h3>Что произошло</h3><ol class="log">${log.map(([t, c]) => `<li class="${c}">${esc(t)}</li>`).join('')}</ol></div></div>`;
}
let n = 0; const start = q => { me = { q, raw: q?.raw, name: q?.name, phone: q?.phone, site: q?.site, origin: 'demo-' + ++n, said: [], reply: [], last: null }; };
$('list').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || busy) return; start(Q[+b.dataset.i]); handle(me.q.text); });
$('write').addEventListener('submit', e => { e.preventDefault(); const t = $('text').value.trim(); if (!t || busy) return; $('text').value = ''; handle(t); });
$('text').addEventListener('focus', () => { if (!me) { start(null); draw(); } });
$('llm').addEventListener('change', again); $('crm').addEventListener('change', again); $('lose').addEventListener('change', () => $('lose').checked && again()); // переключили сбой: то же обращение проходит заново
function again() { if (busy || !me?.said.length) return; const said = me.said, q = me.q; P.reset(); start(q); (async () => { for (const t of said) await handle(t); })(); }
const own = document.createElement('li'); own.innerHTML = '<button type="button"><span><b>Написать своё обращение</b></span></button>'; own.firstChild.onclick = e => { e.stopPropagation(); if (busy) return; start(null); draw(); $('text').focus(); }; $('list').prepend(own);
start(Q[landing ? 0 : 1] ?? null); if (me.q) handle(me.q.text); else draw();
