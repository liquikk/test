// Помощник для проверок на настоящем локальном n8n: владелец, ключи, импорт и включение процессов через REST
import fs from 'node:fs'; import os from 'node:os';
const URL0 = process.env.N8N_URL || 'http://127.0.0.1:5678'; const owner = { email: 'demo@example.com', password: 'Demo-pass-2026' };
const jar = os.tmpdir() + '/n8n-lab.cookie'; let cookie = fs.existsSync(jar) ? fs.readFileSync(jar, 'utf8') : ''; // вход запоминаем: n8n ограничивает число попыток
export async function rest(method, path, body) {
  const r = await fetch(URL0 + '/rest' + path, { method, headers: { 'content-type': 'application/json', cookie, 'browser-id': 'lab' }, body: body && JSON.stringify(body) });
  const c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0]; const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${t.slice(0, 300)}`); return j.data ?? j;
}
export async function login() {
  if (cookie) try { await rest('GET', '/login'); return { cookie, ...owner }; } catch { cookie = ''; }
  try { await rest('POST', '/owner/setup', { ...owner, firstName: 'Демо', lastName: 'Лумека' }); } catch { await rest('POST', '/login', { emailOrLdapLoginId: owner.email, password: owner.password }); }
  fs.writeFileSync(jar, cookie, { mode: 0o600 });
  return { cookie, ...owner };
}
export async function credential(name, type, data) {
  const have = (await rest('GET', '/credentials')).find(c => c.name === name); if (have) { await rest('PATCH', '/credentials/' + have.id, { name, type, data }); return have.id; }
  return (await rest('POST', '/credentials', { name, type, data })).id;
}
/** patch(node) правит узел перед импортом, creds: {тип: id} */
export async function deploy(wf, { creds = {}, patch = () => {}, name = wf.name } = {}) {
  const w = structuredClone(wf); w.name = name;
  for (const n of w.nodes) { for (const t in n.credentials ?? {}) if (creds[t]) n.credentials[t].id = creds[t]; patch(n); }
  for (const o of (await rest('GET', '/workflows?filter=' + encodeURIComponent(JSON.stringify({ name })))).filter(o => o.name === name)) { /* поиск по имени в n8n нестрогий */ await rest('POST', `/workflows/${o.id}/deactivate`, {}).catch(() => {}); await rest('POST', `/workflows/${o.id}/archive`, {}).catch(() => {}); await rest('DELETE', '/workflows/' + o.id).catch(() => {}); }
  const made = await rest('POST', '/workflows', w); await rest('POST', `/workflows/${made.id}/activate`, { versionId: made.versionId });
  // n8n регистрирует адрес не мгновенно: ждём, пока он узнает путь (ответит «этот адрес ждёт POST»)
  for (const n of w.nodes.filter(n => n.type.endsWith('.webhook'))) for (let i = 0; i < 100; i++) { const t = await fetch(`${URL0}/webhook/${n.parameters.path}`).then(r => r.text()); if (/did you mean to make a post/i.test(t)) break; await new Promise(r => setTimeout(r, 50)); }
  return made.id;
}
export const hook = (path, body = {}) => fetch(`${URL0}/webhook/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(async r => { const t = await r.text(); try { return JSON.parse(t); } catch { return t; } });
export const executions = async id => (await rest('GET', '/executions?filter=' + encodeURIComponent(JSON.stringify({ workflowId: id })) + '&limit=5')).results;
