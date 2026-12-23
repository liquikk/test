// Стенд для показа: поднимает эмуляторы на постоянных портах и включает процесс в n8n. Остановка: Ctrl+C.
// Чат владельца: http://127.0.0.1:8081  Сломать таблицу: curl "http://127.0.0.1:8082/break?sales=2"
import fs from 'node:fs'; import http from 'node:http';
import { login, credential, deploy } from '../../../tools/n8n-lab.mjs'; import { telegramEmulator } from '../../../tools/emulators/telegram.mjs';
const here = new URL('.', import.meta.url).pathname, read = f => fs.readFileSync(here + '../' + f, 'utf8'), faults = {};
const LLM = process.env.LLM_URL, AI = 'День заметно лучше обычного, сильнее всего выросли розничные точки. Закажите проектор «Млечный путь» и ночник «Тихон», цвет молоко: они закончатся первыми.';
http.createServer((q, r) => { const u = new URL(q.url, 'http://x'), k = u.pathname.slice(1); let b = ''; q.on('data', c => b += c); q.on('end', async () => {
  if (k === 'break') { for (const [a, n] of u.searchParams) faults[a] = +n; return r.end('ok'); }
  if (faults[k] > 0) { faults[k]--; r.writeHead(503); return r.end('Service Unavailable'); }
  if (k === 'llm') { r.setHeader('content-type', 'application/json'); if (LLM) { const x = await fetch(LLM, { method: 'POST', headers: { 'content-type': 'application/json' }, body: b }); return r.end(await x.text()); } return r.end(JSON.stringify({ choices: [{ message: { content: AI } }] })); }
  r.setHeader('content-type', 'text/csv; charset=utf-8'); r.end(read(`data/${k}.csv`)); }); }).listen(8082, '127.0.0.1');
const tg = telegramEmulator(); await tg.listen(8081); await login();
const creds = { telegramApi: await credential('Telegram: бот Лумеки', 'telegramApi', { accessToken: tg.token, baseUrl: 'http://127.0.0.1:8081' }), httpHeaderAuth: await credential('Ключ языковой модели', 'httpHeaderAuth', { name: 'Authorization', value: 'Bearer demo' }) };
const id = await deploy(JSON.parse(read('n8n/digest.workflow.json')), { creds, patch: n => { if (n.name === 'Настройки') n.parameters.jsonOutput = n.parameters.jsonOutput.replace(/salesUrl: ".*?"/, 'salesUrl: "http://127.0.0.1:8082/sales"').replace(/stockUrl: ".*?"/, 'stockUrl: "http://127.0.0.1:8082/stock"').replace(/llmUrl: ".*?"/, 'llmUrl: "http://127.0.0.1:8082/llm"').replace(/ownerChat: ".*?"/, 'ownerChat: "501"').replace(/adminChat: ".*?"/, 'adminChat: "502"').replace(/day: .*\n/, `day: $json.body?.day || "2026-12-22"\n`); } });
console.log('WORKFLOW', id);
