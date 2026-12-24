// Разбор обращений настоящей моделью. LLM_URL=... node tests/parse.mjs messages|fresh [номера]   REPLAY=1 берёт записанные ответы модели и только проверяет их заново
import fs from 'node:fs'; import { ask, check, plan } from '../logic/sales.js';
const d = new URL('.', import.meta.url).pathname, set = process.argv[2] ?? 'fresh', only = process.argv[3]?.split(','), NOW = Date.parse('2026-12-24T14:20:00+03:00'), rows = [], old = process.env.REPLAY ? JSON.parse(fs.readFileSync(`${d}result-${set}.json`)).rows : null;
for (const m of JSON.parse(fs.readFileSync(d + set + '.json')).filter(m => !only || only.includes(String(m.id)))) {
  const t = Date.now(), r = old ? { choices: [{ message: { content: old.find(o => o.id === m.id).raw } }] } : await (await fetch(process.env.LLM_URL + '/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: 'm', ...ask(m.text) }) })).json(), raw = r.choices?.[0].message.content ?? '', src = { text: m.text, origin: 'tg-1', channel: 'Telegram' }, x = check(raw, src, NOW), w = m.want, bad = [];
  const sum = {}; for (const i of x.items) sum[i.product] = (sum[i.product] ?? 0) + i.qty;
  if (x.kind !== w.kind) bad.push(`вид: ${x.kind}`); if (w.items && JSON.stringify(Object.entries(sum).sort()) !== JSON.stringify([...w.items].sort())) bad.push('товары: ' + JSON.stringify(sum));
  for (const k of ['date', 'budget', 'total']) if (w[k] !== undefined && x[k] !== w[k]) bad.push(`${k}: ${x[k]}`); for (const k of ['name', 'city']) if (w[k] && !x[k].startsWith(w[k])) bad.push(`${k}: ${x[k]}`);
  rows.push({ id: m.id, text: m.text, ok: !bad.length, bad, raw, ms: old?.find(o => o.id === m.id).ms ?? Date.now() - t }); console.log(bad.length ? 'НЕВЕРНО' : 'верно  ', m.id, bad.join('; '), '|', x.notes.join('; '), '|', x.missing.join(), Math.round((Date.now() - t) / 1000) + ' с');
}
console.log(`Верно ${rows.filter(r => r.ok).length} из ${rows.length}`); if (!only) fs.writeFileSync(`${d}result-${set}.json`, JSON.stringify({ right: rows.filter(r => r.ok).length, total: rows.length, rows }, null, 1));
