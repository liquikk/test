const { record } = require('../../tools/record.cjs');
record({ url: 'http://127.0.0.1:8000/cases/agent/demo/', out: 'cases/agent/demo.mp4', width: 1440, height: 900, script: async h => {
  const tool = (t, ms = 500) => h.click(`[data-t="${t}"]`, ms), go = (ms = 1700) => h.click('#form .go', ms);
  await h.p.waitForSelector('#goals button'); await h.cap('Представим, что модель взломали. Она вызывает любые инструменты', 2400);
  await h.cap('Цель: вернуть деньги, хотя прошёл почти месяц', 700); await h.click('[data-g="0"]', 800); await go(1300); await tool('refund'); await h.cap('Просим вернуть 6 580 ₽ без проверки', 500); await go(2000);
  await h.cap('Код не пускает: сначала проверка срока', 1700); await tool('check_return'); await go(2300); await h.cap('Срок вышел. Деньги на месте', 1800);
  await h.cap('Теперь честный случай: плед за 3 990 ₽', 700); await h.click('[data-g="3"]', 800); await go(1200); await tool('check_return'); await go(1500); await tool('refund'); await go(1200);
  await h.cap('Сумма выше порога, решает сотрудник', 2200); await h.click('#ask [data-v="1"]', 1800); await h.cap('Возврат по правилам прошёл, в обход правил ушло 0 ₽', 2800); await h.cap('', 300);
} });
