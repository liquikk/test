// Приёмник для Google Таблицы. Расширения -> Apps Script -> вставить -> Развернуть как веб-приложение.
// Каждый документ занимает одну строку: повторный запуск обновляет её, а не добавляет вторую.
const SECRET = 'придумайте-длинную-строку';
function doPost(e) {
  const b = JSON.parse(e.postData.contents); if (b.secret !== SECRET) return out({ ok: false, error: 'неверный ключ' });
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const book = SpreadsheetApp.getActive();
    for (const s of b.sheets) {
      const sh = book.getSheetByName(s.name) || book.insertSheet(s.name); if (!sh.getLastRow()) sh.appendRow(s.head);
      const keys = sh.getRange(1, 1, sh.getLastRow(), 1).getValues().map(r => String(r[0]));
      for (const row of s.rows) { const i = keys.indexOf(String(row[0])), n = i > 0 ? i + 1 : keys.push(String(row[0])); sh.getRange(n, 1, 1, row.length).setNumberFormat('@').setValues([row]); }
    }
    return out({ ok: true });
  } finally { lock.releaseLock(); }
}
const out = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
