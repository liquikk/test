// Поднимает стенд: три процесса в настоящем n8n, настоящий Qdrant, эмулятор Telegram.
// Модель: живая (LLM_URL) или заданная сценарием (для проверок процесса)
import fs from 'node:fs'; import http from 'node:http';
import { login, credential, deploy, hook } from '../../../tools/n8n-lab.mjs'; import { telegramEmulator } from '../../../tools/emulators/telegram.mjs';
export const QDRANT = process.env.QDRANT_URL ?? 'http://127.0.0.1:6333', here = new URL('../', import.meta.url).pathname;
export async function lab({ llm, name, docs = () => JSON.parse(fs.readFileSync(here + 'kb.json')) }) {
  const srv = http.createServer((q, r) => { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(docs())); }); await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const tg = telegramEmulator(), tgUrl = await tg.listen(); await login(); const key = { name: 'Authorization', value: 'Bearer demo' };
  const creds = { telegramApi: await credential('Telegram: бот Лумеки', 'telegramApi', { accessToken: tg.token, baseUrl: tgUrl }), httpHeaderAuth: await credential('Ключ языковой модели', 'httpHeaderAuth', key), openAiApi: await credential('Языковая модель ' + name, 'openAiApi', { apiKey: 'demo', url: llm }) };
  const wf = f => JSON.parse(fs.readFileSync(here + `n8n/${f}.workflow.json`)), set = n => { if (n.name !== 'Настройки') return; n.parameters.jsonOutput = n.parameters.jsonOutput.replace(/docsUrl: ".*?"/, `docsUrl: "http://127.0.0.1:${srv.address().port}/"`).replace(/qdrantUrl: ".*?"/, `qdrantUrl: "${QDRANT}"`).replace(/collection: ".*?"/, `collection: "${name}"`).replace(/llmUrl: ".*?"/, `llmUrl: "${llm}"`).replace(/seniorChat: ".*?"/, 'seniorChat: "900"'); };
  const loadId = await deploy(wf('1-load'), { creds, name: `Проверка ${name}: загрузка`, patch: n => { set(n); if (n.type.endsWith('.webhook')) n.parameters.path = n.webhookId = name + '-load'; } });
  const searchId = await deploy(wf('2-search'), { creds, name: `Проверка ${name}: поиск`, patch: set });
  await deploy(wf('3-agent'), { creds, name: `Проверка ${name}: агент`, patch: n => { set(n); if (n.type.endsWith('Trigger')) n.webhookId = name; if (n.name === 'Модель') n.parameters.options.baseURL = llm; if (n.name === 'search_docs') n.parameters.workflowId.value = searchId; } });
  for (let i = 0; i < 60 && !tg.st.webhook; i++) await new Promise(r => setTimeout(r, 100));
  return { tg, loadId, load: () => hook(name + '-load'), close: async () => { srv.close(); await tg.close?.(); } };
}
