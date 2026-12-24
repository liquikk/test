const { record } = require('../../tools/record.cjs');
record({ url: 'http://127.0.0.1:8000/cases/redpen/app/', out: 'cases/redpen/demo.mp4', width: 1440, height: 860, script: async h => {
  await h.p.waitForSelector('#go'); await h.wait(1600); await h.click('#go', 900); await h.cap('Слева документ, справа ответ нейросети', 3000); await h.cap('Модель советует заказать пудру. Но заканчивается молоко', 2600); await h.cap('', 200); await h.click('.ph[data-k="3"]', 900); await h.click('#check', 3000); await h.click('#next', 900);
  await h.cap('Срок возврата взят из соседнего правила', 2200); await h.cap('', 200); await h.click('.ph[data-k="' + JSON.parse(require('fs').readFileSync('cases/redpen/packs/lumeka.json')).rounds[1].wrong[0] + '"]', 800); await h.click('#check', 2800); await h.click('#next', 900);
  await h.cap('А здесь ошибок нет, и это тоже надо уметь признать', 2600); await h.cap('', 200); await h.click('#check', 2600);
  await h.cap('Свой набор собирается за пять минут', 600); await h.click('#mk', 1800); await h.cap('', 300);
} });
