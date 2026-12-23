// Проверки на настоящем n8n. Нужен запущенный n8n (N8N_URL). Telegram, таблицы и модель подменены эмуляторами, которые ломаются по команде.
// node tests/run.mjs            — модель-заглушка, быстро
// LLM_URL=http://127.0.0.1:8090/v1/chat/completions node tests/run.mjs — проверка 1 идёт с настоящей моделью
import fs from 'node:fs'; import http from 'node:http'; import assert from 'node:assert/strict';
import { login, credential, deploy, hook } from '../../../tools/n8n-lab.mjs'; import { telegramEmulator } from '../../../tools/emulators/telegram.mjs';
const here = new URL('.', import.meta.url).pathname, read = f => fs.readFileSync(here + '../' + f, 'utf8');
const SALES = read('data/sales.csv'), STOCK = read('data/stock.csv'), OWNER = 501, ADMIN = 502, LLM = process.env.LLM_URL;
const world = { sales: SALES, stock: STOCK, faults: {}, llm: null, hits: {} };
const srv = http.createServer((q, r) => {
  const k = q.url.slice(1); world.hits[k] = (world.hits[k] ?? 0) + 1; let b = ''; q.on('data', c => b += c); q.on('end', async () => {
    if (world.faults[k] > 0) { world.faults[k]--; r.writeHead(503); return r.end('Service Unavailable'); }
    if (k === 'llm') { world.prompt = JSON.parse(b); if (LLM && !world.llm) { const x = await fetch(LLM, { method: 'POST', headers: { 'content-type': 'application/json' }, body: b }); r.writeHead(x.status, { 'content-type': 'application/json' }); return r.end(await x.text()); }
      r.setHeader('content-type', 'application/json'); return r.end(JSON.stringify({ choices: [{ message: { content: world.llm ?? 'День заметно лучше обычного, помогли сайт и розница. Закажите проектор «Млечный путь», он закончится первым.' } }] })); }
    r.setHeader('content-type', 'text/csv; charset=utf-8'); r.end(world[k]);
  });
});
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${srv.address().port}`;
const tg = telegramEmulator(), tgUrl = await tg.listen(); await login();
const creds = { telegramApi: await credential('Telegram: бот Лумеки', 'telegramApi', { accessToken: tg.token, baseUrl: tgUrl }), httpHeaderAuth: await credential('Ключ языковой модели', 'httpHeaderAuth', { name: 'Authorization', value: 'Bearer demo' }) };
const wf = JSON.parse(read('n8n/digest.workflow.json'));
const setup = n => { if (n.name === 'Настройки') n.parameters.jsonOutput = n.parameters.jsonOutput.replace(/salesUrl: ".*?"/, `salesUrl: "${base}/sales"`).replace(/stockUrl: ".*?"/, `stockUrl: "${base}/stock"`).replace(/llmUrl: ".*?"/, `llmUrl: "${base}/llm"`).replace(/ownerChat: ".*?"/, `ownerChat: "${OWNER}"`).replace(/adminChat: ".*?"/, `adminChat: "${ADMIN}"`); if (n.type.endsWith('.webhook')) n.parameters.path = 'digest-test'; };
const fresh = async () => { Object.assign(world, { sales: SALES, stock: STOCK, faults: {}, llm: null, hits: {} }); tg.st.messages.length = 0; tg.st.faults.length = 0; await deploy(wf, { creds, patch: setup, name: 'Проверка: сводка' }); };
const owner = () => tg.st.messages.filter(m => m.chat.id === OWNER), admin = () => tg.st.messages.filter(m => m.chat.id === ADMIN), run = async day => { const r = await hook('digest-test', { day }); if (process.env.DEBUG) console.log(JSON.stringify(r).slice(0, 400)); return r; };
const num = s => Number(s.replace(/[^\d]/g, ''));
const rowsOf = (day, shop) => SALES.trim().split('\n').slice(1).map(l => l.split(';')).filter(r => r[0] === day && (!shop || r[1] === shop));
const T = [];
const test = (name, f) => T.push([name, f]);

test('Обычный день: итог и точки сходятся с пересчётом вручную', async () => {
  const r = await run('2026-12-22'); assert.equal(r.result, 'sent'); assert.equal(owner().length, 1); const t = owner()[0].text, sum = x => x.reduce((a, q) => a + +q[4], 0);
  assert.equal(num(t.split('\n')[1].split('(')[0]), sum(rowsOf('2026-12-22'))); for (const s of ['Сайт', 'Лесная', 'Садовая']) assert.equal(num(t.match(new RegExp(s + ': ([^,\\n]+)'))[1]), sum(rowsOf('2026-12-22', s))); return LLM ? `вывод: ${r.by}. ${t.split('\n').at(-1)}` : ''; });
test('Остаток меньше чем на 7 дней: названы три товара и срок', async () => { await run('2026-12-22'); const t = owner()[0].text; assert.match(t, /Млечный путь»: осталось 6 шт., хватит на 2 дня/); assert.match(t, /молоко: осталось 12/); assert.match(t, /10 м: осталось 19/); assert.equal((t.match(/хватит на/g)).length, 3); });
test('Продажи упали на 31%: тревога в сообщении', async () => { await run('2026-12-15'); assert.match(owner()[0].text, /Продажи ниже обычного на 31%/); });
test('За день нет ни одной строки: вместо «0 ₽» честное «данных нет»', async () => { world.sales = SALES.split('\n').filter(l => !l.startsWith('2026-12-22')).join('\n'); await run('2026-12-22'); assert.equal(owner().length, 1); assert.match(owner()[0].text, /не будет/); assert.doesNotMatch(owner()[0].text, /₽/); assert.equal(world.hits.llm ?? 0, 0); });
test('Одна точка не прислала данные: сводка есть, пропуск назван', async () => { world.sales = SALES.split('\n').filter(l => !l.startsWith('2026-12-22;Лесная')).join('\n'); await run('2026-12-22'); assert.match(owner()[0].text, /Лесная: нет данных/); assert.match(owner()[0].text, /Не прислали данные: Лесная/); });
test('Битые строки, минус и повтор не портят сумму', async () => { const extra = ['2026-12-22;Сайт;LM-01;три;7470', '2026-12-22;Сайт;LM-02;-4;-9960', rowsOf('2026-12-22')[0].join(';'), '2026-12-22;Сайт;LM-99;1;5000', '22.12.2026;Сайт;LM-01;1;2490']; world.sales = SALES + extra.join('\n') + '\n'; await run('2026-12-22'); const t = owner()[0].text; assert.equal(num(t.split('\n')[1].split('(')[0]), rowsOf('2026-12-22').reduce((a, q) => a + +q[4], 0)); assert.match(t, /Не учтено строк с ошибками: 5/); });
test('Таблица дважды не ответила: повтор помог, сообщение одно', async () => { world.faults.sales = 2; await run('2026-12-22'); assert.equal(world.hits.sales, 3); assert.equal(owner().length, 1); assert.equal(admin().length, 0); });
test('Таблица не отвечает совсем: приходит сообщение о сбое с названием шага', async () => { world.faults.stock = 99; await run('2026-12-22'); assert.equal(world.hits.stock, 4); assert.equal(owner().length, 0); assert.equal(admin().length, 1); assert.match(admin()[0].text, /Шаг: Остатки/); });
test('Процесс запустили второй раз за тот же день: дубля нет', async () => { await run('2026-12-22'); await run('2026-12-22'); assert.equal(owner().length, 1); });
test('После сбоя повторный запуск отправляет сводку', async () => { world.faults.stock = 4; await run('2026-12-22'); assert.equal(owner().length, 0); await run('2026-12-22'); assert.equal(owner().length, 1); });
test('Языковая модель недоступна: сводка ушла с выводом по шаблону', async () => { world.faults.llm = 9; const r = await run('2026-12-22'); assert.equal(r.by, 'шаблон'); assert.match(owner()[0].text, /Закажите в первую очередь/); });
test('Модель выдумала число: её вывод заменён', async () => { world.llm = 'Выручка выросла на 85%, это рекорд года. Закажите 40 проекторов.'; const r = await run('2026-12-22'); assert.equal(r.by, 'шаблон'); assert.match(r.why, /85/); assert.doesNotMatch(owner()[0].text, /85|рекорд/); });
test('Модель советует заказать то, чего хватает: вывод заменён', async () => { world.llm = 'Вчера продажи заметно выросли. Сегодня закажите лампу «Подсолнух» и проектор «Млечный путь».'; const r = await run('2026-12-22'); assert.equal(r.by, 'шаблон'); assert.match(r.why, /Подсолнух/); assert.doesNotMatch(owner()[0].text, /закажите лампу/); });
test('Telegram ответил ошибкой: повтор, сообщение одно', async () => { tg.fail({ kind: '500' }, { kind: 'drop' }); await run('2026-12-22'); assert.equal(owner().length, 1); });

const rows = []; const only = process.argv[2];
for (const [name, f] of T) { if (only && !name.includes(only)) continue; await fresh(); const t = Date.now(); let ok = true, note = ''; try { note = (await f()) || ''; } catch (e) { ok = false; note = e.message.split('\n').slice(0, 6).join(' '); } rows.push({ name, ok, ms: Date.now() - t }); console.log(ok ? 'ПРОШЁЛ' : 'УПАЛ  ', name, `(${Date.now() - t} мс)`, note); }
const p = rows.filter(r => r.ok).length; console.log(`\nИтого: ${p} из ${rows.length}`);
if (!only && !LLM) fs.writeFileSync(here + 'report.json', JSON.stringify({ date: new Date().toISOString().slice(0, 10), passed: p, total: rows.length, rows }, null, 1));
srv.closeAllConnections(); srv.close(); await tg.close(); process.exit(p === rows.length ? 0 : 1);
