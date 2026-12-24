// Набор заданий: проверка, оценка ответа, упаковка в ссылку. Без сервера: всё после # в адресе остаётся в браузере
export const KINDS = {
  neighbour: { name: 'Число из соседней строки', rule: 'Найдите число в источнике и прочитайте всю строку. Оно может быть настоящим, но про другое.' },
  actor: { name: 'Перепутано, кто это делает', rule: 'Спросите у каждого глагола: кто? Сверьте с источником.' },
  column: { name: 'Не тот столбец', rule: 'Если ответ перечисляет товары или людей, проверьте, из какого списка они взяты.' },
  missed: { name: 'Забыто главное', rule: 'Прочитайте источник без ответа и назовите самое срочное. Потом поищите его в ответе.' },
  offtopic: { name: 'Правда, но не про то', rule: 'Перечитайте вопрос после ответа. Верная фраза может отвечать на другой вопрос.' },
  invented: { name: 'Придумано', rule: 'Ткните пальцем в строку, откуда это взято. Нет строки, нет и факта.' },
  soft: { name: 'Поставлено с запасом', rule: 'Просите цитату. Без неё «да» значит только «кажется, да».' },
  none: { name: 'Ошибки нет', rule: 'Правильных ответов больше, чем кажется. Проверка нужна, чтобы верить спокойно, а не чтобы не верить.' }
};
const str = (v, n) => typeof v === 'string' && v.trim() && v.length <= n;
/** Возвращает список претензий, пустой список значит, что набором можно пользоваться */
export function problems(p) {
  const bad = []; if (!p || typeof p !== 'object') return ['Это не набор заданий']; if (!str(p.title, 80)) bad.push('Нужно название набора, до 80 знаков'); if (!Array.isArray(p.rounds) || !p.rounds.length || p.rounds.length > 20) return [...bad, 'Нужно от 1 до 20 заданий'];
  p.rounds.forEach((r, i) => { const n = `Задание ${i + 1}: `; if (!str(r?.ask, 300)) bad.push(n + 'нет вопроса'); if (!Array.isArray(r?.source) || !r.source.length || r.source.length > 40 || r.source.some(l => !str(l, 400))) bad.push(n + 'источник пустой или слишком длинный'); if (!Array.isArray(r?.answer) || !r.answer.length || r.answer.length > 20 || r.answer.some(l => !str(l, 400))) bad.push(n + 'нет ответа нейросети');
    const w = r?.wrong; if (!Array.isArray(w) || w.some(k => !Number.isInteger(k) || k < 0 || k >= (r.answer?.length ?? 0))) bad.push(n + 'ошибка отмечена не в тексте ответа'); else if (w.length && !str(r.fix, 160)) bad.push(n + 'не написано, как правильно'); if (!KINDS[r?.kind]) bad.push(n + 'не выбран вид ошибки'); if (!str(r?.why, 400)) bad.push(n + 'нет объяснения'); if ((r?.where ?? []).some(k => !Number.isInteger(k) || k < 0 || k >= (r.source?.length ?? 0))) bad.push(n + 'строка источника указана неверно'); });
  return bad;
}
/** pick: номер фразы или -1, если человек решил, что ошибок нет */
export function judge(r, pick) { const right = r.wrong.length ? r.wrong.includes(pick) : pick === -1; return { right, how: right ? (r.wrong.length ? 'found' : 'trusted') : pick === -1 ? 'missed' : r.wrong.length ? 'wrongplace' : 'false' }; }
export function summary(rounds, picks) {
  const S = { total: rounds.length, right: 0, errors: 0, found: 0, falsely: 0, kinds: {} };
  rounds.forEach((r, i) => { const j = judge(r, picks[i]); S.right += j.right; if (r.wrong.length) { S.errors++; S.found += j.right; } else if (!j.right) S.falsely++; const k = S.kinds[r.kind] ??= { n: 0, ok: 0 }; k.n++; k.ok += j.right; }); return S;
}
/** Текст ответа на фразы: по концам предложений и запятым, но не внутри кавычек */
export function phrases(text) {
  const out = []; let cur = '', depth = 0; const t = String(text).replace(/\s+/g, ' ').trim();
  for (let i = 0; i < t.length; i++) { const c = t[i]; cur += c; if (c === '«' || c === '(') depth++; if (c === '»' || c === ')') depth = Math.max(0, depth - 1); const next = t[i + 1]; if (!depth && /[,.;:!?]/.test(c) && (next === ' ' || next === undefined) && cur.trim().length > 8) { out.push(cur.trim()); cur = ''; } }
  if (cur.trim()) { if (cur.trim().length < 4 && out.length) out[out.length - 1] += ' ' + cur.trim(); else out.push(cur.trim()); } return out;
}
const b64 = u => btoa(Array.from(u, x => String.fromCharCode(x)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const pipe = async (u, T) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(T)).arrayBuffer());
export const toLink = async p => b64(await pipe(new TextEncoder().encode(JSON.stringify(p)), new CompressionStream('deflate-raw')));
export async function fromLink(s) { if (s.length > 60000) throw new Error('Ссылка слишком длинная'); let p; try { p = JSON.parse(new TextDecoder().decode(await pipe(un64(s), new DecompressionStream('deflate-raw')))); } catch { throw new Error('Ссылка оборвана: попросите прислать её ещё раз целиком'); } const b = problems(p); if (b.length) throw new Error(b[0]); return p; }
