// Собирает factory.workflow.json для импорта в n8n. Логика узлов берётся из logic/factory.js.
import fs from 'node:fs';
const here = new URL('.', import.meta.url).pathname, lib = fs.readFileSync(here + '../logic/factory.js', 'utf8').split('//--- ниже')[0], nodes = [], connections = {}; let k = 0;
const add = (name, type, v, position, parameters, extra = {}) => nodes.push({ id: `f${nodes.length + 1}`, name, type: `n8n-nodes-base.${type}`, typeVersion: v, position, parameters, ...extra });
const link = (a, b, out = 0) => { const m = (connections[a] ??= { main: [] }).main; while (m.length <= out) m.push([]); m[out].push({ node: b, type: 'main', index: 0 }); }, chain = (...a) => a.reduce((x, y) => (link(x, y), y));
const code = b => ({ mode: 'runOnceForAllItems', jsCode: `${lib}\n// ---------- этот узел ----------\nconst posts = ($getWorkflowStaticData('global').posts ??= {});\n${b}` }), S = "$('Настройки').first().json";
const cred = { credentials: { telegramApi: { id: 'TG', name: 'Telegram: бот Лумеки' } } }, retry = { retryOnFail: true, maxTries: 3, waitBetweenTries: 2000 }, fork = { onError: 'continueErrorOutput' };
const cond = (l, r, type = 'string', operation = 'equals') => ({ options: { caseSensitive: true, typeValidation: 'loose', version: 2 }, combinator: 'and', conditions: [{ id: 'c' + Math.random().toString(36).slice(2, 8), leftValue: l, rightValue: r, operator: { type, operation, ...(type === 'boolean' ? { singleValue: true } : {}) } }] });
const sw = (field, vals) => ({ rules: { values: vals.map(v => ({ conditions: cond(`={{ $json.${field} }}`, v), renameOutput: true, outputKey: v })) }, options: {} }), tg = (chat, text) => ({ chatId: chat, text, additionalFields: { parse_mode: 'HTML', appendAttribution: false } });

