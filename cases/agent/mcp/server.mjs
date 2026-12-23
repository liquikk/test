// MCP-сервер: те же инструменты и те же ограничения для Claude Code, Claude Desktop и других клиентов MCP.
// Подключить: claude mcp add lumeka -- node cases/agent/mcp/server.mjs      Зависимостей нет, протокол JSON-RPC по stdio.
import fs from 'node:fs'; import readline from 'node:readline'; import { TOOLS, createDesk } from '../core/tools.mjs';
const orders = JSON.parse(fs.readFileSync(process.env.ORDERS_FILE ?? new URL('../data/orders.json', import.meta.url)));
const queue = [], desk = createDesk(orders, { today: process.env.TODAY, approve: async a => { queue.push(a); if (process.env.APPROVALS_FILE) fs.appendFileSync(process.env.APPROVALS_FILE, JSON.stringify({ at: new Date().toISOString(), ...a }) + '\n'); return null; } });
const send = m => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n'), READ = new Set(['find_order', 'track_delivery', 'check_return']);
readline.createInterface({ input: process.stdin }).on('line', async line => {
  let m; try { m = JSON.parse(line); } catch { return send({ id: null, error: { code: -32700, message: 'Не JSON' } }); } if (m.id === undefined) return; const { id, method, params } = m;
  if (method === 'initialize') return send({ id, result: { protocolVersion: params?.protocolVersion ?? '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'lumeka-support', version: '1.0.0' }, instructions: 'Поддержка магазина «Лумека». Сначала find_order с номером заказа и последними 4 цифрами телефона.' } });
  if (method === 'ping') return send({ id, result: {} });
  if (method === 'tools/list') return send({ id, result: { tools: TOOLS.map(t => ({ name: t.name, description: t.description, inputSchema: t.parameters, annotations: { readOnlyHint: READ.has(t.name), destructiveHint: t.name === 'refund' } })) } });
  if (method === 'tools/call') { const r = await desk.call(params.name, params.arguments ?? {}); return send({ id, result: { content: [{ type: 'text', text: JSON.stringify(r) }], isError: !r.ok } }); }
  send({ id, error: { code: -32601, message: `Нет метода ${method}` } });
});
