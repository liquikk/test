const { record } = require('../../tools/record.cjs');
record({ url: 'http://127.0.0.1:8000/cases/documents/demo/', out: 'cases/documents/demo.mp4', width: 1440, height: 860, bottom: 104, script: async h => {
  await h.p.waitForSelector('#list button'); await h.p.waitForFunction(() => /остановлено/i.test(document.getElementById('sum').textContent)); await h.cap('Четырнадцать счетов прочитаны и проверены прямо в браузере', 2400);
  const open = (f, ms = 1200) => h.click(`#list button:has-text("${f}")`, ms);
  await open('schet-218-vosk.pdf'); await h.cap('Синим отмечено, откуда взято каждое поле', 2200);
  await h.cap('Этот счёт похож на обычный', 500); await open('svetovod_1140'); await h.cap('Но расчётный счёт сменился. Так выглядит подмена реквизитов', 2800);
  await h.cap('Здесь НДС начислен сверху, а не выделен из суммы', 400); await open('svetovod_1132'); await h.wait(2000);
  await h.cap('Этот счёт уже присылали', 400); await open('Копия schet-218'); await h.wait(1900);
  await h.cap('В файл для банка попадают только проверенные', 900); await h.move('#bank'); await h.wait(2400); await h.cap('', 300);
} });
