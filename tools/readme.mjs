// Собирает README.md из tools/cases.json, чтобы список работ не расходился с сайтом. node tools/readme.mjs
import fs from 'node:fs'; const W = JSON.parse(fs.readFileSync(new URL('cases.json', import.meta.url))), list = Array.isArray(W) ? W : W.cases, T = r => list.filter(w => r.includes(w.role)).map(w => `| [${w.title}](cases/${w.slug}/) | ${w.short} | ${w.proof ?? ''} |`).join('\n'), H = '| Работа | Что это | Проверено |\n| --- | --- | --- |\n';
fs.writeFileSync(new URL('../README.md', import.meta.url), `# Портфолио: автоматизация и дизайн с ИИ

Шесть концептов для вымышленного магазина «Лумека». Клиентов и продаж за ними нет, числа в описаниях замерены на проверках.

## Автоматизация и ИИ

${H}${T(['auto', 'product'])}

## Дизайн с ИИ

${H}${T(['design'])}

## Посмотреть у себя

\`\`\`bash
python3 -m http.server 8000
\`\`\`

Затем откройте \`http://127.0.0.1:8000\`. Дизайн первым: \`http://127.0.0.1:8000/?role=design\`.

## Как устроено

- \`cases/<работа>/\` содержит описание, код, данные и проверки. В каждой папке есть своя инструкция.
- \`studio/3d/\` это сцены для Blender: ночник, комната, подарки.
- \`tools/cases.json\` хранит названия и цифры, \`node tools/build.mjs\` собирает из него страницы, \`node tools/readme.mjs\` этот файл.
- \`archive/\` хранит прежние учебные работы, на сайте их нет.
- \`config.js\` хранит контакты и адрес приёма заявок. Пустые поля на сайте не показываются.

Проверки, которым не нужны n8n и языковая модель. Нужны Node.js 22 и Python 3.11:

\`\`\`bash
node tools/test-all.mjs
\`\`\`
`);
