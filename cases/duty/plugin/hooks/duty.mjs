#!/usr/bin/env node
// Перед каждым действием Claude Code: решаем по правилам и пишем строку в журнал. Сбой самого дежурного означает «спросить человека»
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { create, mask } from '../core/rules.mjs';
const say = r => process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: r.act, permissionDecisionReason: `Дежурный: ${r.why || 'проверить не удалось'}. ${r.tip}`.trim() } }));
const slash = p => p.replace(/\\/g, '/').replace(/^([A-Za-z]):/, '/$1');
try {
  const e = JSON.parse(fs.readFileSync(0, 'utf8')), root = process.env.CLAUDE_PROJECT_DIR || e.cwd, dir = path.join(root, '.claude'), file = path.join(dir, 'duty.json'), cfg = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const read = p => { try { const fd = fs.openSync(p, 'r'), b = Buffer.alloc(262144), n = fs.readSync(fd, b, 0, b.length, 0); fs.closeSync(fd); return b.toString('utf8', 0, n); } catch { return ''; } };
  const r = create({ ...cfg, cwd: slash(root), home: slash(os.homedir()) }).check(e.tool_name, { ...e.tool_input, cwd: slash(e.cwd ?? root) }, read), i = e.tool_input ?? {};
  // Сам дежурный: его настройки и журнал Claude не меняет
  const own = /\.claude\/(duty\.json|duty-log\.jsonl|settings(\.local)?\.json)/.test([i.command, i.file_path].filter(Boolean).join(' ')) && ['Write', 'Edit', 'MultiEdit', 'Bash'].includes(e.tool_name) && !/^\s*((cat|head|tail|less|wc|grep)\b|node \S*report\.mjs\b)[^>|;&]*$/.test(i.command ?? '-'), out = own ? { act: 'deny', rule: 'self', name: 'Настройки дежурного', why: 'Настройки дежурного меняет только человек', tip: '' } : r;
  try { fs.mkdirSync(dir, { recursive: true }); fs.appendFileSync(path.join(dir, 'duty-log.jsonl'), JSON.stringify({ t: new Date().toISOString(), s: String(e.session_id ?? '').slice(0, 8), tool: e.tool_name, what: mask(i.command ?? i.file_path ?? i.url ?? i.query ?? i.pattern ?? JSON.stringify(i)).slice(0, 400), act: out.act, rule: out.rule, why: mask(out.why) }) + '\n'); } catch { /* журнал не записался, решение всё равно действует */ }
  if (out.act !== 'allow') say(out);
} catch (x) { say({ act: 'ask', why: 'не удалось проверить действие, ' + String(x.message).slice(0, 80), tip: '' }); }
