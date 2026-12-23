// Учебный эмулятор Telegram Bot API: принимает те же запросы, что api.telegram.org, и хранит переписку в памяти.
// Умеет «ломаться» по команде, чтобы проверять повторы. Просмотр чата: http://127.0.0.1:<порт>/
import http from 'node:http';
export function telegramEmulator({ token = '100:TEST' } = {}) {
  const st = { messages: [], updates: [], calls: [], faults: [], uid: 1, mid: 1, waiters: [] };
  const push = u => {
    const up = { update_id: st.uid++, ...u }; st.updates.push(up); st.waiters.splice(0).forEach(f => f());
    if (st.webhook) return fetch(st.webhook.url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': st.webhook.secret_token ?? '' }, body: JSON.stringify(up) }).then(r => r.status).catch(() => 0);
  };
  const srv = http.createServer((req, res) => {
    const chunks = []; req.on('data', c => chunks.push(c)); req.on('end', async () => {
      const raw = Buffer.concat(chunks).toString(), url = new URL(req.url, 'http://x');
      const out = (code, o) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*' }); res.end(JSON.stringify(o)); };
      if (url.pathname === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(VIEW); }
      if (url.pathname === '/_messages') return out(200, st.messages);
      if (url.pathname === '/_fault') { st.faults.push(...JSON.parse(raw)); return out(200, { ok: true }); }
      const m = url.pathname.match(/^\/bot([^/]+)\/(\w+)$/); if (!m) return out(404, { ok: false, error_code: 404, description: 'Not Found' });
      if (m[1] !== token) return out(401, { ok: false, error_code: 401, description: 'Unauthorized' });
      const p = raw ? (req.headers['content-type']?.includes('json') ? JSON.parse(raw) : Object.fromEntries(new URLSearchParams(raw))) : Object.fromEntries(url.searchParams);
      const method = m[2]; st.calls.push({ method, p, at: Date.now() });
      if (method !== 'getUpdates' && st.faults.length) {
        const f = st.faults.shift();
        if (f.kind === 'drop') return req.socket.destroy();
        if (f.kind === '429') return out(429, { ok: false, error_code: 429, description: `Too Many Requests: retry after ${f.after}`, parameters: { retry_after: f.after } });
        if (f.kind === '500') return out(502, { ok: false, error_code: 502, description: 'Bad Gateway' });
      }
      if (method === 'setWebhook') { st.webhook = p.url ? { url: p.url, secret_token: p.secret_token } : null; return out(200, { ok: true, result: true }); }
      if (method === 'deleteWebhook') { st.webhook = null; return out(200, { ok: true, result: true }); }
      if (method === 'getWebhookInfo') return out(200, { ok: true, result: { url: st.webhook?.url ?? '', pending_update_count: 0 } });
      if (method === 'getMe') return out(200, { ok: true, result: { id: 100, is_bot: true, first_name: 'Лумека', username: 'lumeka_demo_bot' } });
      if (method === 'sendMessage') {
        if (!String(p.text ?? '').trim()) return out(400, { ok: false, error_code: 400, description: 'Bad Request: message text is empty' });
        if (p.text.length > 4096) return out(400, { ok: false, error_code: 400, description: 'Bad Request: message is too long' });
        if (p.parse_mode === 'HTML' && /<(?!\/?(b|i|u|s|a|code|pre|blockquote)\b)/.test(p.text)) return out(400, { ok: false, error_code: 400, description: "Bad Request: can't parse entities" });
        const rm = typeof p.reply_markup === 'string' ? JSON.parse(p.reply_markup) : p.reply_markup;
        const msg = { message_id: st.mid++, date: Math.floor(Date.now() / 1000), chat: { id: Number(p.chat_id) || p.chat_id, type: 'private' }, text: p.text, parse_mode: p.parse_mode, reply_markup: rm };
        st.messages.push(msg); return out(200, { ok: true, result: msg });
      }
      if (method === 'editMessageReplyMarkup' || method === 'editMessageText') {
        const x = st.messages.find(q => q.message_id === Number(p.message_id)), rm = typeof p.reply_markup === 'string' ? JSON.parse(p.reply_markup) : p.reply_markup;
        if (x && (p.text ?? x.text) === x.text && JSON.stringify(rm ?? null) === JSON.stringify(x.reply_markup ?? null)) return out(400, { ok: false, error_code: 400, description: 'Bad Request: message is not modified: specified new message content and reply markup are exactly the same as a current content and reply markup of the message' });
        if (x) { if (p.text) x.text = p.text; x.reply_markup = rm; }
        return out(200, { ok: true, result: x ?? true });
      }
      if (method === 'getUpdates') {
        const get = () => st.updates.filter(u => u.update_id >= Number(p.offset || 0));
        if (!get().length && Number(p.timeout)) await new Promise(r => { st.waiters.push(r); setTimeout(r, Math.min(p.timeout, 2) * 1000); });
        return out(200, { ok: true, result: get() });
      }
      return out(200, { ok: true, result: true });
    });
  });
  return {
    st, token, push,
    userSays: (chatId, text, extra = {}) => push({ message: { message_id: st.mid++, chat: { id: chatId, type: 'private' }, from: { id: chatId, first_name: extra.name ?? 'Гость' }, date: Math.floor(Date.now() / 1000), text, ...extra } }),
    press: (chatId, data, message_id) => push({ callback_query: { id: String(st.uid), from: { id: chatId, first_name: 'Ольга' }, message: { message_id, chat: { id: chatId } }, data } }),
    fail: (...f) => st.faults.push(...f),
    listen: (port = 0) => new Promise(r => srv.listen(port, '127.0.0.1', () => r(`http://127.0.0.1:${srv.address().port}`))),
    close: () => new Promise(r => { srv.closeAllConnections?.(); srv.close(r); })
  };
}
const VIEW = `<!doctype html><meta charset="utf-8"><title>Чат менеджера (эмулятор)</title><style>body{margin:0;background:#a9c3cf;font:16px/1.45 "Golos Text",system-ui;padding:18px}h1{font-size:15px;margin:0 0 14px;color:#24414c;font-weight:600}.m{background:#fff;border-radius:4px 14px 14px 14px;padding:10px 14px;margin:0 0 10px;max-width:460px;white-space:pre-wrap;box-shadow:0 1px 1px #0002}.m time{display:block;text-align:right;color:#7b919a;font-size:12px}.k{display:flex;gap:6px;max-width:488px;margin:-4px 0 12px}.k span{flex:1;background:#5b8499;color:#fff;text-align:center;border-radius:8px;padding:8px}</style><h1>Эмулятор Telegram: чат владельца магазина</h1><div id=c></div><script>
let n=0;async function f(){const a=await(await fetch('/_messages')).json();c.innerHTML=a.map(m=>'<div class=m>'+(m.parse_mode==='HTML'?m.text:m.text.replace(/</g,'&lt;'))+'<time>'+new Date(m.date*1000).toLocaleTimeString('ru',{hour:'2-digit',minute:'2-digit'})+'</time></div>'+(m.reply_markup&&m.reply_markup.inline_keyboard?m.reply_markup.inline_keyboard.map(r=>'<div class=k>'+r.map(b=>'<span>'+b.text+'</span>').join('')+'</div>').join(''):'')).join('');if(a.length!==n){n=a.length;scrollTo({top:1e6,behavior:'smooth'})}}f();setInterval(f,700)</script>`;
if (process.argv[1] === import.meta.filename) telegramEmulator().listen(Number(process.argv[2] || 8081)).then(u => console.log('Telegram-эмулятор:', u));
