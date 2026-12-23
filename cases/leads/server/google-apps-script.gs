// Google Таблица вместо CRM. Расширения -> Apps Script -> вставить -> Развернуть как веб-приложение (доступ: все).
// Адрес развёртывания и SECRET впишите в .env сервера.
const SECRET = 'придумайте-длинную-строку';
const COLS = ['id', 'created', 'name', 'phone', 'product', 'comment', 'source', 'status'];
function doPost(e) {
  const body = JSON.parse(e.postData.contents);
  if (body.secret !== SECRET) return out({ ok: false, error: 'неверный ключ' });
  const lock = LockService.getScriptLock(); lock.waitLock(10000);           // две заявки разом не затрут друг друга
  try {
    const sh = SpreadsheetApp.getActive().getSheetByName('Заявки') || SpreadsheetApp.getActive().insertSheet('Заявки');
    if (!sh.getLastRow()) sh.appendRow(COLS);
    const ids = sh.getRange(1, 1, sh.getLastRow(), 1).getValues().map(r => String(r[0]));
    const i = ids.indexOf(String(body.row.id)), row = COLS.map(c => body.row[c]);
    const n = i > 0 ? i + 1 : sh.getLastRow() + 1;                          // повтор обновит строку, а не добавит вторую
    sh.getRange(n, 1, 1, COLS.length).setValues([row]);
    return out({ ok: true, row: n });
  } finally { lock.releaseLock(); }
}
const out = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
