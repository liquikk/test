// Демо в браузере. Логика не переписана: импортируются те же файлы, что использует сервер.
import { LeadDesk, MemoryStore, STATUSES, prettyPhone } from '../core/lead-core.mjs';
import { step, thanks } from '../core/bot-dialog.mjs';
import { managerMessage, escapeHtml } from '../core/messages.mjs';

const $ = id => document.getElementById(id), KEY = 'lumeka-leads-demo';
const saved = JSON.parse(localStorage.getItem(KEY) || 'null') || {};
const ui = { shift: 0, crm: [], mgr: [], bot: [], botState: null, done: [], log: [], ...saved.ui };
const store = new MemoryStore(saved.store);
const persist = () => localStorage.setItem(KEY, JSON.stringify({ store: store.d, ui }, (k, v) => k === 'running' ? undefined : v));
store.onChange = persist;

const wait = ms => new Promise(r => setTimeout(r, ms));
const channels = {
  crm: { async push(l) { await wait(250); if (!$('crm').checked) throw new Error('CRM не отвечает'); const i = ui.crm.findIndex(x => x.id === l.id); i < 0 ? ui.crm.push(l) : ui.crm[i] = l; return 'demo-' + l.id; } },
  manager: { async send(kind, l) { await wait(250); if (!$('tg').checked) throw new Error('Telegram не отвечает'); ui.mgr.push({ id: l.id, kind, ...managerMessage(kind, l) }); } }
};
const desk = new LeadDesk({ store, channels, clock: () => Date.now() + ui.shift, onEvent: note });

function note(name, d) {
  const id = d?.id ?? d?.lead?.id, ch = d?.task?.channel === 'crm' ? 'CRM' : 'Telegram';
  const t = { created: `Заявка №${id} сохранена`, merged: `Тот же номер: заявка №${id} дополнена`, repeat: `Повторное нажатие, заявка №${id} уже есть`, invalid: 'Форма заполнена не полностью', spam: 'Робот попался в ловушку',
    status: `Заявка №${id}: ${STATUSES[d?.status]?.toLowerCase()}`, remind: `Заявка №${id} ждёт 30 минут, отправляем напоминание`, sent: `Заявка №${id} доставлена: ${ch}`,
    retry: `${ch} не отвечает. Попытка ${d?.task?.attempts}, следующая через ${d?.pause} с`, stuck: `${ch}: пять неудачных попыток, зовём человека` }[name];
  ui.log.unshift({ t, bad: ['retry', 'stuck', 'invalid', 'spam'].includes(name) }); ui.log.length = Math.min(ui.log.length, 40);
  if (['created', 'merged', 'remind'].includes(name)) quest(name);
  if (name === 'created' && d.source === 'bot') quest('bot');
  if (name === 'sent' && d.task.channel === 'crm' && d.task.attempts > 0) quest('survive');
  persist(); draw();
}
const quest = q => { if (!ui.done.includes(q)) ui.done.push(q); };

function bubble(html, who, actions) {
  const el = document.createElement('div'); el.className = 'm ' + who; el.innerHTML = html;
  if (actions?.length) { const k = document.createElement('div'); k.className = 'acts'; for (const [t, data] of actions) { const b = document.createElement('button'); b.textContent = t; b.onclick = () => act(data); k.append(b); } el.append(k); }
  return el;
}
function act(data) { const [s, id] = data.split(':'); desk.setStatus(+id, s, 'Менеджер'); run(); }

