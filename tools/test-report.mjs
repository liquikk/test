// Репортёр node:test: печатает результат и сохраняет его в JSON (путь в TEST_REPORT) для страницы кейса
import fs from 'node:fs';
export default async function* (src) {
  const rows = [];
  for await (const e of src) {
    if ((e.type === 'test:pass' || e.type === 'test:fail') && e.data.nesting === 0 && !/\.mjs$/.test(e.data.name)) {
      const ok = e.type === 'test:pass'; rows.push({ name: e.data.name, ok, ms: Math.round(e.data.details.duration_ms) });
      yield `${ok ? 'ПРОШЁЛ ' : 'УПАЛ   '} ${e.data.name} (${Math.round(e.data.details.duration_ms)} мс)\n`; if (!ok) yield String(e.data.details.error?.cause?.stack ?? e.data.details.error) + '\n';
    }
  }
  const ok = rows.filter(r => r.ok).length; yield `\nИтого: ${ok} из ${rows.length}\n`;
  if (process.env.TEST_REPORT) fs.writeFileSync(process.env.TEST_REPORT, JSON.stringify({ date: new Date().toISOString().slice(0, 10), passed: ok, total: rows.length, rows }, null, 1));
}
