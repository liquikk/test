// Собирает kb.workflow.json. Поиск и проверка ответа вставляются из logic/kb.js, регламенты лежат в kb.json (собирается здесь же).
import fs from 'node:fs';
const here = new URL('.', import.meta.url).pathname, lib = fs.readFileSync(here + '../logic/kb.js', 'utf8').split('//--- ниже')[0];
const docs = Object.fromEntries(fs.readdirSync(here + '../docs').sort().map(f => [f, fs.readFileSync(here + '../docs/' + f, 'utf8')])); fs.writeFileSync(here + '../kb.json', JSON.stringify(docs));
const nodes = [], connections = {}; let k = 0;
const add = (name, type, v, position, parameters, extra = {}) => nodes.push({ id: `k${nodes.length + 1}`, name, type: `n8n-nodes-base.${type}`, typeVersion: v, position, parameters, ...extra });
const link = (a, b, out = 0) => { const m = (connections[a] ??= { main: [] }).main; while (m.length <= out) m.push([]); m[out].push({ node: b, type: 'main', index: 0 }); };
const code = b => ({ mode: 'runOnceForAllItems', jsCode: `${lib}\n// ---------- этот узел ----------\n${b}` }), S = "$('Настройки').first().json";
const cred = { credentials: { telegramApi: { id: 'TG', name: 'Telegram: бот Лумеки' } } }, retry = { retryOnFail: true, maxTries: 3, waitBetweenTries: 2000 };
const bool = (l, op) => ({ conditions: { options: { caseSensitive: true, typeValidation: 'strict', version: 2 }, combinator: 'and', conditions: [{ id: 'c', leftValue: l, rightValue: '', operator: { type: 'boolean', operation: op, singleValue: true } }] }, options: {} });
const tg = (chatId, text) => ({ chatId, text, additionalFields: { parse_mode: 'HTML', appendAttribution: false } });

add('Сообщение сотрудника', 'telegramTrigger', 1.2, [0, 200], { updates: ['message'], additionalFields: {} }, { webhookId: 'lumeka-kb', ...cred });
add('Настройки', 'set', 3.4, [220, 200], { mode: 'raw', jsonOutput: `={{ JSON.stringify({
  kbUrl: "https://ВАШ_САЙТ/kb.json",
  llmUrl: "https://АДРЕС_МОДЕЛИ/v1/chat/completions",
  llmModel: "ИМЯ_МОДЕЛИ",
  seniorChat: "ID_ЧАТА_СТАРШЕГО_СМЕНЫ",
  chat: $json.message.chat.id,
  from: $json.message.from.first_name,
  question: ($json.message.text ?? "").slice(0, 500)
}) }}`, options: {} });
add('Регламенты', 'httpRequest', 4.2, [440, 200], { url: `={{ ${S}.kbUrl }}`, options: { timeout: 10000 } }, { ...retry, onError: 'continueRegularOutput' });
add('Найти выдержки', 'code', 2, [660, 200], code(`const s = ${S}, files = $input.first().json;\nconst hits = files.error || s.question.trim().length < 3 ? [] : search(buildIndex(chunk(files)), s.question);\nreturn [{ json: { hits, found: hits.length > 0, messages: promptV2(s.question, hits) } }];`));
add('Есть выдержки?', 'if', 2.2, [880, 200], bool('={{ $json.found }}', 'true'));
add('Ответ модели', 'httpRequest', 4.2, [1100, 100], { method: 'POST', url: `={{ ${S}.llmUrl }}`, authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth', sendBody: true, specifyBody: 'json', jsonBody: `={{ JSON.stringify({ model: ${S}.llmModel, messages: $json.messages, temperature: 0, max_tokens: 200 }) }}`, options: { timeout: 90000 } }, { retryOnFail: true, maxTries: 2, waitBetweenTries: 2000, onError: 'continueRegularOutput', credentials: { httpHeaderAuth: { id: 'LLM', name: 'Ключ языковой модели' } } });
add('Проверка ответа', 'code', 2, [1320, 200], code(`const s = ${S}, hits = $('Найти выдержки').first().json.hits;\nconst esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');\nconst r = !hits.length ? checkAnswer(NO, s.question, []) : checkAnswer($input.first().json.choices?.[0]?.message?.content, s.question, hits);\nconst names = [...new Set(hits.filter(h => r.sources.includes(h.id)).map(h => h.id + '. ' + h.title))];\nreturn [{ json: { ...r, answered: r.status === 'answer', html: esc(r.text) + (names.length ? '\\n\\n<i>Источник: ' + esc(names.join('; ')) + '</i>' : ''), question: esc(s.question || '(сообщение без текста)') } }];`));
add('Ответить', 'telegram', 1.2, [1540, 200], tg(`={{ ${S}.chat }}`, '={{ $json.html }}'), { ...retry, ...cred });
add('Нужен человек?', 'if', 2.2, [1760, 200], bool("={{ $('Проверка ответа').first().json.answered }}", 'false'));
add('Передать старшему', 'telegram', 1.2, [1980, 100], tg(`={{ ${S}.seniorChat }}`, `=<b>Вопрос без ответа в регламентах</b>\n{{ ${S}.from }}: {{ $('Проверка ответа').first().json.question }}\nПочему: {{ $('Проверка ответа').first().json.why }}\n\nОтветьте сотруднику и допишите регламент, чтобы вопрос не вернулся.`), { ...retry, ...cred });
const note = (content, position, width, height, color) => add(`Заметка ${++k}`, 'stickyNote', 1, position, { content, width, height, color });
note('## 1. Поиск\nРегламенты режутся по заголовкам. В модель уходят 4 самые близкие выдержки, а не вся база.', [160, 0], 860, 400, 5); note('## 2. Ответ\nМодель отвечает по выдержкам. Код проверяет: ссылка настоящая, числа взяты из документа.', [1050, 0], 440, 400, 6); note('## 3. Человек\nНет ответа в базе: вопрос уходит старшему смены, а не придумывается.', [1510, 0], 660, 400, 4);
['Сообщение сотрудника', 'Настройки', 'Регламенты', 'Найти выдержки', 'Есть выдержки?'].reduce((a, b) => (link(a, b), b)); link('Есть выдержки?', 'Ответ модели', 0); link('Есть выдержки?', 'Проверка ответа', 1); ['Ответ модели', 'Проверка ответа', 'Ответить', 'Нужен человек?'].reduce((a, b) => (link(a, b), b)); link('Нужен человек?', 'Передать старшему', 0);
fs.writeFileSync(here + 'kb.workflow.json', JSON.stringify({ name: 'Лумека: помощник по регламентам', nodes, connections, settings: { executionOrder: 'v1', timezone: 'Europe/Moscow' }, pinData: {} }, null, 2)); console.log('ok');
