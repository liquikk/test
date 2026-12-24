#!/usr/bin/env node
// Сводка по журналу: node bin/report.mjs [папка проекта] [ГГГГ-ММ-ДД]
import fs from 'node:fs'; import path from 'node:path'; import { summary, text } from '../core/journal.mjs';
const [, , root = '.', day] = process.argv, f = path.join(root, '.claude/duty-log.jsonl'); if (!fs.existsSync(f)) { console.log('Журнала ещё нет: дежурный ни разу не работал в этой папке.'); process.exit(0); }
console.log(text(summary(fs.readFileSync(f, 'utf8'), day)));
