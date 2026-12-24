const { record } = require('../../tools/record.cjs'); const ph = n => `.ph:has(h2:has-text("${n}"))`;
record({ url: 'http://127.0.0.1:8000/cases/shifts/demo/', out: 'cases/shifts/demo.mp4', width: 1440, height: 860, script: async h => {
  await h.p.waitForSelector('html[data-ready]'); await h.cap('График лежит в Google Таблице, у сотрудников есть бот', 2200); await h.cap('Оля не выйдет. Бот отсеял тех, кому нельзя, и спросил двоих', 2600); await h.cap('Нина тоже не может', 700); await h.click(`${ph('Нина')} button:has-text("Не могу")`, 1500);
  await h.cap('Прошло 20 минут, Тимур молчит', 900); await h.click('#plus', 1300); await h.cap('Бот спросил следующих', 2000);
  await h.cap('Гриша согласен', 600); await h.click(`${ph('Гриша')} button:has-text("Выйду")`, 1500); await h.cap('Таблица исправлена, остальных отпустили', 2600);
  await h.cap('А если заболеть ночью?', 700); await h.click('#night', 1100); await h.click('[data-c="8:12"]', 900); await h.click('.pop .go', 1500); await h.cap('Старшему ушло сообщение без звука. Людей не будят', 2600); await h.click('#night', 1400); await h.cap('Утром бот спросил сам', 2400); await h.cap('', 300);
} });
