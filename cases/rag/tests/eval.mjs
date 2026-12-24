// Контрольные вопросы через весь путь: Telegram (эмулятор) -> n8n -> агент -> Qdrant -> проверка -> ответ.
// LLM_URL=http://127.0.0.1:8092/v1 node tests/eval.mjs questions|fresh   RESUME=1 продолжает прерванный прогон
import fs from 'node:fs'; import { lab, here } from './lab.mjs'; import { rest } from '../../../tools/n8n-lab.mjs';
const set = process.argv[2] ?? 'fresh', only = process.argv[3]?.split(','), out = `${here}tests/result-${set}.json`, L = await lab({ llm: process.env.LLM_URL, name: 'rag-' + set }); console.log('База:', JSON.stringify(await L.load()));
const Q = JSON.parse(fs.readFileSync(`${here}tests/${set}.json`)).filter(q => !only || only.includes(String(q.id))), rows = process.env.RESUME && fs.existsSync(out) ? JSON.parse(fs.readFileSync(out)).rows : []; let chat = Date.now() % 1e6;
const agent = (await rest('GET', '/workflows?filter=' + encodeURIComponent(JSON.stringify({ name: `Проверка rag-${set}: агент` })))).find(w => w.name === `Проверка rag-${set}: агент`).id, re = s => new RegExp(s, 'i');
for (const q of Q.filter(q => !rows.some(r => r.id === q.id))) {
  chat++; const talk = [];
  for (const text of q.steps) {
    const n = L.tg.st.messages.length, t = Date.now(), mine = () => L.tg.st.messages.slice(n).filter(m => m.chat.id === chat); L.tg.userSays(chat, text, { name: 'Лена' });
    while (!mine().length && Date.now() - t < 240000) await new Promise(r => setTimeout(r, 200)); const ms = Date.now() - t; let x; // подробности шага берём из журнала n8n
    for (let i = 0; i < 40 && !x; i++) { await new Promise(r => setTimeout(r, 250)); const e = (await rest('GET', '/executions?limit=1&filter=' + encodeURIComponent(JSON.stringify({ workflowId: agent, status: ['success', 'error'] })))).results[0]; if (e && new Date(e.startedAt) >= t - 2000) { const { parse } = await import('/opt/lab/n8n/node_modules/flatted/esm/index.js').catch(() => import('flatted')); x = parse((await rest('GET', '/executions/' + e.id)).data).resultData.runData['Проверка ответа']?.[0].data.main[0][0].json; } }
    talk.push({ q: text, answer: x?.text ?? mine()[0]?.text ?? '', sources: x?.sources ?? [], answered: x?.answered ?? false, why: x?.why, raw: x?.raw, ms, steps: (x?.steps ?? []).map(s => ({ query: s.query, found: [...s.found.matchAll(/^\[(Р-\d+)\] ([^:]+):/gm)].map(m => [m[1], m[2]]) })) });
  }
  const a = talk.at(-1), ok = q.refuse ? !a.answered : a.answered && q.must.every(m => re(m).test(a.answer)) && !(q.mustNot ?? []).some(m => re(m).test(a.answer)) && a.sources.includes(q.src);
  rows.push({ id: q.id, type: q.type, src: q.src, ok, found: q.refuse ? null : a.steps.some(s => s.found.some(f => f[0] === q.src)), talk }); console.log(ok ? 'верно  ' : 'НЕВЕРНО', q.id, a.q, '=>', a.answer.slice(0, 180), a.sources.join(), a.why ?? '', '|', a.steps.map(s => s.query).join(' / '), Math.round(a.ms / 1000) + ' с');
  if (!only) fs.writeFileSync(out, JSON.stringify({ right: rows.filter(r => r.ok).length, total: rows.length, rows }, null, 1));
}
console.log(`Верно ${rows.filter(r => r.ok).length} из ${rows.length}`); process.exit(0);
