// Собирает файлы для импорта в n8n. Код узлов берётся из logic/digest.js, поэтому демо, проверки и n8n считают одинаково.
import fs from 'node:fs';
const here = new URL('.', import.meta.url).pathname;
const lib = fs.readFileSync(here + '../logic/digest.js', 'utf8').split('//--- ниже')[0];
const nodes = [], connections = {}; let y0 = 0;
const add = (name, type, v, pos, parameters, extra = {}) => { nodes.push({ id: `n${nodes.length + 1}`, name, type: `n8n-nodes-base.${type}`, typeVersion: v, position: pos, parameters, ...extra }); return name; };
const link = (a, b, out = 0) => { const m = (connections[a] ??= { main: [] }).main; while (m.length <= out) m.push([]); m[out].push({ node: b, type: 'main', index: 0 }); };
const code = body => ({ mode: 'runOnceForAllItems', jsCode: `${lib}\n// ---------- этот узел ----------\n${body}` });
const own = body => ({ mode: 'runOnceForAllItems', jsCode: body });
const retry = { retryOnFail: true, maxTries: 4, waitBetweenTries: 3000 };
const S = "$('Настройки').first().json";
const tg = (chat, text) => ({ chatId: `={{ ${S}.${chat} }}`, text, additionalFields: { parse_mode: 'HTML', appendAttribution: false } });
const cred = { credentials: { telegramApi: { id: 'TG', name: 'Telegram: бот Лумеки' } } };

