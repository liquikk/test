// Каналы наружу: Telegram, Битрикс24, Google Таблица. Каждый кидает ошибку, если не получилось: повторит очередь.
import { managerMessage } from '../core/messages.mjs';
import { prettyPhone } from '../core/lead-core.mjs';

async function call(url, body, timeoutMs = 8000) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.ok === false || j.error) {
    const e = new Error(j.description || j.error_description || j.error || `HTTP ${r.status}`);
    if (j.parameters?.retry_after) e.retryAfter = j.parameters.retry_after; throw e;
  }
  return j;
}

export function telegram({ token, managerChat, base = 'https://api.telegram.org' }) {
  const api = (m, b, t) => call(`${base}/bot${token}/${m}`, b, t);
  return {
    api,
    async send(kind, lead) {
      const m = managerMessage(kind, lead);
      await api('sendMessage', { chat_id: managerChat, text: m.text, parse_mode: 'HTML', reply_markup: m.actions && { inline_keyboard: [m.actions.map(([text, callback_data]) => ({ text, callback_data }))] } });
    }
  };
}

/** hook: адрес входящего вебхука вида https://<портал>.bitrix24.ru/rest/1/<ключ>/ */
export function bitrix24({ hook }) {
  const STATUS = { new: 'NEW', work: 'IN_PROCESS', done: 'CONVERTED', refused: 'JUNK' };
  const fields = l => ({
    TITLE: `Лумека: заявка №${l.id}`, NAME: l.name, PHONE: [{ VALUE: l.phone, VALUE_TYPE: 'WORK' }], STATUS_ID: STATUS[l.status], SOURCE_ID: l.source === 'bot' ? 'WEBFORM' : 'WEB',
    COMMENTS: [l.product, l.comment, ...l.notes.map(n => 'Ещё раз: ' + n.text)].filter(Boolean).join('\n'), ORIGINATOR_ID: 'lumeka', ORIGIN_ID: String(l.id)
  });
  return {
    async push(l) {
      // Ответ мог потеряться уже после создания лида, поэтому сначала ищем по нашему номеру
      const id = l.crmId ?? (await call(hook + 'crm.lead.list.json', { filter: { '=ORIGINATOR_ID': 'lumeka', '=ORIGIN_ID': String(l.id) }, select: ['ID'] })).result[0]?.ID;
      if (id) { const { PHONE, ...rest } = fields(l); await call(hook + 'crm.lead.update.json', { id, fields: rest }); return String(id); }
      return String((await call(hook + 'crm.lead.add.json', { fields: fields(l) })).result);
    }
  };
}

/** url: адрес веб-приложения Google Apps Script (google-apps-script.gs) */
export function googleSheet({ url, secret }) {
  // Ячейка, которая начинается с = + - @, выполнится как формула. Апостроф делает её обычным текстом
  const safe = s => /^[=+\-@]/.test(String(s)) ? "'" + s : s;
  return { async push(l) { const j = await call(url, { secret, row: { id: l.id, name: safe(l.name), phone: "'" + prettyPhone(l.phone), product: safe(l.product), comment: safe([l.comment, ...l.notes.map(n => n.text)].filter(Boolean).join(' | ')), source: l.source, status: l.status, created: new Date(l.createdAt).toISOString() } }); return 'row' + j.row; } };
}
export const noCrm = { async push() { return null; } };
