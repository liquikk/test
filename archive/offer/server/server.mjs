// BITRIX_HOOK=https://<портал>.bitrix24.ru/rest/1/<ключ>/ BITRIX_TOKEN=<ключ исходящего вебхука> BASE_URL=https://kp.example.ru node server/server.mjs
import http from 'node:http'; import fs from 'node:fs'; import { timingSafeEqual } from 'node:crypto'; import { Offers } from '../core/offers.mjs'; import { promptFor } from '../core/intro.mjs'; import { sqliteStore } from './store.mjs';
const root = new URL('..', import.meta.url).pathname, TYPES = { html: 'text/html; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', woff2: 'font/woff2', jpg: 'image/jpeg', svg: 'image/svg+xml' };
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

/** Битрикс24 отвечает 200 даже на ошибку, поэтому смотрим внутрь ответа */
export const bitrix = hook => async (method, params) => { const r = await fetch(`${hook}${method}.json`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(params), signal: AbortSignal.timeout(10000) }), j = await r.json().catch(() => ({})); if (j.error || !r.ok) throw Object.assign(Error(j.error_description || j.error || `HTTP ${r.status}`), { fatal: /NOT_FOUND|ACCESS_DENIED|INVALID/i.test(j.error ?? '') }); return j; };
export const model = (url, key, name) => async deal => { const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` }, body: JSON.stringify({ model: name, messages: promptFor(deal), temperature: .4, max_tokens: 220 }), signal: AbortSignal.timeout(60000) }); return (await r.json()).choices[0].message.content; };
async function body(req) { let n = 0; const parts = []; for await (const c of req) { n += c.length; if (n > 2e4) throw Object.assign(Error('слишком большой запрос'), { code: 413 }); parts.push(c); } return Buffer.concat(parts).toString('utf8'); }

export function makeServer({ offers, token }) {
  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x'), json = (x, code = x?.error ? 400 : 200) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(x)); };
    try {
      if (req.method === 'POST' && u.pathname === '/bitrix') { const f = new URLSearchParams(await body(req)); if (!token || !same(f.get('auth[application_token]') ?? '', token)) return json({ error: 'чужой запрос' }, 403); const id = f.get('data[FIELDS][ID]'); if (!/^\d{1,12}$/.test(id ?? '')) return json({ error: 'нет номера сделки' }); json({ ok: true }); return void offers.onDeal(id).catch(e => { console.error('Сделка', id, e.message); offers.store.addTask({ deal: 'повтор ' + id, method: 'повтор', params: { id }, next: offers.now() + 15000, tries: 0 }); }); }
      const m = u.pathname.match(/^\/api\/o\/([\w-]{8,64})(?:\/(opened|change|accept|ask|send))?$/);
      if (m) { const [, t, act] = m, k = u.searchParams.get('m'); if (!act) { const v = offers.view(t, k); return json(v, v.error ? 404 : 200); } if (req.method !== 'POST') return json({ error: 'нужен POST' }, 405); let b; try { b = JSON.parse(await body(req) || '{}'); } catch (e) { return json({ error: e.code ? e.message : 'не JSON' }, e.code ?? 400); }
        return json(await { opened: async () => { await offers.opened(t); return { ok: true }; }, change: () => offers.change(t, b.items), accept: () => offers.accept(t, b), ask: () => offers.ask(t, b.text), send: () => offers.send(t, k, b.intro) }[act]()); }
      const f = /^\/o\/[\w-]{8,64}$/.test(u.pathname) ? 'view/offer.html' : u.pathname.match(/^\/((?:view|core)\/[\w./-]+\.(?:mjs|css|woff2|jpg|svg))$/)?.[1]; if (!f || f.includes('..') || !fs.existsSync(root + f)) return json({ error: 'не найдено' }, 404);
      res.writeHead(200, { 'content-type': TYPES[f.split('.').pop()], 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex', 'x-frame-options': 'DENY' }); fs.createReadStream(root + f).pipe(res);
    } catch (e) { if (!res.headersSent) json({ error: e.code === 413 ? e.message : 'ошибка сервера' }, e.code === 413 ? 413 : 500); console.error(e.message); }
  });
  return server;
}
/** Повтор события: метод «повтор» выполняется здесь, остальное уходит в Битрикс24 */
export function wire({ hook, store, ...rest }) { const call = bitrix(hook), offers = new Offers({ store, ...rest, bx: (m, p) => m === 'повтор' ? offers.onDeal(p.id) : call(m, p) }); return offers; }
if (process.argv[1] === new URL(import.meta.url).pathname) {
  const { BITRIX_HOOK, BITRIX_TOKEN, BASE_URL = 'http://127.0.0.1:8088', LLM_URL, LLM_KEY = '', LLM_MODEL, DB = 'offers.db', PORT = 8088 } = process.env; if (!BITRIX_HOOK || !BITRIX_TOKEN) { console.error('Нужны BITRIX_HOOK и BITRIX_TOKEN, см. README.md'); process.exit(1); }
  const offers = wire({ hook: BITRIX_HOOK, store: sqliteStore(DB), base: BASE_URL, writeIntro: LLM_URL ? model(LLM_URL, LLM_KEY, LLM_MODEL) : null }); setInterval(() => offers.flush().catch(e => console.error(e.message)), 5000); makeServer({ offers, token: BITRIX_TOKEN }).listen(PORT, () => console.log(`Предложения: ${BASE_URL}`));
}
