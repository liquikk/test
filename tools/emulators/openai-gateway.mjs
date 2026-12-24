// Переходник к локальным моделям. Настоящие сервисы отдают просьбу вызвать инструмент полем tool_calls,
// а учебный локальный сервер пишет её текстом <tool_call>. Переходник приводит ответ к обычному виду OpenAI API.
// node openai-gateway.mjs   Переменные: CHAT_URL, EMB_URL, PORT, SLOW (мс, задержка для проверок)
import http from 'node:http';
const CHAT = process.env.CHAT_URL ?? 'http://127.0.0.1:8090/v1', EMB = process.env.EMB_URL ?? 'http://127.0.0.1:8091/v1';
const asText = m => m.tool_calls?.length ? { role: 'assistant', content: [m.content, ...m.tool_calls.map(c => `<tool_call>\n<function=${c.function.name}>\n${Object.entries(JSON.parse(c.function.arguments || '{}')).map(([k, v]) => `<parameter=${k}>\n${typeof v === 'string' ? v : JSON.stringify(v)}\n</parameter>\n`).join('')}</function>\n</tool_call>`)].filter(Boolean).join('\n') } : m.role === 'tool' ? { role: 'tool', tool_call_id: m.tool_call_id, content: m.content } : { role: m.role, content: Array.isArray(m.content) ? m.content.map(x => x.text ?? '').join('') : m.content };
export function toCalls(text, tools = []) {
  const calls = [], rest = String(text ?? '').replace(/<think>[\s\S]*?(<\/think>|$)/g, '').replace(/<tool_call>([\s\S]*?)(<\/tool_call>|$)/g, (_, b) => {
    const x = b.match(/<function=([\w-]+)>([\s\S]*?)(<\/function>|$)/); if (!x) return '';
    const props = tools.find(t => t.function.name === x[1])?.function.parameters?.properties ?? {}, args = {};
    for (const p of x[2].matchAll(/<parameter=([\w-]+)>\s*([\s\S]*?)\s*<\/parameter>/g)) { const t = props[p[1]]?.type; args[p[1]] = t === 'number' || t === 'integer' ? Number(p[2].replace(/[^\d.-]/g, '')) : t === 'boolean' ? /^(true|да)$/i.test(p[2]) : t === 'object' || t === 'array' ? JSON.parse(p[2]) : p[2]; }
    calls.push({ id: 'call_' + Math.random().toString(36).slice(2, 10), type: 'function', function: { name: x[1], arguments: JSON.stringify(args) } }); return '';
  }).trim();
  return { content: rest || (calls.length ? null : ''), ...(calls.length && { tool_calls: calls }) };
}
export const gateway = () => http.createServer((q, r) => { let b = ''; q.on('data', c => b += c); q.on('end', async () => {
  const send = (code, o) => { r.writeHead(code, { 'content-type': 'application/json' }); r.end(typeof o === 'string' ? o : JSON.stringify(o)); };
  try {
    if (q.url.endsWith('/embeddings')) { const p = JSON.parse(b); const a = await fetch(EMB + '/embeddings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ input: p.input }) }); return send(a.status, await a.text()); }
    if (!q.url.endsWith('/chat/completions')) return send(200, { data: [{ id: 'local' }] });
    const p = JSON.parse(b), a = await fetch(CHAT + '/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: p.messages.map(asText), tools: p.tools, temperature: p.temperature ?? 0, max_tokens: p.max_tokens > 0 ? p.max_tokens : 300, response_format: p.response_format?.type === 'json_schema' ? { type: 'json_object', schema: p.response_format.json_schema.schema } : p.response_format }) });
    if (!a.ok) return send(a.status, await a.text()); const j = await a.json(), msg = { role: 'assistant', ...toCalls(j.choices[0].message.content, p.tools) }, done = msg.tool_calls ? 'tool_calls' : 'stop';
    if (!p.stream) { j.choices[0] = { index: 0, message: msg, finish_reason: done }; return send(200, j); }
    r.writeHead(200, { 'content-type': 'text/event-stream' }); const ev = (delta, f = null) => r.write(`data: ${JSON.stringify({ id: j.id, object: 'chat.completion.chunk', created: j.created, model: j.model, choices: [{ index: 0, delta, finish_reason: f }] })}\n\n`);
    ev({ ...msg, tool_calls: msg.tool_calls?.map((c, index) => ({ index, ...c })) }); ev({}, done); r.end('data: [DONE]\n\n');
  } catch (e) { send(502, { error: { message: String(e.message) } }); }
}); });
if (process.argv[1] === new URL(import.meta.url).pathname) gateway().listen(process.env.PORT ?? 8092, '127.0.0.1');
