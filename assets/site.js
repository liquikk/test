// Контакты из config.js в подвал страницы
(() => {
  const c = window.PORTFOLIO || {}, box = document.querySelector('[data-contacts]'); if (!box) return;
  const rows = [];
  if (c.telegram) rows.push(['Telegram', 'https://t.me/' + c.telegram.replace(/^@/, ''), '@' + c.telegram.replace(/^@/, '')]);
  if (c.email) rows.push(['Почта', 'mailto:' + c.email, c.email]);
  if (c.resume) rows.push(['Резюме', c.resume, 'открыть на hh.ru']);
  if (!rows.length && box.hasAttribute('data-home')) { box.remove(); return; }
  if (!rows.length) { box.innerHTML = `<h2>О работе</h2><p>${box.dataset.about || 'Концепт для вымышленного магазина «Лумека».'} Все цифры на странице замерены в тестах, реальных клиентов и продаж за ними нет.</p>`; return; }
  if (c.name) { const p = document.createElement('p'); p.textContent = c.name; box.append(p); }
  const ul = document.createElement('ul');
  for (const [t, h, v] of rows) { const li = document.createElement('li'), a = document.createElement('a'); a.href = h; a.textContent = v; li.append(t + ': ', a); ul.append(li); }
  box.append(ul);
})();
