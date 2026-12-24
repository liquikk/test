// Сверка с ручной оценкой: у некоторых пунктов допустимы два ответа, они записаны через дробь
import { POINTS } from '../core/calls.mjs';
export function judge(call, states) { const r = { right: 0, wrong: [], check: 0 }; for (const p of POINTS) { const g = call.gold[p.id].split('/').map(x => /^\d/.test(x) ? 'yes' : x === '-' ? 'no' : 'na'), s = states[p.id]; if (s === 'check') r.check++; else if (g.includes(s)) r.right++; else r.wrong.push({ id: p.id, got: s, gold: g[0] }); } return r; }
