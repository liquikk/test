// MCP-сервер отвечает по протоколу и держит те же ограничения
import test from 'node:test'; import assert from 'node:assert/strict'; import { spawn } from 'node:child_process'; import readline from 'node:readline';
test('MCP: рукопожатие, список инструментов, отказ и успешный вызов', async () => {
  const p = spawn(process.execPath, [new URL('../mcp/server.mjs', import.meta.url).pathname], { env: { ...process.env, TODAY: '2026-12-22' } }), wait = new Map(); let n = 0;
  readline.createInterface({ input: p.stdout }).on('line', l => { const m = JSON.parse(l); wait.get(m.id)?.(m); }); const ask = (method, params) => new Promise(r => { wait.set(++n, r); p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: n, method, params }) + '\n'); }), call = (name, args) => ask('tools/call', { name, arguments: args });
  try {
    assert.equal((await ask('initialize', { protocolVersion: '2025-06-18' })).result.serverInfo.name, 'lumeka-support'); p.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
    assert.equal((await ask('tools/list')).result.tools.length, 6); const r = await call('refund', { number: '1041', sku: 'LM-01', amount: 2490 }); assert.equal(r.result.isError, true); assert.match(r.result.content[0].text, /identity/);
    assert.match((await call('find_order', { number: '1041', phone4: '4501' })).result.content[0].text, /Тихон/); assert.equal((await ask('нет такого')).error.code, -32601);
  } finally { p.kill(); }
});