add('Каждый день в 8:30', 'scheduleTrigger', 1.2, [0, 200], { rule: { interval: [{ field: 'cronExpression', expression: '30 8 * * *' }] } });
add('Запуск по ссылке', 'webhook', 2, [0, 400], { httpMethod: 'POST', path: 'digest', responseMode: 'lastNode', options: {} }, { webhookId: 'digest' });
add('Настройки', 'set', 3.4, [240, 300], { mode: 'raw', jsonOutput: `={{ JSON.stringify({
  salesUrl: "https://docs.google.com/spreadsheets/d/ID_ТАБЛИЦЫ/export?format=csv&gid=0",
  stockUrl: "https://docs.google.com/spreadsheets/d/ID_ТАБЛИЦЫ/export?format=csv&gid=1",
  llmUrl: "https://АДРЕС_МОДЕЛИ/v1/chat/completions",
  llmModel: "ИМЯ_МОДЕЛИ",
  ownerChat: "ID_ЧАТА_ВЛАДЕЛЬЦА",
  adminChat: "ID_ЧАТА_ДЛЯ_СБОЕВ",
  day: $json.body?.day || $now.setZone('Europe/Moscow').minus({ days: 1 }).toFormat('yyyy-MM-dd')
}) }}`, options: {} });
add('Уже отправляли?', 'code', 2, [460, 300], own(`// Память процесса: какие дни уже ушли владельцу\nconst mem = $getWorkflowStaticData('global');\nmem.sent ??= [];\nconst day = $input.first().json.day;\nreturn [{ json: { day, already: mem.sent.includes(day) } }];`));
add('Новый день', 'if', 2.2, [680, 300], { conditions: { options: { caseSensitive: true, typeValidation: 'strict', version: 2 }, combinator: 'and', conditions: [{ id: 'c1', leftValue: '={{ $json.already }}', rightValue: '', operator: { type: 'boolean', operation: 'false', singleValue: true } }] }, options: {} });
add('Повтор не нужен', 'noOp', 1, [900, 420], {});
add('Продажи', 'httpRequest', 4.2, [900, 200], { url: `={{ ${S}.salesUrl }}`, options: { timeout: 15000, response: { response: { responseFormat: 'text', outputPropertyName: 'sales' } } } }, { ...retry, onError: 'continueErrorOutput' });
add('Остатки', 'httpRequest', 4.2, [1120, 200], { url: `={{ ${S}.stockUrl }}`, options: { timeout: 15000, response: { response: { responseFormat: 'text', outputPropertyName: 'stock' } } } }, { ...retry, onError: 'continueErrorOutput' });
add('Проверка данных', 'code', 2, [1340, 200], code(`return [{ json: checkData($('Продажи').first().json.sales, $('Остатки').first().json.stock, ${S}.day) }];`));
add('Данные в порядке?', 'if', 2.2, [1560, 200], { conditions: { options: { caseSensitive: true, typeValidation: 'strict', version: 2 }, combinator: 'and', conditions: [{ id: 'c1', leftValue: '={{ $json.ok }}', rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true } }] }, options: {} });
add('Расчёт', 'code', 2, [1780, 120], code(`const c = calc($input.first().json);\nreturn [{ json: { calc: c, messages: promptFor(c) } }];`));
add('Вывод ИИ', 'httpRequest', 4.2, [2000, 120], { method: 'POST', url: `={{ ${S}.llmUrl }}`, authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth', sendBody: true, specifyBody: 'json', jsonBody: `={{ JSON.stringify({ model: ${S}.llmModel, messages: $json.messages, temperature: 0.3, max_tokens: 220 }) }}`, options: { timeout: 60000 } }, { retryOnFail: true, maxTries: 2, waitBetweenTries: 2000, onError: 'continueRegularOutput', credentials: { httpHeaderAuth: { id: 'LLM', name: 'Ключ языковой модели' } } });
add('Проверка вывода и текст', 'code', 2, [2220, 120], code(`// Если модель недоступна или назвала число не из расчёта, берём шаблонный вывод\nconst c = $('Расчёт').first().json.calc;\nconst concl = acceptConclusion($input.first().json.choices?.[0]?.message?.content, c);\nreturn [{ json: { text: message(c, concl), by: concl.by, why: concl.why, day: c.day } }];`));
add('Отправить владельцу', 'telegram', 1.2, [2440, 120], tg('ownerChat', '={{ $json.text }}'), { ...retry, onError: 'continueErrorOutput', ...cred });
add('Запомнить день', 'code', 2, [2660, 120], own(`const mem = $getWorkflowStaticData('global');\nconst r = $('Проверка вывода и текст').first().json;\nmem.sent = [...(mem.sent ?? []), r.day].slice(-60);\nreturn [{ json: { result: 'sent', by: r.by, why: r.why, day: r.day } }];`));
add('Сообщить: данных нет', 'telegram', 1.2, [1560, 420], tg('ownerChat', `=<b>Сводки за ${'{{'} ${S}.day ${'}}'} не будет</b>\n{{ $json.reason }}. Когда данные появятся, запустите процесс ещё раз.`), { ...retry, ...cred });
add('Что сломалось', 'code', 2, [1340, 760], own(`// Сюда приходят ошибки после всех повторов\nconst e = $input.first().json.error ?? {};\nconst where = $prevNode.name;\nconst text = String(e.message ?? e.description ?? e).replace(/bot\\d+:[\\w-]+/g, 'bot***').slice(0, 200); // ключ бота не должен попасть в чат\nreturn [{ json: { where, text: text.replace(/&/g, '&amp;').replace(/</g, '&lt;') } }];`));
add('Сообщить о сбое', 'telegram', 1.2, [1560, 760], tg('adminChat', `=<b>Сводка за ${'{{'} ${S}.day ${'}}'} не ушла</b>\nШаг: {{ $json.where }}\nПричина: {{ $json.text }}\nПопыток было 4. Проверьте доступ и запустите процесс ещё раз, дубля не будет.`), { ...retry, ...cred });
const note = (content, pos, width, height, color) => add(`Заметка ${++y0}`, 'stickyNote', 1, pos, { content, width, height, color });
note('## 1. Когда\nПо расписанию или по ссылке. Второй запуск за тот же день ничего не отправит.', [-60, 20], 900, 580, 5);
note('## 2. Данные\nДве таблицы. Каждая читается до 4 раз с паузой 3 секунды. Пустой день не превращается в «продажи 0 ₽».', [860, 20], 860, 580, 4);
note('## 3. Расчёт и вывод\nСчитает код, модель только объясняет. Число, которого нет в расчёте, в сообщение не попадёт.', [1740, 20], 1080, 320, 6);
note('## Если что-то упало\nВладелец не остаётся в неведении: приходит сообщение, на каком шаге и почему.', [1200, 640], 620, 300, 3);

link('Каждый день в 8:30', 'Настройки'); link('Запуск по ссылке', 'Настройки'); link('Настройки', 'Уже отправляли?'); link('Уже отправляли?', 'Новый день'); link('Новый день', 'Продажи', 0); link('Новый день', 'Повтор не нужен', 1);
link('Продажи', 'Остатки', 0); link('Продажи', 'Что сломалось', 1); link('Остатки', 'Проверка данных', 0); link('Остатки', 'Что сломалось', 1); link('Проверка данных', 'Данные в порядке?'); link('Данные в порядке?', 'Расчёт', 0); link('Данные в порядке?', 'Сообщить: данных нет', 1);
link('Расчёт', 'Вывод ИИ'); link('Вывод ИИ', 'Проверка вывода и текст'); link('Проверка вывода и текст', 'Отправить владельцу'); link('Отправить владельцу', 'Запомнить день', 0); link('Отправить владельцу', 'Что сломалось', 1); link('Что сломалось', 'Сообщить о сбое');
fs.writeFileSync(here + 'digest.workflow.json', JSON.stringify({ name: 'Лумека: утренняя сводка продаж', nodes, connections, settings: { executionOrder: 'v1', timezone: 'Europe/Moscow', saveManualExecutions: true }, pinData: {} }, null, 2));
console.log('узлов:', nodes.filter(n => !/sticky/.test(n.type)).length);
