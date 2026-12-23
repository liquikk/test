// Сервер приёма заявок без внешних зависимостей. Запуск: node --env-file=.env server/server.mjs
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { LeadDesk } from '../core/lead-core.mjs'; import { step, thanks } from '../core/bot-dialog.mjs';
import { telegram, bitrix24, googleSheet, noCrm } from './adapters.mjs'; import { fileStore } from './store-file.mjs';

export function createApp({ token, managerChat, tgBase, hook, sheetUrl, sheetSecret, file = 'leads.json', allowOrigin = '*', clock, rules, log = () => {} }) {
  const tg = telegram({ token, managerChat, base: tgBase });
  const crm = hook ? bitrix24({ hook }) : sheetUrl ? googleSheet({ url: sheetUrl, secret: sheetSecret }) : noCrm;
  const desk = new LeadDesk({ store: fileStore(file), channels: { manager: tg, crm }, clock, rules, onEvent: (n, d) => log(n, d.id ?? d.lead?.id ?? '', d.task?.channel ?? '', d.task?.error ?? '') });
  const dialogs = new Map(), hits = new Map(); let offset = 0, alive = false, ticking = null;
  const kick = () => ticking ??= desk.tick().finally(() => ticking = null);

  async function reply(chat_id, r) {
    const reply_markup = r.contact ? { keyboard: [[{ text: r.contact, request_contact: true }]], resize_keyboard: true, one_time_keyboard: true } : r.buttons ? { keyboard: [r.buttons.map(text => ({ text }))], resize_keyboard: true, one_time_keyboard: true } : { remove_keyboard: true };
    await tg.api('sendMessage', { chat_id, text: r.text, reply_markup });
  }
  async function onUpdate(u) {
    if (u.callback_query) {
      const q = u.callback_query, [status, id] = q.data.split(':');
      if (String(q.message.chat.id) !== String(managerChat)) return;
      const r = desk.setStatus(Number(id), status, q.from.first_name);
      await tg.api('answerCallbackQuery', { callback_query_id: q.id, text: r.ok ? (r.same ? 'Уже отмечено' : 'Готово') : r.reason });
      if (r.ok && !r.same) await tg.api('editMessageReplyMarkup', { chat_id: q.message.chat.id, message_id: q.message.message_id, reply_markup: { inline_keyboard: status === 'work' ? [[{ text: `В работе: ${q.from.first_name}. Закрыть`, callback_data: `done:${id}` }]] : [] } });
      return kick();
    }
    const m = u.message; if (!m) return;
    const r = step(dialogs.get(m.chat.id), { text: m.text, phone: m.contact?.phone_number }); dialogs.set(m.chat.id, r.state);
    for (const x of r.replies) await reply(m.chat.id, x);
    if (r.lead) { const a = desk.accept({ ...r.lead, key: `tg-${u.update_id}` }); await reply(m.chat.id, { text: a.lead ? thanks(a) : Object.values(a.errors)[0] }); kick(); }
  }
  async function poll() {
    while (alive) try {
      for (const u of (await tg.api('getUpdates', { offset, timeout: 25 }, 35000)).result) { offset = u.update_id + 1; await onUpdate(u).catch(e => log('update-error', e.message)); }
    } catch (e) { log('poll-error', e.message); await new Promise(r => setTimeout(r, 1000)); }
  }
  const srv = http.createServer((req, res) => {
    const out = (code, o) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': allowOrigin, 'access-control-allow-headers': 'content-type' }); res.end(JSON.stringify(o)); };
    if (req.method === 'OPTIONS') return out(204, {});
    if (req.method === 'GET' && req.url === '/health') return out(200, { ok: true, stuck: desk.store.stuck().length, waiting: desk.store.pending().length });
    if (req.method !== 'POST' || req.url !== '/lead') return out(404, { error: 'нет такого адреса' });
    const ip = req.socket.remoteAddress, now = Date.now(), h = (hits.get(ip) || []).filter(t => now - t < 60000); h.push(now); hits.set(ip, h);
    if (h.length > 30) return out(429, { error: 'Слишком много заявок подряд, попробуйте через минуту' });
    let raw = ''; req.on('data', c => { raw += c; if (raw.length > 10000) req.destroy(); });
    req.on('end', () => {
      let body; try { body = JSON.parse(raw); } catch { return out(400, { error: 'ожидается JSON' }); }
      const r = desk.accept({ ...body, source: 'site' });
      if (r.status === 'invalid') return out(422, { errors: r.errors });
      out(200, { status: r.status, id: r.lead?.id ?? null }); kick();
    });
  });
  let timer;
  return {
    desk, kick, async start(port = 8080, tickMs = 1000) { alive = true; if (token) poll(); timer = setInterval(kick, tickMs); await new Promise(r => srv.listen(port, r)); return srv.address().port; },
    async stop() { alive = false; clearInterval(timer); srv.closeAllConnections?.(); await new Promise(r => srv.close(r)); }
  };
}
if (process.argv[1] === import.meta.filename) {
  const e = process.env; if (!e.TG_TOKEN || !e.TG_MANAGER_CHAT) { console.error('Заполните .env: нужны TG_TOKEN и TG_MANAGER_CHAT (образец в .env.example)'); process.exit(1); }
  const app = createApp({ token: e.TG_TOKEN, managerChat: e.TG_MANAGER_CHAT, tgBase: e.TG_BASE, hook: e.B24_HOOK, sheetUrl: e.SHEET_URL, sheetSecret: e.SHEET_SECRET, file: e.DATA_FILE || 'leads.json', allowOrigin: e.ALLOW_ORIGIN || '*', log: (...a) => console.log(new Date().toISOString(), ...a) });
  console.log('Приём заявок: порт', await app.start(Number(e.PORT || 8080)));
}
