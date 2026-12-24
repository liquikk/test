// Собирает три процесса n8n. Логика вставляется из logic/rag.js, документы складываются в kb.json.
import fs from 'node:fs';
const here = new URL('.', import.meta.url).pathname, lib = fs.readFileSync(here + '../logic/rag.js', 'utf8').split('//--- ниже')[0];
const docs = Object.fromEntries(fs.readdirSync(here + '../docs').sort().map(f => [f, fs.readFileSync(here + '../docs/' + f, 'utf8')])); fs.writeFileSync(here + '../kb.json', JSON.stringify(docs));
const S = "$('Настройки').first().json", LLM = { httpHeaderAuth: { id: 'LLM', name: 'Ключ языковой модели' } }, QD = { httpHeaderAuth: { id: 'QDRANT', name: 'Ключ Qdrant' } }, TG = { telegramApi: { id: 'TG', name: 'Telegram: бот Лумеки' } };
const COMMON = `  qdrantUrl: "https://АДРЕС_QDRANT",\n  collection: "lumeka_docs",\n  llmUrl: "https://АДРЕС_МОДЕЛИ/v1",\n  embModel: "ИМЯ_МОДЕЛИ_ВЕКТОРОВ"`;
const retry = { retryOnFail: true, maxTries: 3, waitBetweenTries: 2000 };
function flow(name) {
  const nodes = [], connections = {}; let k = 0;
  const add = (name, type, v, position, parameters, extra = {}) => nodes.push({ id: `${name}`.replace(/\W/g, '') + `n${nodes.length + 1}`, name, type: type.includes('.') ? type : `n8n-nodes-base.${type}`, typeVersion: v, position, parameters, ...extra });
  const link = (a, b, out = 0, type = 'main') => { const m = ((connections[a] ??= {})[type] ??= []); while (m.length <= out) m.push([]); m[out].push({ node: b, type, index: 0 }); };
  return {
    add, link, chain: (...a) => a.reduce((x, y) => (link(x, y), y)),
    code: (n, p, body, lib_ = true) => add(n, 'code', 2, p, { mode: 'runOnceForAllItems', jsCode: `${lib_ ? lib + '\n// ---------- этот узел ----------\n' : ''}${body}` }),
    http: (n, p, method, url, jsonBody, credentials, extra = {}) => add(n, 'httpRequest', 4.2, p, { ...(method !== 'GET' && { method }), url, ...(credentials && { authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth' }), ...(jsonBody && { sendBody: true, specifyBody: 'json', jsonBody }), options: { timeout: 60000 } }, { ...retry, ...(credentials && { credentials }), ...extra }),
    settings: (p, body) => add('Настройки', 'set', 3.4, p, { mode: 'raw', jsonOutput: `={{ JSON.stringify({\n${body}\n}) }}`, options: {} }),
    iff: (n, p, l) => add(n, 'if', 2.2, p, { conditions: { options: { caseSensitive: true, typeValidation: 'strict', version: 2 }, combinator: 'and', conditions: [{ id: 'c', leftValue: l, rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true } }] }, options: {} }),
    tg: (n, p, chatId, text) => add(n, 'telegram', 1.2, p, { chatId, text, additionalFields: { parse_mode: 'HTML', appendAttribution: false } }, { ...retry, credentials: TG }),
    note: (content, position, width, height, color) => add(`Заметка ${++k}`, 'stickyNote', 1, position, { content, width, height, color }),
    save: file => { fs.writeFileSync(here + file, JSON.stringify({ name, nodes, connections, settings: { executionOrder: 'v1', timezone: 'Europe/Moscow' }, pinData: {} }, null, 2)); }
  };
}

// 1. Загрузка: раз в сутки сверяет документы с базой и меняет только то, что изменилось
{
  const f = flow('Лумека RAG 1: загрузка документов');
  f.add('Каждый день в 6:00', 'scheduleTrigger', 1.2, [0, 100], { rule: { interval: [{ triggerAtHour: 6 }] } });
  f.add('Загрузить сейчас', 'webhook', 2, [0, 300], { httpMethod: 'POST', path: 'lumeka-rag-load', responseMode: 'lastNode', options: {} }, { webhookId: 'lumeka-rag-load' });
  f.settings([220, 200], `  docsUrl: "https://ВАШ_САЙТ/kb.json",\n${COMMON},\n  size: 1024`);
  f.http('Документы', [440, 200], 'GET', `={{ ${S}.docsUrl }}`);
  f.http('Создать базу, если её нет', [660, 200], 'PUT', `={{ ${S}.qdrantUrl }}/collections/{{ ${S}.collection }}`, `={{ JSON.stringify({ vectors: { meaning: { size: ${S}.size, distance: "Cosine" } }, sparse_vectors: { words: { modifier: "idf" } } }) }}`, QD, { onError: 'continueRegularOutput', retryOnFail: false });
  f.http('Что уже в базе', [880, 200], 'POST', `={{ ${S}.qdrantUrl }}/collections/{{ ${S}.collection }}/points/scroll`, '={{ JSON.stringify({ limit: 10000, with_payload: false, with_vector: false }) }}', QD);
  f.code('Что изменилось', [1100, 200], `const parts = chunk($('Документы').first().json), have = new Set($input.first().json.result.points.map(p => p.id)), want = new Set(parts.map(p => p.id));
if (!parts.length) throw new Error('Документы пришли пустыми. База не тронута');
const fresh = parts.filter(p => !have.has(p.id)), stale = [...have].filter(id => !want.has(id));
return [{ json: { total: parts.length, fresh, stale, input: fresh.map(passage), work: fresh.length > 0 } }];`);
  f.iff('Есть новое?', [1320, 200], '={{ $json.work }}');
  f.http('Посчитать векторы', [1540, 100], 'POST', `={{ ${S}.llmUrl }}/embeddings`, `={{ JSON.stringify({ model: ${S}.embModel, input: $json.input }) }}`, LLM);
  f.code('Собрать записи', [1760, 100], `const fresh = $('Что изменилось').first().json.fresh, v = $input.first().json.data;
if (v?.length !== fresh.length) throw new Error('Векторов пришло меньше, чем выдержек. База не тронута');
return [{ json: { points: fresh.map((c, i) => ({ id: c.id, payload: c, vector: { meaning: v[i].embedding, words: bm25(passage(c)) } })) } }];`);
  f.http('Записать', [1980, 100], 'PUT', `={{ ${S}.qdrantUrl }}/collections/{{ ${S}.collection }}/points?wait=true`, '={{ JSON.stringify($json) }}', QD);
  f.iff('Есть устаревшее?', [2200, 200], "={{ $('Что изменилось').first().json.stale.length > 0 }}"); // пустой список Qdrant считает ошибкой
  f.http('Убрать устаревшее', [2420, 100], 'POST', `={{ ${S}.qdrantUrl }}/collections/{{ ${S}.collection }}/points/delete?wait=true`, "={{ JSON.stringify({ points: $('Что изменилось').first().json.stale }) }}", QD);
  f.code('Итог', [2640, 200], `const c = $('Что изменилось').first().json;\nreturn [{ json: { total: c.total, added: c.fresh.length, removed: c.stale.length } }];`, false);
  f.note('## Сначала новое, потом удаление\nЕсли векторы не посчитались, старая база остаётся как была. Номер выдержки считается из текста, поэтому пересчитывается только изменившееся.', [1060, -80], 1500, 500, 5);
  f.link('Каждый день в 6:00', 'Настройки'); f.link('Загрузить сейчас', 'Настройки');
  f.chain('Настройки', 'Документы', 'Создать базу, если её нет', 'Что уже в базе', 'Что изменилось', 'Есть новое?', 'Посчитать векторы', 'Собрать записи', 'Записать', 'Есть устаревшее?', 'Убрать устаревшее', 'Итог'); f.link('Есть новое?', 'Есть устаревшее?', 1); f.link('Есть устаревшее?', 'Итог', 1);
  f.save('1-load.workflow.json');
}
// 2. Поиск: отдельный процесс, агент вызывает его как инструмент
{
  const f = flow('Лумека RAG 2: поиск');
  f.add('Вопрос от агента', 'executeWorkflowTrigger', 1.1, [0, 200], { workflowInputs: { values: [{ name: 'query' }] } });
  f.settings([220, 200], `${COMMON},\n  query: String($json.query ?? "").slice(0, 300)`);
  f.code('Подготовить', [440, 200], `return [{ json: { input: [askVector(${S}.query)] } }];`);
  f.http('Вектор вопроса', [660, 200], 'POST', `={{ ${S}.llmUrl }}/embeddings`, `={{ JSON.stringify({ model: ${S}.embModel, input: $json.input }) }}`, LLM);
  f.code('Собрать запрос', [880, 200], `return [{ json: hybrid(${S}.query, $input.first().json.data[0].embedding) }];`);
  f.http('Гибридный поиск', [1100, 200], 'POST', `={{ ${S}.qdrantUrl }}/collections/{{ ${S}.collection }}/points/query`, '={{ JSON.stringify($json) }}', QD);
  f.code('Выдержки', [1320, 200], `return [{ json: { response: showHits($input.first().json.result.points.map(p => p.payload)) } }];`);
  f.note('## Два поиска сразу\nПо смыслу: «Доставите в Казахстан?» находит раздел «За границу». По словам: «СБП» и «снизилась цена». Qdrant сводит оба списка в один.', [620, 0], 860, 400, 6);
  f.chain('Вопрос от агента', 'Настройки', 'Подготовить', 'Вектор вопроса', 'Собрать запрос', 'Гибридный поиск', 'Выдержки');
  f.save('2-search.workflow.json');
}
// 3. Агент
{
  const f = flow('Лумека RAG 3: агент'), lc = '@n8n/n8n-nodes-langchain.';
  f.add('Сообщение в Telegram', 'telegramTrigger', 1.2, [0, 300], { updates: ['message'], additionalFields: {} }, { webhookId: 'lumeka-rag', credentials: TG });
  f.settings([220, 300], `  seniorChat: "ID_ЧАТА_СТАРШЕГО_СМЕНЫ",
  chat: $json.message.chat.id,
  from: $json.message.from.first_name,
  question: ($json.message.text ?? "").trim().slice(0, 500),
  replyTo: $json.message.reply_to_message?.text ?? ""`);
  f.iff('Это ответ старшего?', [440, 300], `={{ String($json.chat) === $json.seniorChat && /Диалог \\d+/.test($json.replyTo) && $json.question.length > 0 }}`);
  f.code('Кому передать', [660, -60], `const s = $input.first().json, esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');\nreturn [{ json: { chat: s.replyTo.match(/Диалог (\\d+)/)[1], html: '<b>Ответ старшего смены</b>\\n' + esc(s.question) } }];`, false);
  f.tg('Передать ответ сотруднику', [880, -60], '={{ $json.chat }}', '={{ $json.html }}');
  f.iff('Есть текст?', [660, 400], '={{ $json.question.length > 2 }}');
  f.add('Агент', lc + 'agent', 3.1, [900, 300], { promptType: 'define', text: '={{ $json.question }}', options: { systemMessage: system_(), maxIterations: 5, returnIntermediateSteps: true, enableStreaming: false } }, { onError: 'continueRegularOutput' });
  f.add('Модель', lc + 'lmChatOpenAi', 1.2, [820, 540], { model: { __rl: true, mode: 'id', value: 'ИМЯ_МОДЕЛИ' }, options: { baseURL: 'https://АДРЕС_МОДЕЛИ/v1', temperature: 0, maxTokens: 300, timeout: 120000, maxRetries: 2 } }, { credentials: { openAiApi: { id: 'OPENAI', name: 'Языковая модель' } } });
  f.add('Память разговора', lc + 'memoryBufferWindow', 1.3, [980, 540], { sessionIdType: 'customKey', sessionKey: `={{ ${S}.chat }}`, contextWindowLength: 3 });
  f.add('search_docs', lc + 'toolWorkflow', 2.2, [1140, 540], { description: 'Поиск по регламентам магазина. Возвращает четыре самые близкие выдержки с номерами документов.', workflowId: { __rl: true, mode: 'list', value: 'ID_ПРОЦЕССА_ПОИСКА', cachedResultName: 'Лумека RAG 2: поиск' }, workflowInputs: { mappingMode: 'defineBelow', value: { query: "={{ $fromAI('query', 'О чём искать: тема вопроса полностью, без лишних слов', 'string') }}" }, matchingColumns: [], schema: [{ id: 'query', displayName: 'query', required: false, defaultMatch: false, display: true, canBeUsedToMatch: true, type: 'string' }] } });
  f.code('Проверка ответа', [1320, 400], `const s = ${S}, r0 = $input.first().json, esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const steps = (r0.intermediateSteps ?? []).map(x => ({ query: x.action?.toolInput?.query ?? '', found: typeof x.observation === 'string' ? x.observation : JSON.stringify(x.observation) }));
// инструмент возвращает JSON-строку, достаём из неё сам текст
for (const x of steps) { try { const j = JSON.parse(x.found), o = Array.isArray(j) ? j[0] : j; x.found = o.response ?? x.found; } catch {} }
const r = s.question.length <= 2 ? { ...checkAnswer('', '', []), why: 'пришло сообщение без текста' } : checkAnswer(r0.output, s.question, steps.map(x => x.found));
return [{ json: { ...r, steps, raw: r0.output ?? '', html: esc(r.text) + (r.names ? '\\n\\n<i>Источник: ' + esc(r.names.join('; ')) + '</i>' : ''), question: esc(s.question || '(сообщение без текста)'), from: esc(s.from) } }];`);
  f.tg('Ответить', [1540, 400], `={{ ${S}.chat }}`, '={{ $json.html }}');
  f.iff('Нужен человек?', [1760, 400], "={{ !$('Проверка ответа').first().json.answered }}");
  f.tg('Спросить старшего', [1980, 300], `={{ ${S}.seniorChat }}`, `=<b>Нет ответа в регламентах</b>\n{{ $('Проверка ответа').first().json.from }}: {{ $('Проверка ответа').first().json.question }}\nПочему: {{ $('Проверка ответа').first().json.why }}\n\nОтветьте на это сообщение, и я передам. Диалог {{ ${S}.chat }}`);
  f.note('## Агент\nСам решает, что искать, и может поискать ещё раз другими словами. Помнит три последних вопроса.', [780, 160], 480, 540, 5); f.note('## Проверка кодом\nНомер документа настоящий, числа взяты из него. Иначе ответ не уходит.', [1280, 220], 220, 400, 3); f.note('## Человек\nСтарший отвечает на сообщение бота, и ответ уходит сотруднику.', [1700, 160], 460, 460, 4);
  f.chain('Сообщение в Telegram', 'Настройки', 'Это ответ старшего?', 'Кому передать', 'Передать ответ сотруднику'); f.link('Это ответ старшего?', 'Есть текст?', 1);
  f.chain('Есть текст?', 'Агент', 'Проверка ответа', 'Ответить', 'Нужен человек?', 'Спросить старшего'); f.link('Есть текст?', 'Проверка ответа', 1);
  f.link('Модель', 'Агент', 0, 'ai_languageModel'); f.link('Память разговора', 'Агент', 0, 'ai_memory'); f.link('search_docs', 'Агент', 0, 'ai_tool');
  f.save('3-agent.workflow.json');
}
function system_() { return new Function(lib + '; return system')(); }
console.log('Собрано: 1-load, 2-search, 3-agent');