let sig = '';
function draw() {
  const now = store.pending(), stuck = store.stuck(), n = store.all().length;
  $('cnt').textContent = n; $('cntl').textContent = (n % 10 === 1 && n % 100 !== 11 ? 'заявка сохранена' : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? 'заявки сохранены' : 'заявок сохранено');
  $('time').textContent = ui.shift < 36e5 ? Math.round(ui.shift / 6e4) + ' мин' : Math.floor(ui.shift / 36e5) + ' ч ' + Math.round(ui.shift % 36e5 / 6e4) + ' мин';
  const names = { crm: 'CRM', manager: 'Telegram' }, w = [...new Set(now.filter(t => t.attempts).map(t => names[t.channel]))];
  $('queue').textContent = stuck.length ? 'Нужен человек: ' + [...new Set(stuck.map(t => names[t.channel]))].join(', ') + ' не отвечает после пяти попыток. Включите канал.' : w.length ? `Ждёт отправки: ${w.join(' и ')}. Заявка не потеряна, она в очереди.` : now.length ? 'Отправляем' : n ? 'Очередь пуста, всё доставлено' : '';
  document.body.dataset.crm = $('crm').checked ? 'on' : 'off'; document.body.dataset.tg = $('tg').checked ? 'on' : 'off';
  const next = JSON.stringify([ui, store.d.leads]); if (next === sig) return; sig = next;
  $('empty').hidden = ui.crm.length > 0;
  $('rows').replaceChildren(...[...ui.crm].sort((a, b) => b.id - a.id).map(l => { const tr = document.createElement('tr'); tr.innerHTML = `<td>${l.id}</td><td><b>${escapeHtml(l.name)}</b><br>${prettyPhone(l.phone)}${l.notes.length ? `<br><span class="nt">писал ещё раз: ${l.notes.length}</span>` : ''}</td><td>${l.source === 'bot' ? 'бот' : 'сайт'}</td><td><span class="st ${l.status}">${STATUSES[l.status]}</span></td>`; return tr; }));
  $('mgr').replaceChildren(...ui.mgr.slice(-12).map(m => { const l = store.get(m.id); return bubble(m.text, 'them', m.actions && (l?.status === 'new' ? m.actions : l?.status === 'work' ? [['В работе. Закрыть', 'done:' + l.id]] : [])); }));
  $('bot').replaceChildren(...ui.bot.map(m => bubble(escapeHtml(m.text), m.me ? 'me' : 'them')));
  const last = ui.bot.at(-1), ks = !ui.bot.length ? ['/start'] : last && !last.me ? [...(last.buttons || []), ...(last.contact ? [last.contact] : [])] : []; if (last && !last.me && !ks.length && ui.botState?.at === 'idle') ks.push('/start');
  $('keys').replaceChildren(...ks.map(t => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t === '/start' ? 'Начать' : t; b.onclick = () => botSay(t === last?.contact ? '8 903 111-22-33' : t); return b; }));
  $('log').replaceChildren(...ui.log.map(x => { const li = document.createElement('li'); li.textContent = x.t; if (x.bad) li.className = 'bad'; return li; }));
  for (const li of $('quests').children) li.classList.toggle('done', ui.done.includes(li.dataset.q));
  for (const id of ['mgr', 'bot']) $(id).scrollTop = 1e6;
}
let busy = false;
async function run() { if (busy) return; busy = true; try { await desk.tick(); } finally { busy = false; } draw(); }

function botSay(text) {
  ui.bot.push({ me: true, text }); const r = step(ui.botState, { text }); ui.botState = r.state; ui.bot.push(...r.replies);
  if (r.lead) { const a = desk.accept({ ...r.lead, key: 'bot-' + Date.now() }); ui.bot.push({ text: a.lead ? thanks(a) : Object.values(a.errors)[0] }); }
  persist(); draw(); run();
}
$('botform').onsubmit = e => { e.preventDefault(); const i = e.target.querySelector('input'); if (i.value.trim()) botSay(i.value.trim()); i.value = ''; };

let key = crypto.randomUUID();
$('p-site').onsubmit = e => {
  e.preventDefault(); const f = new FormData(e.target), r = desk.accept({ ...Object.fromEntries(f), consent: f.has('consent'), key, source: 'site' });
  document.querySelectorAll('.err').forEach(p => { p.textContent = r.errors?.[p.dataset.e] ?? ''; const i = e.target.elements[p.dataset.e]; r.errors?.[p.dataset.e] ? i.setAttribute('aria-invalid', 'true') : i.removeAttribute('aria-invalid'); });
  $('say').textContent = { created: `Заявка №${r.lead?.id} принята. Менеджер перезвонит.`, merged: `Мы дополнили вашу заявку №${r.lead?.id}.`, repeat: `Эта заявка уже принята, её номер ${r.lead?.id}.`, invalid: '', spam: 'Спасибо!' }[r.status];
  if (r.status === 'invalid') e.target.querySelector('[aria-invalid]')?.focus(); else if (r.status !== 'spam') { key = crypto.randomUUID(); e.target.elements.comment.value = ''; }
  run();
};
const tabs = [$('t-site'), $('t-bot')];
tabs.forEach((b, i) => { b.onclick = () => tabs.forEach(x => { const on = x === b; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; $(x.getAttribute('aria-controls')).hidden = !on; }); b.onkeydown = e => { if (/Arrow(Left|Right)/.test(e.key)) { tabs[1 - i].focus(); tabs[1 - i].click(); } }; });
const jump = m => { ui.shift += m * 6e4; persist(); draw(); run(); };
$('p1').onclick = () => jump(1); $('p30').onclick = () => jump(30);
for (const id of ['crm', 'tg']) $(id).onchange = e => { ui.log.unshift({ t: `${id === 'crm' ? 'CRM' : 'Telegram'}: связь ${e.target.checked ? 'вернулась' : 'пропала'}`, bad: !e.target.checked }); if (e.target.checked) desk.revive(); persist(); draw(); run(); };
$('reset').onclick = () => { localStorage.removeItem(KEY); store.onChange = () => {}; location.reload(); };
setInterval(run, 1000); draw(); run();
