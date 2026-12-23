// Записывает настоящие ответы модели для демо: LLM_URL=... node collect-ai.mjs. Плохие ответы не выбрасываем, их отсеет проверка.
import fs from 'node:fs'; import { checkData, calc, promptFor, acceptConclusion, parseCsv } from '../logic/digest.js';
const d = new URL('../', import.meta.url).pathname, S = fs.readFileSync(d + 'data/sales.csv', 'utf8'), K = fs.readFileSync(d + 'data/stock.csv', 'utf8'), f = d + 'demo/ai-samples.json', out = {};
for (const day of [...new Set(parseCsv(S).map(r => r['дата']))].sort().reverse().slice(0, Number(process.argv[2] || 14))) {
  const c = calc(checkData(S, K, day)), t = Date.now(), r = await (await fetch(process.env.LLM_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: promptFor(c), temperature: 0.3, max_tokens: 220 }) })).json();
  out[day] = r.choices[0].message.content.trim(); const a = acceptConclusion(out[day], c); console.log(day, Math.round((Date.now() - t) / 1000) + ' с', a.by, a.why, '|', out[day]); fs.writeFileSync(f, JSON.stringify(out, null, 1));
}
