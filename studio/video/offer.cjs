const { record } = require('../../tools/record.cjs');
record({ url: 'http://127.0.0.1:8000/cases/offer/demo/', out: 'cases/offer/demo.mp4', width: 1440, height: 860, script: async h => {
  await h.p.waitForSelector('html[data-ready]'); await h.p.selectOption('#deal', '42'); await h.wait(500); await h.cap('Сделка в Битрикс24: товары и заметка для своих', 2300); await h.click('#go', 200); await h.p.waitForSelector('.boss textarea'); await h.cap('Предложение собралось. Менеджер читает и отправляет', 3200); await h.click('[data-a=send]', 1400); await h.cap('Теперь это видит клиент. Девять китов', 2000);
  await h.move('.kp [data-add]'); await h.cap('Двенадцать стоят дешевле девяти, и страница говорит об этом сама', 2600); await h.click('.kp [data-add]', 1500); await h.cap('Сумма пересчитана, каждый кит стал дешевле', 1900);
  await h.type('.kp [name=name]', 'Ольга Крылова'); await h.click('.kp [data-f=accept] .btn', 1500); await h.cap('Клиент согласен', 1300); await h.p.evaluate(() => scrollTo({ top: 0, behavior: 'smooth' })); await h.wait(900); await h.cap('Сделка обновилась, менеджеру поставлено дело: выставить счёт', 3000); await h.cap('', 300);
} });
