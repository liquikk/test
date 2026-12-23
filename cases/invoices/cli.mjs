// node cli.mjs папка-со-счетами  ->  reestr.csv, platezhi.txt (Windows-1251), отчёт в консоли
import fs from 'node:fs'; import path from 'node:path'; import * as V from './core/invoice.mjs'; import { readPdf } from './core/read-node.mjs';
const dir = process.argv[2] ?? new URL('data/pdf', import.meta.url).pathname, book = JSON.parse(fs.readFileSync(process.env.BOOK ?? new URL('data/book.json', import.meta.url))), rows = [];
for (const file of fs.readdirSync(dir).filter(f => /\.pdf$/i.test(f)).sort()) { const lines = await readPdf(path.join(dir, file)), f = V.extract(lines); rows.push({ file, lines, f, res: V.check(f, { ...book, accepted: rows.filter(r => r.res.status !== 'stop').map(r => ({ ...r.f, file: r.file })) }) }); }
for (const r of rows) console.log({ ok: 'К ОПЛАТЕ ', ask: 'СПРОСИТЬ ', stop: 'НЕ ПЛАТИТЬ' }[r.res.status], r.file, r.f.total ?? '', r.res.problems.map(p => p.text).join('; '));
if (process.argv[3]) { fs.writeFileSync(path.join(process.argv[3], 'reestr.csv'), V.toCsv(rows)); fs.writeFileSync(path.join(process.argv[3], 'platezhi.txt'), V.cp1251(V.toBank(rows, book.us, new Date().toISOString().slice(0, 10)))); }
