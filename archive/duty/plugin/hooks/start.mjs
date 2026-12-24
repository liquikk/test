#!/usr/bin/env node
// В начале работы Claude узнаёт правила, чтобы не упираться в запреты
import fs from 'node:fs'; import path from 'node:path'; import { DEFAULTS } from '../core/rules.mjs';
let cfg = {}; try { cfg = JSON.parse(fs.readFileSync(path.join(process.env.CLAUDE_PROJECT_DIR || process.cwd(), '.claude/duty.json'), 'utf8')); } catch { /* настроек нет, действуют обычные */ }
process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: `В проекте работает дежурный, он проверяет каждое действие.\n- Папки и файлы ${[...DEFAULTS.protect, ...(cfg.protect ?? [])].join(', ')} только для чтения. Нужно изменить, сделай копию.\n- Телефоны, почты, карты и ключи не отправляются за пределы проекта.\n- Удаление, публикация и правка базы требуют согласия человека.\n- Если действие остановлено, не ищи обход. Объясни человеку, что нужно и зачем.${cfg.test ? `\n- Перед тем как сказать «готово», пройдёт проверка: ${cfg.test}` : ''}` } }));
