const { record } = require('../../tools/record.cjs');
record({ url: 'http://127.0.0.1:8000/cases/leads/demo/', out: 'cases/leads/demo.mp4', width: 1360, height: 820, poster: 'cases/leads/cover.jpg', script: async h => {
  await h.p.evaluate(() => scrollTo(0, 178)); await h.cap('Клиент оставляет заявку на сайте', 1300); await h.click('.go', 1500); await h.cap('Она сразу в CRM и в чате менеджера', 2000);
  await h.cap('Отправим ещё раз с тем же номером'); await h.type('[name=comment]', 'И ещё один розовый'); await h.click('.go', 1500); await h.cap('Дубля нет: заявка №1 дополнена', 2200);
  await h.cap('Теперь отключим CRM', 700); await h.click('label:has(#crm)', 700); await h.type('[name=name]', 'Игорь'); await h.type('[name=phone]', '8 903 555-11-22'); await h.click('.go', 1500);
  await h.cap('Заявка сохранена, менеджер её видит, CRM ждёт в очереди', 2600); await h.click('label:has(#crm)', 1300); await h.cap('CRM вернулась, и заявка дошла ровно один раз', 2400);
  await h.cap('Третий клиент пишет боту', 700); await h.click('#t-bot', 500); await h.click('#keys >> text=Начать', 800); await h.type('#botform input', 'Мария'); await h.click('#botform button', 800); await h.click('#keys >> text=Отправить мой номер', 800); await h.click('#keys >> text=Без комментария', 1300); await h.click('#keys >> text=Отправить заявку', 1600);
  await h.cap('Бот и сайт ведут в одну таблицу', 2200); await h.cap('Проходит 30 минут, заявки никто не взял', 700); await h.click('#p30', 1600); await h.cap('Менеджер получает одно напоминание по каждой', 2200); await h.click(h.p.locator('#mgr >> text=Взять в работу').last(), 1300); await h.cap('Взял в работу, статус в CRM сменился', 2400); await h.cap('', 300);
} });