add('Каждое утро в 10:00', 'scheduleTrigger', 1.2, [0, 100], { rule: { interval: [{ field: 'cronExpression', expression: '0 10 * * *' }] } });
add('Запуск по ссылке', 'webhook', 2, [0, 280], { httpMethod: 'POST', path: 'lumeka-factory', responseMode: 'lastNode', options: {} }, { webhookId: 'lumeka-factory' });
add('Кнопка в Telegram', 'telegramTrigger', 1.2, [0, 460], { updates: ['callback_query'], additionalFields: {} }, { webhookId: 'lumeka-factory-buttons', ...cred });
add('Настройки', 'set', 3.4, [220, 280], { mode: 'raw', jsonOutput: `={{ JSON.stringify({
  planUrl: "https://ВАШ_САЙТ/plan.csv",
  productsUrl: "https://ВАШ_САЙТ/products.json",
  llmUrl: "https://АДРЕС_МОДЕЛИ/v1/chat/completions",
  llmModel: "ИМЯ_МОДЕЛИ",
  editorChat: "ID_ЧАТА_РЕДАКТОРА",
  channel: "@ВАШ_КАНАЛ",
  vkUrl: "https://api.vk.com/method/wall.post",
  vkOwner: "-ID_СООБЩЕСТВА",
  day: $json.body?.day || $now.setZone("Europe/Moscow").toFormat("yyyy-MM-dd"),
  press: $json.callback_query?.data || "",
  pressId: $json.callback_query?.id || "",
  messageId: $json.callback_query?.message?.message_id || 0
}) }}`, options: {} });
add('Нажали кнопку?', 'if', 2.2, [440, 280], { conditions: cond('={{ !!$json.press }}', '', 'boolean', 'true'), options: {} });
// Верхняя линия: новая тема
add('План', 'httpRequest', 4.2, [660, 120], { url: `={{ ${S}.planUrl }}`, options: { timeout: 10000, response: { response: { responseFormat: 'text', outputPropertyName: 'csv' } } } }, { ...retry, ...fork });
add('Товары', 'httpRequest', 4.2, [860, 120], { url: `={{ ${S}.productsUrl }}`, options: { timeout: 10000 } }, { ...retry, ...fork });
add('Что делать', 'code', 2, [1060, 120], code(`const products = $input.first().json, job = nextJob(parsePlan($('План').first().json.csv), posts, ${S}.day);
if (job.kind !== 'write') return [{ json: { ...job, post: job.post ?? null } }];
const product = products[job.task.sku]; if (!product) return [{ json: { kind: 'broken', why: 'В плане товар ' + job.task.sku + ', которого нет в списке' } }];
return [{ json: { kind: 'write', task: job.task, product, tries: 0, version: 1, messages: promptAuthor(job.task, product) } }];`));
add('Линия', 'switch', 3.2, [1260, 120], sw('kind', ['write', 'show', 'publish', 'broken']));
add('Автор', 'httpRequest', 4.2, [1520, 40], { method: 'POST', url: `={{ ${S}.llmUrl }}`, authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth', sendBody: true, specifyBody: 'json', jsonBody: `={{ JSON.stringify({ model: ${S}.llmModel, messages: $json.messages, temperature: 0.7, max_tokens: 700 }) }}`, options: { timeout: 180000 } }, { ...retry, ...fork, credentials: { httpHeaderAuth: { id: 'LLM', name: 'Ключ языковой модели' } } });
add('Редактор', 'code', 2, [1740, 40], code(`// Задание лежит в том узле, откуда пришли к автору в последний раз
const from = n => { try { return $(n).isExecuted ? $(n).last().json : null; } catch { return null; } };
const again = from('Редактор'), job = again && again.back ? again : (from('Решение')?.act === 'rewrite' ? from('Решение') : from('Что делать'));
const task = job.task, product = job.product, r = review($json.choices?.[0]?.message?.content, task, product, Object.values(posts).filter(p => p.status === 'вышел')), tries = job.tries + 1, back = !r.ok && tries < LIMIT;
if (back) return [{ json: { back, task, product, tries, version: job.version, notes: r.notes, messages: promptAuthor(task, product, r.notes, r.text) } }];
const post = posts[task.id] = { ...task, product, text: r.text, notes: r.notes, tries, version: job.version, status: 'написан' }; return [{ json: { back, post } }];`));
add('Вернуть автору?', 'if', 2.2, [1940, 40], { conditions: cond('={{ $json.back }}', '', 'boolean', 'true'), options: {} });
add('Показать человеку', 'code', 2, [2160, 120], code(`const p = $json.post; return [{ json: { id: p.id, version: p.version, html: draftMessage(p) } }];`));
const btn = (text, act) => ({ text, additionalFields: { callback_data: `=${act}:{{ $json.id }}:{{ $json.version }}` } });
add('Черновик с кнопками', 'telegram', 1.2, [2360, 120], { ...tg(`={{ ${S}.editorChat }}`, '={{ $json.html }}'), replyMarkup: 'inlineKeyboard', inlineKeyboard: { rows: [{ row: { buttons: [btn('Опубликовать', 'ok')] } }, { row: { buttons: [btn('Переписать', 're'), btn('Отклонить', 'no')] } }] } }, { ...retry, ...cred });
add('Ждёт решения', 'code', 2, [2560, 120], code(`const s = $('Показать человеку').last().json, p = posts[s.id]; p.status = 'ждёт решения'; p.messageId = $json.result?.message_id; return [{ json: { id: p.id, status: p.status, tries: p.tries, notes: p.notes } }];`));
// Нижняя линия: решение человека
add('Решение', 'code', 2, [660, 520], code(`const s = ${S}, d = decide(JSON.parse(JSON.stringify(posts)), s.press), p = d.post; // состояние меняем позже, когда Telegram подтвердит, что нажатие первое
return [{ json: { ...d, html: p ? draftMessage(p) + '\\n\\n<b>Решение принято</b>' : '', ...(d.act === 'rewrite' ? { task: { id: p.id, date: p.date, channel: p.channel, sku: p.sku, topic: p.topic }, product: p.product, tries: 0, version: p.version + 1, messages: promptAuthor(p, p.product, ['Человек просит другой вариант: другое начало и другой порядок мыслей'], p.text) } : {}) } }];`));
add('Есть что решать?', 'if', 2.2, [860, 520], { conditions: cond('={{ $json.answer === "Публикую" || $json.answer.startsWith("Отдал") || $json.answer.startsWith("Отклонён") }}', '', 'boolean', 'true'), options: {} });
add('Закрыть кнопки', 'telegram', 1.2, [1060, 440], { operation: 'editMessageText', messageType: 'message', chatId: `={{ ${S}.editorChat }}`, messageId: `={{ ${S}.messageId }}`, text: '={{ $json.html }}', replyMarkup: 'none', additionalFields: { parse_mode: 'HTML' } }, { ...fork, ...cred });
add('Записать решение', 'code', 2, [1260, 440], code(`const j = $('Решение').first().json; posts[j.post.id] = j.post; return [{ json: j }];`));
add('Ответить на кнопку', 'telegram', 1.2, [1260, 640], { resource: 'callback', operation: 'answerQuery', queryId: `={{ ${S}.pressId }}`, additionalFields: { text: `={{ $('Решение').first().json.answer }}` } }, { ...cred, onError: 'continueRegularOutput' });
add('Что решили', 'switch', 3.2, [1460, 440], sw('act', ['rewrite', 'publish']));
add('Канал', 'switch', 3.2, [1740, 440], sw('post.channel', ['telegram', 'vk']));
add('Пост в Телеграм', 'telegram', 1.2, [1960, 360], { chatId: `={{ ${S}.channel }}`, text: '={{ $json.post.text }}', additionalFields: { appendAttribution: false } }, { ...cred, onError: 'continueRegularOutput' });
add('Пост во ВКонтакте', 'httpRequest', 4.2, [1960, 540], { method: 'POST', url: `={{ ${S}.vkUrl }}`, authentication: 'genericCredentialType', genericAuthType: 'httpQueryAuth', sendBody: true, contentType: 'form-urlencoded', bodyParameters: { parameters: [{ name: 'owner_id', value: `={{ ${S}.vkOwner }}` }, { name: 'from_group', value: '1' }, { name: 'message', value: '={{ $json.post.text }}' }, { name: 'guid', value: '={{ $json.post.id }}-{{ $json.post.version }}' }, { name: 'v', value: '5.199' }] }, options: { timeout: 20000 } }, { onError: 'continueRegularOutput', credentials: { httpQueryAuth: { id: 'VK', name: 'ВКонтакте: ключ сообщества' } } });
add('Вышел?', 'code', 2, [2180, 440], code(`const p = posts[($('Канал').first(0) ?? $('Канал').first(1)).json.post.id], r = $input.first().json; // ВКонтакте отвечает кодом 200 даже на ошибку, поэтому смотрим внутрь
const ok = !!(r.result?.message_id || r.response?.post_id), why = r.error?.error_msg ?? r.error?.message ?? r.error?.description ?? (typeof r.error === 'string' ? r.error : 'канал ответил непонятно');
p.status = ok ? 'вышел' : 'утверждён'; p.fails = (p.fails ?? 0) + (ok ? 0 : 1); return [{ json: { id: p.id, status: p.status, html: ok ? '<b>' + p.id + ' вышел</b>\\n' + esc(p.topic) : '<b>' + p.id + ' не вышел</b>\\nПричина: ' + esc(why) + '\\nТекст сохранён, повторю при следующем запуске.' } }];`));
add('Сообщить редактору', 'telegram', 1.2, [2380, 440], tg(`={{ ${S}.editorChat }}`, '={{ $json.html }}'), { ...retry, ...cred });
// Сбои
add('Что сломалось', 'code', 2, [1740, 860], { mode: 'runOnceForAllItems', jsCode: `const j = $input.first().json, ran = n => { try { return $(n).isExecuted; } catch { return false; } };
const step = j.why ? 'План' : ran('Автор') || ran('Линия') ? 'Автор' : ran('Товары') ? 'Товары' : 'План', why = j.why ?? j.error?.message ?? j.error?.description ?? String(j.error ?? 'неизвестно');
return [{ json: { html: '<b>Контент-завод остановился</b>\\nШаг: ' + step + '\\nПричина: ' + String(why).replace(/&/g, '&amp;').replace(/</g, '&lt;') + '\\nТема осталась в плане, попробую при следующем запуске.' } }];` });
add('Сообщить о сбое', 'telegram', 1.2, [1960, 860], tg(`={{ ${S}.editorChat }}`, '={{ $json.html }}'), { ...retry, ...cred });
const note = (content, position, width, height, color) => add(`Заметка ${++k}`, 'stickyNote', 1, position, { content, width, height, color });
note('## 1. Тема\nПлан и факты о товарах. Сначала доделываем то, что застряло.', [620, -60], 820, 340, 5); note('## 2. Автор и редактор\nМодель пишет, код проверяет. До трёх попыток, потом решает человек.', [1470, -60], 640, 260, 6); note('## 3. Черновик\nБез кнопки человека ничего не выходит.', [2130, -60], 620, 340, 4); note('## 4. Решение и публикация\nПервое нажатие закрывает кнопки. Второе ничего не меняет.', [620, 330], 1940, 390, 7); note('## Если что-то упало\nЧеловек узнаёт шаг и причину, тема не теряется.', [1700, 735], 440, 300, 3);

for (const t of ['Каждое утро в 10:00', 'Запуск по ссылке', 'Кнопка в Telegram']) link(t, 'Настройки'); link('Настройки', 'Нажали кнопку?'); link('Нажали кнопку?', 'Решение', 0); link('Нажали кнопку?', 'План', 1);
chain('План', 'Товары', 'Что делать', 'Линия'); link('План', 'Что сломалось', 1); link('Товары', 'Что сломалось', 1); link('Линия', 'Автор', 0); link('Линия', 'Показать человеку', 1); link('Линия', 'Канал', 2); link('Линия', 'Что сломалось', 3);
chain('Автор', 'Редактор', 'Вернуть автору?'); link('Автор', 'Что сломалось', 1); link('Вернуть автору?', 'Автор', 0); link('Вернуть автору?', 'Показать человеку', 1); chain('Показать человеку', 'Черновик с кнопками', 'Ждёт решения');
link('Решение', 'Есть что решать?'); link('Есть что решать?', 'Закрыть кнопки', 0); link('Есть что решать?', 'Ответить на кнопку', 1); link('Закрыть кнопки', 'Записать решение', 0); link('Записать решение', 'Что решили'); link('Записать решение', 'Ответить на кнопку'); link('Что решили', 'Автор', 0); link('Что решили', 'Канал', 1);
link('Канал', 'Пост в Телеграм', 0); link('Канал', 'Пост во ВКонтакте', 1); link('Пост в Телеграм', 'Вышел?'); link('Пост во ВКонтакте', 'Вышел?'); link('Вышел?', 'Сообщить редактору'); link('Что сломалось', 'Сообщить о сбое');
fs.writeFileSync(here + 'factory.workflow.json', JSON.stringify({ name: 'Лумека: контент-завод', nodes, connections, settings: { executionOrder: 'v1', timezone: 'Europe/Moscow' }, pinData: {} }, null, 2)); console.log('узлов', nodes.filter(n => !n.type.endsWith('stickyNote')).length);
