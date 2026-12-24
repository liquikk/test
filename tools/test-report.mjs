// Прогоняет проверки кейса и записывает их список для страницы: node tools/test-report.mjs documents
import fs from 'node:fs'; import { spawnSync } from 'node:child_process'; const c = process.argv[2], d = new URL(`../cases/${c}/tests/`, import.meta.url).pathname;
const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', ...fs.readdirSync(d).filter(f => f.endsWith('.test.mjs')).map(f => d + f)], { encoding: 'utf8' }), rows = [...r.stdout.matchAll(/^\s*(not )?ok \d+ - (.+)$/gm)].filter(m => !/\.mjs$/.test(m[2])).map(m => ({ name: m[2].replace(/\\(.)/g, '$1').replace(/ # .*$/, ''), ok: !m[1] }));
fs.writeFileSync(d + 'report.json', JSON.stringify({ rows }, null, 1)); console.log(`${rows.filter(x => x.ok).length} из ${rows.length}`);
