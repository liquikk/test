// Собирает sales.workflow.json. Разбор, проверка и план вставляются из logic/sales.js.
import fs from 'node:fs';
const here = new URL('.', import.meta.url).pathname, lib = fs.readFileSync(here + '../logic/sales.js', 'utf8').split('//--- ниже')[0], nodes = [], connections = {}; let k = 0;
const S = "$('Настройки').first().json", P = "$('Проверить и решить').first().json", TG = { telegramApi: { id: 'TG', name: 'Telegram: бот Лумеки' } }, retry = { retryOnFail: true, maxTries: 3, waitBetweenTries: 2000 };
const add = (name, type, v, position, parameters, extra = {}) => nodes.push({ id: `s${nodes.length + 1}`, name, type: `n8n-nodes-base.${type}`, typeVersion: v, position, parameters, ...extra });
const link = (a, b, out = 0) => { const m = (connections[a] ??= { main: [] }).main; while (m.length <= out) m.push([]); m[out].push({ node: b, type: 'main', index: 0 }); }, chain = (...a) => a.reduce((x, y) => (link(x, y), y));
const code = (n, p, body, withLib = true) => add(n, 'code', 2, p, { mode: 'runOnceForAllItems', jsCode: `${withLib ? lib + '\n// ---------- этот узел ----------\n' : ''}${body}` });
const b24 = (n, p, method, body, extra = {}) => add(n, 'httpRequest', 4.2, p, { method: 'POST', url: `={{ ${S}.bitrix }}/${method}.json`, sendBody: true, specifyBody: 'json', jsonBody: `={{ JSON.stringify(${body}) }}`, options: { timeout: 15000 } }, { ...retry, ...extra });
const iff = (n, p, l) => add(n, 'if', 2.2, p, { conditions: { options: { caseSensitive: true, typeValidation: 'strict', version: 2 }, combinator: 'and', conditions: [{ id: 'c', leftValue: l, rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true } }] }, options: {} });
const tg = (n, p, chatId, text) => add(n, 'telegram', 1.2, p, { chatId, text, additionalFields: { parse_mode: 'HTML', appendAttribution: false } }, { ...retry, credentials: TG });
const note = (content, position, width, height, color) => add(`Заметка ${++k}`, 'stickyNote', 1, position, { content, width, height, color });

