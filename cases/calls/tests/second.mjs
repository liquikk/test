// Второй взгляд: берём готовый прогон версии 2 и переспрашиваем только пункты без доказательства. LLM_URL=... node tests/second.mjs
import fs from 'node:fs'; import { parseFile, POINTS, lookAgain, readFound, merge, verify, card } from '../core/calls.mjs'; import { judge } from './judge.mjs';
const here = new URL('.', import.meta.url).pathname, C = parseFile(fs.readFileSync(here + '../data/calls.txt', 'utf8')), V2 = JSON.parse(fs.readFileSync(here + 'result-v2.json')), rows = [];
for (const c of C) {
  const old = V2.rows.find(r => r.id === c.id), t = Date.now(), found = {}, asked = verify(c, old.points).filter(p => p.state === 'no' || p.state === 'check').map(p => p.id);
  for (const id of asked) { const r = await (await fetch(process.env.LLM_URL, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.LLM_KEY ?? 'local'}` }, body: JSON.stringify({ model: process.env.LLM_MODEL, messages: lookAgain(c, POINTS.find(p => p.id === id)), temperature: 0, max_tokens: 160 }) })).json(); found[id] = readFound(r.choices[0].message.content); }
  const points = merge(c, old.points, found), k = card(c, points), states = Object.fromEntries(k.points.map(p => [p.id, p.state])), j = judge(c, states);
  rows.push({ id: c.id, sec: old.sec + Math.round((Date.now() - t) / 1000), asked, found, points, states, ...j, lost: k.points.filter(p => p.state === 'check').map(p => ({ id: p.id, why: p.why })) }); console.log(c.id, `переспросили ${asked.length}, верно ${old.right} → ${j.right}, ошибок ${old.wrong.length} → ${j.wrong.length}`, JSON.stringify(j.wrong));
  fs.writeFileSync(here + 'result-v3.json', JSON.stringify({ model: V2.model, version: 3, total: rows.length * 8, right: rows.reduce((a, r) => a + r.right, 0), wrong: rows.reduce((a, r) => a + r.wrong.length, 0), praise: rows.flatMap(r => r.wrong).filter(w => w.got === 'yes').length, check: rows.reduce((a, r) => a + r.check, 0), rows }, null, 1));
}
