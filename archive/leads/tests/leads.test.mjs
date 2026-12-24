// Сквозные проверки: настоящий сервер по HTTP, снаружи эмуляторы Telegram и Битрикс24, которые умеют падать.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createApp } from '../server/server.mjs'; import { telegramEmulator } from '../../../tools/emulators/telegram.mjs'; import { bitrixEmulator } from '../../../tools/emulators/bitrix24.mjs';
import { normalizePhone, MemoryStore } from '../core/lead-core.mjs'; import { googleSheet } from '../server/adapters.mjs';
const MANAGER = 777, CLIENT = 555, GOOD = { name: 'Анна', phone: '8 (916) 123-45-67', comment: 'Есть ли синий?', product: 'Ночник «Тихон»', consent: true };

async function stand(t, opt = {}) {
  const tg = telegramEmulator(), b24 = bitrixEmulator(), file = opt.file ?? path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'leads-')), 'leads.json');
  const S = { tg, b24, file, shift: 0 }; S.tgUrl = await tg.listen(); S.hook = await b24.listen();
  S.boot = async () => { S.app = createApp({ token: tg.token, managerChat: MANAGER, tgBase: S.tgUrl, hook: S.hook, file, clock: () => Date.now() + S.shift }); S.port = await S.app.start(0, 20); };
  S.post = async b => { const r = await fetch(`http://127.0.0.1:${S.port}/lead`, { method: 'POST', body: JSON.stringify(b) }); return { code: r.status, ...(await r.json()) }; };
  S.manager = () => tg.st.messages.filter(m => m.chat.id === MANAGER); S.client = () => tg.st.messages.filter(m => m.chat.id === CLIENT);
  S.until = async (f, what, ms = 4000) => { const end = Date.now() + ms; while (Date.now() < end) { if (f()) return; await new Promise(r => setTimeout(r, 10)); } assert.fail('не дождались: ' + what); };
  S.idle = () => S.until(() => !S.app.desk.store.pending().length, 'пустая очередь');
  S.later = min => { S.shift += min * 60000; };
  await S.boot(); t.after(async () => { await S.app.stop(); await tg.close(); await b24.close(); }); return S;
}
const say = async (S, ...lines) => { for (const l of lines) { const n = S.client().length; typeof l === 'string' ? S.tg.userSays(CLIENT, l) : S.tg.userSays(CLIENT, undefined, l); await S.until(() => S.client().length > n, 'ответ бота на ' + JSON.stringify(l)); } };

