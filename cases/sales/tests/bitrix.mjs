// Учебный Битрикс24: контакты, сделки, товары, задачи. Отвечает в том же формате, что REST портала, и ломается по команде
import http from 'node:http'; import { portal } from '../demo/portal.mjs';
export function bitrix() {
  const P = portal(), { S, run } = P; S.fault = [];
  const srv = http.createServer((q, r) => { let b = ''; q.on('data', c => b += c); q.on('end', () => {
    const out = (c, o) => { r.writeHead(c, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)); }, m = q.url.split('/').pop().replace(/\.json$/, ''), p = JSON.parse(b || '{}'); S.calls.push({ m, p });
    const f = S.fault.find(x => (x.m === m || x.m === '*') && x.n !== 0); if (f) f.n--;
    if (f?.kind === 'down') return q.socket.destroy(); if (f?.kind === 'limit') return out(503, { error: 'QUERY_LIMIT_EXCEEDED', error_description: 'Too many requests' });
    if (!run[m]) return out(404, { error: 'ERROR_METHOD_NOT_FOUND' }); let result; try { result = run[m](p); } catch (e) { return out(400, { error: '', error_description: e.message }); }
    if (f?.kind === 'lost') return q.socket.destroy(); out(200, { result, time: { duration: 0.01 } });
  }); });
  return { S, fail: (m, kind, n = 1) => S.fault.push({ m, kind, n }), reset: () => { P.reset(); S.fault = []; }, listen: () => new Promise(r => srv.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${srv.address().port}/rest/1/testkey`))) };
}
