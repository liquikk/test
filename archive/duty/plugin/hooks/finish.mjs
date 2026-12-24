#!/usr/bin/env node
// Перед словами «готово»: если менялись файлы и в настройках есть команда проверки, запускаем её. Не прошла, Claude продолжает работу
import fs from 'node:fs'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
try {
  const e = JSON.parse(fs.readFileSync(0, 'utf8')), root = process.env.CLAUDE_PROJECT_DIR || e.cwd, dir = path.join(root, '.claude'), cfg = JSON.parse(fs.readFileSync(path.join(dir, 'duty.json'), 'utf8')), log = fs.readFileSync(path.join(dir, 'duty-log.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter(l => l.s === String(e.session_id ?? '').slice(0, 8));
  const last = log.map(l => l.tool).lastIndexOf('Проверка'), changed = log.slice(last + 1).some(l => ['Write', 'Edit', 'MultiEdit', 'NotebookEdit'].includes(l.tool) && l.act !== 'deny');
  if (cfg.test && changed && !e.stop_hook_active) {
    const r = spawnSync(cfg.test, { cwd: root, shell: true, encoding: 'utf8', timeout: 120000 }), ok = r.status === 0; fs.appendFileSync(path.join(dir, 'duty-log.jsonl'), JSON.stringify({ t: new Date().toISOString(), s: String(e.session_id ?? '').slice(0, 8), tool: 'Проверка', what: cfg.test, act: ok ? 'allow' : 'deny', rule: 'test', why: ok ? '' : 'Проверка не прошла' }) + '\n');
    if (!ok) process.stdout.write(JSON.stringify({ decision: 'block', reason: `Дежурный: рано говорить «готово», проверка «${cfg.test}» не прошла.\n${(r.stdout + r.stderr).slice(-1500)}` }));
  }
} catch { /* нет настроек или журнала, проверять нечего */ }
