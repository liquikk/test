// Прогон контрольных вопросов через настоящую модель.
// LLM_URL=... node tests/eval.mjs v1|v2 [questions|holdout]   Без LLM_URL проверяется только поиск.
import fs from 'node:fs'; import { chunk, buildIndex, search, promptV1, promptV2, checkAnswer } from '../logic/kb.js';
const d = new URL('../', import.meta.url).pathname, ver = process.argv[2] ?? 'v2', set = process.argv[3] ?? 'questions', files = Object.fromEntries(fs.readdirSync(d + 'docs').map(f => [f, fs.readFileSync(d + 'docs/' + f, 'utf8')]));
const Q = JSON.parse(fs.readFileSync(`${d}tests/${set}.json`)), ix = ver === 'v1' ? buildIndex(chunk(files, 'whole'), { stems: false }) : buildIndex(chunk(files));
const rows = []; const URL_ = process.env.LLM_URL;
for (const q of Q) {
  const hits = ver === 'v1' ? search(ix, q.q, { k: 2, syn: false }) : search(ix, q.q, { k: 4 }), found = q.refuse ? null : hits.some(h => h.id === q.src); let raw = '', res = {}, ms = 0;
  if (URL_) { const t = Date.now(); if (hits.length) raw = (await (await fetch(URL_, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: (ver === 'v1' ? promptV1 : promptV2)(q.q, hits), temperature: 0, max_tokens: 200 }) })).json()).choices[0].message.content.trim(); ms = Date.now() - t;
    res = ver === 'v1' ? { status: /нет (информации|ответа|данных|сведений)|не (указан|содерж|упомина)|этого нет/i.test(raw) ? 'handoff' : 'answer', text: raw || 'Ничего не найдено', sources: [] } : checkAnswer(raw, q.q, hits); }
  const re = s => new RegExp(s, 'i'), ok = !URL_ ? null : q.refuse ? res.status === 'handoff' : res.status === 'answer' && q.must.every(m => re(m).test(res.text)) && !(q.mustNot ?? []).some(m => re(m).test(res.text)) && (ver === 'v1' || res.sources.includes(q.src));
  rows.push({ id: q.id, type: q.type, q: q.q, found, ok, answer: res.text, sources: res.sources, why: res.why, raw, ms }); if (URL_) { console.log(ok ? 'верно  ' : 'НЕВЕРНО', q.id, q.q, '=>', (res.text ?? '').slice(0, 170).replace(/\n/g, ' '), res.why ? `(${res.why})` : ''); fs.writeFileSync(`${d}tests/result-${ver}-${set}.json`, JSON.stringify({ version: ver, right: rows.filter(r => r.ok).length, total: rows.length, rows }, null, 1)); }
}
const s = rows.filter(r => r.found !== null); console.log(`Поиск: нужный документ найден в ${s.filter(r => r.found).length} из ${s.length}`, s.filter(r => !r.found).map(r => r.id).join(', ')); if (URL_) console.log(`Ответы: ${rows.filter(r => r.ok).length} из ${rows.length}`);
