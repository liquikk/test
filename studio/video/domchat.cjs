const { record } = require('../../tools/record.cjs');
record({ url: 'http://127.0.0.1:8000/cases/domchat/app/', out: 'cases/domchat/demo.mp4', width: 1440, height: 860, script: async h => {
  await h.p.waitForSelector('html[data-ready]'); await h.wait(3400); await h.type('#text', 'С новым годом, мама ❤️', 300); await h.click('#send', 200); await h.p.waitForSelector('.act .btn', { timeout: 40000 }); await h.wait(1500); await h.type('.act input', 'мама', 400); await h.click('[data-a=link]', 1700);
} });
