// Собирает готовые HTML и текстовые версии писем в папку letters. node build.mjs [адрес папки с картинками]
import fs from 'node:fs'; import { render, letters } from './core/mail.mjs'; const d = new URL('./letters/', import.meta.url), base = process.argv[2] ?? '../'; fs.mkdirSync(d, { recursive: true });
const data = { saved: { color: 'powder', wood: 'birch', text: 'Ева' }, sleep: { color: 'powder' }, check: { returnUntil: Date.UTC(2026, 11, 28) } };
for (const n in letters) { const m = render(n, data[n], { base }); fs.writeFileSync(new URL(n + '.html', d), m.html); fs.writeFileSync(new URL(n + '.txt', d), `Тема: ${m.subject}\n\n${m.text}\n`); console.log(n, m.subject, Math.round(Buffer.byteLength(m.html) / 1024) + ' КБ'); }