test('Заявка с сайта попадает к менеджеру и в CRM', async t => {
  const S = await stand(t), r = await S.post({ ...GOOD, key: 'a1' }); assert.equal(r.status, 'created'); await S.idle();
  assert.equal(S.manager().length, 1); assert.match(S.manager()[0].text, /Анна, \+7 916 123-45-67/); assert.equal(S.b24.st.leads.length, 1); assert.equal(S.b24.st.leads[0].PHONE[0].VALUE, '+79161234567');
});
test('Заявка из бота проходит тот же путь', async t => {
  const S = await stand(t); await say(S, '/start', 'Игорь', { contact: { phone_number: '79031112233' } }, 'Нужен в подарок', 'Отправить заявку');
  await S.idle(); assert.match(S.client().at(-1).text, /заявка №1 принята/); assert.match(S.manager()[0].text, /из бота/); assert.equal(S.b24.st.leads.length, 1);
});
test('Пустые поля: понятная ошибка, ничего не сохранено', async t => {
  const S = await stand(t), r = await S.post({ name: ' ', phone: '', consent: true }); assert.equal(r.code, 422); assert.ok(r.errors.name && r.errors.phone); assert.equal(S.app.desk.store.all().length, 0);
});
test('Телефон в любом привычном виде, кривой не проходит', () => {
  for (const p of ['8 (916) 123-45-67', '+7 916 123 45 67', '9161234567', '7-916-123-45-67']) assert.equal(normalizePhone(p), '+79161234567');
  for (const p of ['123', '916 123 45 6', '+1 202 555 0123 4', 'позвоните', null]) assert.equal(normalizePhone(p), null);
});
test('Без согласия на обработку данных заявка не принимается', async t => {
  const S = await stand(t), r = await S.post({ ...GOOD, consent: false }); assert.equal(r.code, 422); assert.ok(r.errors.consent);
});
test('Двойное нажатие кнопки не создаёт дубль', async t => {
  const S = await stand(t), a = await Promise.all([1, 2, 3].map(() => S.post({ ...GOOD, key: 'same' }))); await S.idle();
  assert.deepEqual(a.map(x => x.status).sort(), ['created', 'repeat', 'repeat']); assert.equal(S.manager().length, 1); assert.equal(S.b24.st.leads.length, 1);
});
test('Повторная заявка с того же номера дополняет первую', async t => {
  const S = await stand(t); await S.post({ ...GOOD, key: '1' }); await S.idle(); const r = await S.post({ ...GOOD, phone: '+79161234567', comment: 'И ещё один розовый', key: '2' }); await S.idle();
  assert.equal(r.status, 'merged'); assert.equal(S.b24.st.leads.length, 1); assert.match(S.b24.st.leads[0].COMMENTS, /розовый/); assert.match(S.manager()[1].text, /написал ещё раз/);
});
test('CRM недоступна: заявка сохранена и уходит, когда связь вернулась', async t => {
  const S = await stand(t); S.b24.fail('down', 'down', 'limit'); await S.post({ ...GOOD, key: 'x' }); await S.until(() => S.manager().length === 1, 'сообщение менеджеру');
  assert.equal(S.b24.st.leads.length, 0); assert.equal(S.app.desk.store.all().length, 1);
  const crm = () => S.app.desk.store.pending().find(q => q.channel === 'crm');
  for (const n of [1, 2, 3]) { await S.until(() => crm()?.attempts === n, 'отказ ' + n); S.later(3); } // меньше 30 минут, чтобы не сработало напоминание
  await S.idle(); assert.equal(S.b24.st.leads.length, 1); assert.equal(S.manager().length, 1);
});
test('CRM создала лид, но ответ потерялся: второго лида нет', async t => {
  const S = await stand(t); S.b24.st.faults.push(null, 'lost-answer'); await S.post({ ...GOOD, key: 'x' }); await S.until(() => S.b24.st.leads.length === 1, 'лид'); await S.until(() => S.app.desk.store.pending()[0]?.attempts === 1, 'ошибка');
  S.later(1); await S.idle(); assert.equal(S.b24.st.leads.length, 1); assert.equal(S.app.desk.store.get(1).crmId, S.b24.st.leads[0].ID);
});
test('Telegram просит подождать 17 секунд: ждём ровно столько', async t => {
  const S = await stand(t); S.tg.fail({ kind: '429', after: 17 }); await S.post({ ...GOOD, key: 'x' });
  await S.until(() => S.app.desk.store.pending().some(q => q.channel === 'manager' && q.attempts === 1), 'отказ 429'); const q = S.app.desk.store.pending().find(q => q.channel === 'manager');
  S.shift += 14000; await new Promise(r => setTimeout(r, 80)); assert.equal(S.manager().length, 0); S.shift += 4000; await S.idle(); assert.equal(S.manager().length, 1); assert.equal(q.attempts, 1);
});
test('Сервер перезапустили с полной очередью: ничего не пропало', async t => {
  const S = await stand(t); S.b24.fail('down'); S.tg.fail({ kind: 'drop' }); await S.post({ ...GOOD, key: 'x' }); await S.until(() => S.app.desk.store.pending().every(q => q.attempts === 1), 'обе ошибки');
  await S.app.stop(); assert.equal(S.manager().length + S.b24.st.leads.length, 0); S.later(1); await S.boot(); await S.idle(); assert.equal(S.manager().length, 1); assert.equal(S.b24.st.leads.length, 1);
});
test('Заявка висит 30 минут: одно напоминание, не больше', async t => {
  const S = await stand(t); await S.post({ ...GOOD, key: 'x' }); await S.idle(); S.later(29); await new Promise(r => setTimeout(r, 60)); assert.equal(S.manager().length, 1);
  S.later(1.1); await S.until(() => S.manager().length === 2, 'напоминание'); assert.match(S.manager()[1].text, /ждёт больше 30 минут/); S.later(120); await new Promise(r => setTimeout(r, 80)); assert.equal(S.manager().length, 2);
});
test('Менеджер взял заявку кнопкой: статус в CRM сменился, напоминания нет', async t => {
  const S = await stand(t); await S.post({ ...GOOD, key: 'x' }); await S.idle(); S.tg.press(MANAGER, 'work:1', S.manager()[0].message_id); await S.until(() => S.b24.st.leads[0].STATUS_ID === 'IN_PROCESS', 'статус в CRM');
  S.later(60); await new Promise(r => setTimeout(r, 60)); assert.equal(S.manager().length, 1); assert.equal(S.app.desk.store.get(1).takenBy, 'Ольга');
});
test('Чужой чат не может менять статусы', async t => {
  const S = await stand(t); await S.post({ ...GOOD, key: 'x' }); await S.idle(); S.tg.press(12345, 'refused:1', 1); await new Promise(r => setTimeout(r, 120)); assert.equal(S.app.desk.store.get(1).status, 'new');
});
test('Имя с разметкой не ломает сообщение, формула не попадает в таблицу', async t => {
  const S = await stand(t); await S.post({ ...GOOD, name: '<script>Анна', key: 'x' }); await S.idle(); assert.match(S.manager()[0].text, /&lt;script&gt;/);
  let got; const http = await import('node:http'); const srv = http.createServer((q, r) => { let b = ''; q.on('data', c => b += c); q.on('end', () => { got = JSON.parse(b).row; r.end('{"ok":true,"row":2}'); }); }); await new Promise(r => srv.listen(0, r)); t.after(() => srv.close());
  await googleSheet({ url: `http://127.0.0.1:${srv.address().port}`, secret: 's' }).push({ id: 1, name: '=HYPERLINK("http://зло")', phone: '+79161234567', product: '', comment: '', notes: [], source: 'site', status: 'new', createdAt: 0 }); assert.equal(got.name[0], "'");
});
test('Пять отказов CRM подряд: менеджера просят занести вручную', async t => {
  const S = await stand(t); S.b24.fail('down', 'down', 'down', 'down', 'down'); await S.post({ ...GOOD, key: 'x' });
  const crm = S.app.desk.store.pending().find(q => q.channel === 'crm');
  for (const n of [1, 2, 3, 4]) { await S.until(() => crm.attempts === n, 'отказ ' + n); S.later(11); }
  await S.until(() => S.manager().some(m => /не попала в CRM/.test(m.text)), 'сигнал человеку'); S.app.desk.revive(); await S.idle(); assert.equal(S.b24.st.leads.length, 1);
});
test('Спам-робот заполнил скрытое поле: заявка не создана', async t => {
  const S = await stand(t); await S.post({ ...GOOD, website: 'http://spam' }); assert.equal(S.app.desk.store.all().length, 0);
});
test('Сбой посреди записи откатывает изменения', () => {
  const s = new MemoryStore(); assert.throws(() => s.transaction(() => { s.save({ id: s.nextId(), phone: '1', keys: [] }); throw new Error('обрыв'); })); assert.equal(s.all().length, 0); assert.equal(s.nextId(), 1);
});