add('Сообщение боту', 'telegramTrigger', 1.2, [0, 200], { updates: ['message'], additionalFields: {} }, { webhookId: 'lumeka-sales', credentials: TG });
add('Форма на сайте', 'webhook', 2, [0, 420], { httpMethod: 'POST', path: 'lumeka-sales', responseMode: 'onReceived', options: {} }, { webhookId: 'lumeka-sales-form' });
add('Настройки', 'set', 3.4, [220, 300], { mode: 'raw', jsonOutput: `={{ JSON.stringify({
  bitrix: "https://ВАШ_ПОРТАЛ.bitrix24.ru/rest/1/КЛЮЧ",
  manager: "1",
  managerChat: "ID_ЧАТА_МЕНЕДЖЕРОВ",
  llmUrl: "https://АДРЕС_МОДЕЛИ/v1/chat/completions",
  llmModel: "ИМЯ_МОДЕЛИ",
  now: Date.now(),
  chat: $json.message?.chat.id ?? null,
  origin: $json.message ? "tg-" + $json.message.chat.id : "site-" + $json.body.key,
  channel: $json.message ? "Telegram" : "Форма на сайте",
  name: $json.message ? $json.message.from.first_name : ($json.body.name ?? ""),
  phone: $json.message ? ($json.message.contact?.phone_number ?? "") : ($json.body.phone ?? ""),
  text: String($json.message?.text ?? $json.message?.caption ?? $json.body?.text ?? "").slice(0, 2000)
}) }}`, options: {} });
b24('Открытая сделка клиента', [440, 300], 'crm.deal.list', `{ filter: { "=ORIGINATOR_ID": "lumeka-ai", "=ORIGIN_ID": ${S}.origin, "=CLOSED": "N" }, select: ["ID", "COMMENTS", "CONTACT_ID"] }`, { onError: 'continueRegularOutput' });
code('Собрать разговор', [660, 300], `const s = ${S}, deal = $input.first().json.result?.[0] ?? null, before = past(deal?.COMMENTS), text = [...before, ...String(s.text).split('\\n').filter(x => x.trim())].join('\\n');
return [{ json: { src: { text, phone: s.phone || null, name: s.name, origin: s.origin, channel: s.channel }, dealId: deal?.ID ?? null, contactId: +deal?.CONTACT_ID || null, body: { model: s.llmModel, ...ask(text) } } }];`);
add('Модель разбирает', 'httpRequest', 4.2, [880, 300], { method: 'POST', url: `={{ ${S}.llmUrl }}`, authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth', sendBody: true, specifyBody: 'json', jsonBody: '={{ JSON.stringify($json.body) }}', options: { timeout: 90000 } }, { retryOnFail: true, maxTries: 2, waitBetweenTries: 2000, onError: 'continueRegularOutput', credentials: { httpHeaderAuth: { id: 'LLM', name: 'Ключ языковой модели' } } });
code('Проверить и решить', [1100, 300], `const { src, dealId, contactId } = $('Собрать разговор').first().json, now = ${S}.now, r = check($input.first().json.choices?.[0]?.message?.content, src, now);
return [{ json: { r, src, dealId, contactId, sale: r.kind === 'заказ', ...plan(r, src, now) } }];`);
iff('Это покупка?', [1320, 300], '={{ $json.sale }}');
iff('Есть телефон?', [1540, 180], '={{ !!$json.r.phone && !$json.contactId }}');
b24('Искать контакт', [1760, 60], 'crm.duplicate.findbycomm', `{ type: "PHONE", entity_type: "CONTACT", values: [${P}.r.phone] }`, { onError: 'continueErrorOutput' });
iff('Контакт есть?', [1980, 60], '={{ !!$json.result?.CONTACT?.length }}');
b24('Создать контакт', [2200, 160], 'crm.contact.add', `{ fields: { NAME: ${P}.r.name || "Без имени", PHONE: [{ VALUE: ${P}.r.phone, VALUE_TYPE: "WORK" }], SOURCE_ID: "WEB", ASSIGNED_BY_ID: ${S}.manager } }`, { onError: 'continueErrorOutput', retryOnFail: false });
code('Собрать сделку', [2420, 180], `const p = ${P}, i = $input.first().json, contact = p.contactId ?? i.result?.CONTACT?.[0] ?? (typeof i.result === 'number' ? i.result : null);
return [{ json: { try: 0, fields: { ...p.deal, ASSIGNED_BY_ID: ${S}.manager, ...(contact && { CONTACT_ID: contact }) } } }];`, false);
// Перед каждой попыткой ищем сделку по своему номеру: ответ мог потеряться уже после создания
b24('Сделка уже создана?', [2640, 180], 'crm.deal.list', `{ filter: { "=ORIGINATOR_ID": "lumeka-ai", "=ORIGIN_ID": ${S}.origin, "=CLOSED": "N" }, select: ["ID"] }`, { onError: 'continueErrorOutput' });
b24('Записать сделку', [2860, 100], `{{ $json.result.length ? "crm.deal.update" : "crm.deal.add" }}`, `{ ...($json.result.length && { id: $json.result[0].ID }), fields: $('Собрать сделку').first().json.fields }`, { retryOnFail: false, onError: 'continueErrorOutput' });
add('Подождать', 'wait', 1.1, [2860, 380], { amount: 5, unit: 'seconds' }, { webhookId: 'lumeka-sales-wait' });
iff('Ещё попытка?', [3080, 380], '={{ $runIndex < 3 }}');
code('Номер сделки', [3080, 100], `const found = $('Сделка уже создана?').last().json.result ?? [];\nreturn [{ json: { id: String(found[0]?.ID ?? $input.first().json.result) } }];`, false);
b24('Товары в сделку', [3300, 100], 'crm.deal.productrows.set', `{ id: $json.id, rows: ${P}.rows }`, { onError: 'continueRegularOutput' });
b24('Задача уже стоит?', [3520, 100], 'tasks.task.list', `{ filter: { UF_CRM_TASK: "D_" + $('Номер сделки').first().json.id, "!STATUS": 5 }, select: ["ID", "TITLE"] }`);
b24('Поставить задачу', [3740, 100], `{{ $json.result.tasks.length ? "tasks.task.update" : "tasks.task.add" }}`, `{ ...($json.result.tasks.length && { taskId: $json.result.tasks[0].id }), fields: { ...${P}.task, RESPONSIBLE_ID: ${S}.manager, UF_CRM_TASK: ["D_" + $('Номер сделки').first().json.id] } }`, { onError: 'continueRegularOutput' });
tg('Менеджеру', [3960, 200], `={{ ${S}.managerChat }}`, `={{ ${P}.chat }}`);
tg('Менеджеру: занести вручную', [3300, 480], `={{ ${S}.managerChat }}`, `=<b>Битрикс24 не отвечает, занесите сделку вручную</b>\n{{ ${P}.chat }}`);
iff('Клиент из Telegram?', [4180, 300], `={{ ${S}.chat !== null }}`);
tg('Ответить клиенту', [4400, 200], `={{ ${S}.chat }}`, `={{ ${P}.reply.replace(/&/g, '&amp;').replace(/</g, '&lt;') }}`);
note('## 1. Разбор\nМодель раскладывает слова клиента по полям. Телефон, цену, даты и срок задачи считает код.', [420, 160], 820, 340, 5); note('## 2. Контакт\nИщем по телефону, чтобы не завести второго.', [1700, -80], 660, 400, 6); note('## 3. Сделка\nПеред каждой попыткой проверяем, не создана ли она. Обрыв связи не даёт дубля. После трёх неудач заявка уходит менеджеру целиком.', [2580, -80], 660, 640, 3); note('## 4. Задача\nОдна на сделку. Клиент дописал телефон, и та же задача обновилась.', [3480, -80], 420, 340, 4);
link('Сообщение боту', 'Настройки'); link('Форма на сайте', 'Настройки'); chain('Настройки', 'Открытая сделка клиента', 'Собрать разговор', 'Модель разбирает', 'Проверить и решить', 'Это покупка?', 'Есть телефон?', 'Искать контакт', 'Контакт есть?', 'Собрать сделку', 'Сделка уже создана?', 'Записать сделку', 'Номер сделки', 'Товары в сделку', 'Задача уже стоит?', 'Поставить задачу', 'Менеджеру', 'Клиент из Telegram?', 'Ответить клиенту');
link('Это покупка?', 'Менеджеру', 1); link('Есть телефон?', 'Собрать сделку', 1); link('Искать контакт', 'Собрать сделку', 1); link('Контакт есть?', 'Создать контакт', 1); link('Создать контакт', 'Собрать сделку', 0); link('Создать контакт', 'Собрать сделку', 1);
link('Сделка уже создана?', 'Подождать', 1); link('Записать сделку', 'Подождать', 1); chain('Подождать', 'Ещё попытка?', 'Сделка уже создана?'); link('Ещё попытка?', 'Менеджеру: занести вручную', 1); link('Менеджеру: занести вручную', 'Клиент из Telegram?');
fs.writeFileSync(here + 'sales.workflow.json', JSON.stringify({ name: 'Лумека: ИИ-агент для продаж', nodes, connections, settings: { executionOrder: 'v1', timezone: 'Europe/Moscow' }, pinData: {} }, null, 2)); console.log('Собрано, узлов:', nodes.filter(n => !n.type.endsWith('stickyNote')).length);
