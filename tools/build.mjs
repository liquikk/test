// Собирает страницы кейсов: cases/<slug>/page.html (тело) + tools/cases.json (данные) -> cases/<slug>/index.html
// Запуск: node tools/build.mjs
import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const all = JSON.parse(fs.readFileSync(path.join(root, 'tools/cases.json'), 'utf8'));
const BASE = 'https://liquikk.github.io/test/';
const ver = Date.now().toString(36);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const ready = all.filter(c => fs.existsSync(path.join(root, 'cases', c.slug, 'page.html')));
const head = (title, desc, url, img, up) => `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${BASE}${url}">${img ? `<meta property="og:image" content="${BASE}${img}">` : ''}
<link rel="icon" href="${up}assets/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="${up}assets/fonts.css">`;
ready.forEach((c, i) => {
  const dir = path.join(root, 'cases', c.slug), body = fs.readFileSync(path.join(dir, 'page.html'), 'utf8');
  const same = ready.filter(x => x.role === c.role), n = same[(same.indexOf(c) + 1) % same.length] || ready[(i + 1) % ready.length];
  const facts = (c.facts || []).map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
  const acts = (c.links || []).map(([t, h], k) => `<a class="btn${k ? ' alt' : ''}" href="${h}">${t}</a>`).join('');
  fs.writeFileSync(path.join(dir, 'index.html'), `${head(`${c.title}: кейс`, c.lead, `cases/${c.slug}/`, c.cover ? `cases/${c.slug}/${c.cover}` : '', '../../')}
<link rel="stylesheet" href="../../assets/case.css"></head>
<body data-role="${c.role}"><a class="skip" href="#main">К содержанию</a>
<nav class="bar"><a href="../../${c.role === 'design' ? '?role=design' : ''}">Все работы</a><span class="plate">${c.mark || 'Концепт'}</span></nav>
<main id="main"><header class="top"><div><h1>${c.title}</h1><p class="lead">${c.lead}</p>${acts ? `<div class="acts">${acts}</div>` : ''}</div>${facts ? `<dl class="facts">${facts}</dl>` : ''}</header>
${body}
</main>
<footer class="end"><div><h2>Следующая работа</h2><a class="next" href="../${n.slug}/">${n.title}</a><p>${n.short}</p></div><div data-contacts${c.about ? ` data-about="${esc(c.about)}"` : ''}><h2>Связаться</h2></div></footer>
<script src="../../config.js"></script><script src="../../assets/site.js"></script></body></html>
`);
});
// главная: шаблон tools/home.html, данные подставляются внутрь
const home = path.join(root, 'tools/home.html');
if (fs.existsSync(home)) {
  const data = ready.map(({ slug, title, short, role, cover, thumb, skills, proof }) => ({ slug, title, short, role, cover, thumb, skills, proof }));
  fs.writeFileSync(path.join(root, 'index.html'), fs.readFileSync(home, 'utf8')
    .replace('<!--HEAD-->', head('ИИ-агенты, автоматизация и дизайн: портфолио', 'Шесть работ: агент по документам, агент для продаж, разбор счетов и договоров, рекламная кампания, лендинг и презентация. Каждую можно открыть.', '', 'assets/og.png', ''))
    .replace('/*DATA*/[]', JSON.stringify(data)).replaceAll('__V__', ver));
}
console.log('собрано:', ready.map(c => c.slug).join(', '));
