// Прогон двенадцати разговоров через настоящую модель, две версии. LLM_URL=... node tests/collect.mjs [1|2] [номера]
import fs from 'node:fs'; import { parseFile, POINTS, promptFor, readAnswer, card } from '../core/calls.mjs'; import { judge } from './judge.mjs';
const here = new URL('.', import.meta.url).pathname, C = parseFile(fs.readFileSync(here + '../data/calls.txt', 'utf8')), ver = +(process.argv[2] ?? 2), only = process.argv[3]?.split(',').map(Number), out = `${here}result-v${ver}.json`, rows = !only && fs.existsSync(out) ? JSON.parse(fs.readFileSync(out)).rows : [];
// Первая версия верит модели на слово, вторая проверяет цитаты
for (const c of C) {
  if (rows.some(r => r.id === c.id) || (only && !only.includes(c.id))) continue; const t = Date.now();
  const r = await (await fetch(process.env.LLM_URL, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.LLM_KEY ?? 'local'}` }, body: JSON.stringify({ model: process.env.LLM_MODEL, messages: promptFor(c, ver), temperature: 0, max_tokens: 900 }) })).json(), raw = r.choices[0].message.content, points = readAnswer(raw), k = card(c, points);
  const states = Object.fromEntries(POINTS.map(p => { const a = points?.find(x => x?.id === p.id); return [p.id, ver === 1 ? (['yes', 'no', 'na'].includes(a?.is) ? a.is : 'check') : k.points.find(x => x.id === p.id).state]; })), j = judge(c, states);
  rows.push({ id: c.id, sec: Math.round((Date.now() - t) / 1000), points, states, ...j, lost: k.points.filter(p => p.state === 'check').map(p => ({ id: p.id, why: p.why })) }); console.log(c.id, `верно ${j.right}, ошибок ${j.wrong.length}, человеку ${j.check}`, `${rows.at(-1).sec} с`, JSON.stringify(j.wrong), JSON.stringify(rows.at(-1).lost));
  if (!only) fs.writeFileSync(out, JSON.stringify({ model: process.env.MODEL_NAME ?? 'Qwen 3.5, 4 млрд параметров, локально', version: ver, total: rows.length * 8, right: rows.reduce((a, r) => a + r.right, 0), wrong: rows.reduce((a, r) => a + r.wrong.length, 0), praise: rows.flatMap(r => r.wrong).filter(w => w.got === 'yes').length, check: rows.reduce((a, r) => a + r.check, 0), rows }, null, 1));
}
