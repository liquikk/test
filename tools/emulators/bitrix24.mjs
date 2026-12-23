// Учебный эмулятор REST Битрикс24 (входящий вебхук): crm.lead.add / update / list. Ошибки включаются по команде.
import http from 'node:http';
export function bitrixEmulator({ path = '/rest/1/testkey/' } = {}) {
  const st = { leads: [], calls: [], faults: [], id: 100 };
  const srv = http.createServer((req, res) => {
    let raw = ''; req.on('data', c => raw += c); req.on('end', () => {
      const out = (code, o) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(o)); };
      const url = new URL(req.url, 'http://x'); if (!url.pathname.startsWith(path)) return out(401, { error: 'INVALID_CREDENTIALS', error_description: 'Invalid request credentials' });
      const method = url.pathname.slice(path.length).replace(/\.json$/, ''), p = raw ? JSON.parse(raw) : {}; st.calls.push({ method, p });
      const f = st.faults.shift(); if (f === 'limit') return out(503, { error: 'QUERY_LIMIT_EXCEEDED', error_description: 'Too many requests' }); if (f === 'down') return req.socket.destroy();
      let result;
      if (method === 'crm.lead.add') { const l = { ID: String(++st.id), ...p.fields }; st.leads.push(l); result = st.id; if (f === 'lost-answer') return req.socket.destroy(); }
      else if (method === 'crm.lead.update') { const l = st.leads.find(x => x.ID === String(p.id)); if (!l) return out(400, { error: 'Not found' }); Object.assign(l, p.fields); result = true; }
      else if (method === 'crm.lead.list') result = st.leads.filter(l => Object.entries(p.filter || {}).every(([k, v]) => String(l[k.replace(/^=/, '')]) === String(v))).map(l => ({ ID: l.ID }));
      else return out(404, { error: 'ERROR_METHOD_NOT_FOUND', error_description: 'Method not found!' });
      out(200, { result, time: { duration: 0.01 } });
    });
  });
  return { st, fail: (...f) => st.faults.push(...f), listen: (port = 0) => new Promise(r => srv.listen(port, '127.0.0.1', () => r(`http://127.0.0.1:${srv.address().port}${path}`))), close: () => new Promise(r => { srv.closeAllConnections?.(); srv.close(r); }) };
}
