import { chunk } from '../logic/rag.js';
const $ = id => document.getElementById(id), esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), json = f => fetch(f).then(r => r.ok ? r.json() : { rows: [] }).catch(() => ({ rows: [] }));
const [files, a, b] = await Promise.all([json('../kb.json'), json('../tests/result-questions.json'), json('../tests/result-fresh.json')]), parts = chunk(files), Q = [...a.rows, ...b.rows];
const kind = q => q.talk.length > 1 ? 'Подряд' : { 'обычный': 'Обычные', 'нет в базе': 'Ответа нет', 'каверзный': 'С подвохом' }[q.type] ?? 'Обычные', KINDS = ['Все', ...['Обычные', 'Ответа нет', 'С подвохом', 'Подряд'].filter(k => Q.some(q => kind(q) === k)), ...(Q.some(q => !q.ok) ? ['Ошибки'] : [])]; let type = 'Все', cur = null;
const title = id => parts.find(p => p.doc === id)?.title ?? id;
$('types').innerHTML = KINDS.map(k => `<button type="button" data-k="${k}">${k} ${Q.filter(q => k === 'Все' || (k === 'Ошибки' ? !q.ok : kind(q) === k)).length}</button>`).join('');
function list() {
  const s = $('find').value.trim().toLowerCase(), L = Q.filter(q => (type === 'Все' || (type === 'Ошибки' ? !q.ok : kind(q) === type)) && q.talk.some(t => (t.q + t.answer).toLowerCase().includes(s)));
  $('types').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x.dataset.k === type));
  $('list').innerHTML = L.map(q => `<li><button type="button" data-i="${Q.indexOf(q)}" class="${q.ok ? '' : 'bad'}" aria-current="${q === cur}">${esc(q.talk.map(t => t.q).join(' '))}${q.ok ? '' : '<span class="sr">, ошибка</span>'}</button></li>`).join('') || '<li class="none">Такого вопроса в записи нет.</li>';
}
function show(q) {
  cur = q; list();
  $('chat').innerHTML = q.talk.map(t => `<div class="m me">${esc(t.q)}</div><div class="m ${t.answered ? '' : 'hand'}">${esc(t.answer)}${t.answered ? `<span class="src">Источник: ${t.sources.map(s => `${s}, ${esc(title(s).toLowerCase())}`).join('; ')}</span>` : ''}</div>`).join('');
  const hit = (s, t) => { const p = parts.find(p => p.doc === s[0] && `${p.title}. ${p.head}` === s[1]), used = t.answered && t.sources.includes(s[0]); return `<details class="hit ${used ? 'used' : ''}" ${used ? 'open' : ''}><summary>${esc(p?.head ?? s[1])} <span>${s[0]}, ${esc(title(s[0]).toLowerCase())}</span></summary><p>${esc(p?.text)}</p></details>`; };
  $('trace').innerHTML = `<p class="verdict ${q.ok ? '' : 'bad'}"><b>${q.ok ? 'Верно' : 'Ошибка'}.</b> ${q.found === null ? 'Ответа в документах нет, вопрос должен уйти старшему.' : `Правильный ответ лежит в ${q.src}, «${esc(title(q.src))}».`}${q.note ? ' ' + esc(q.note) : ''}</p>` +
    q.talk.map(t => (t.steps.length ? t.steps.map((s, i) => `<p class="q">${i ? 'Поискал ещё раз' : 'Поискал'}: <b>«${esc(s.query)}»</b></p>${s.found.map(f => hit(f, t)).join('') || '<p>Ничего не найдено.</p>'}`).join('') : '<p class="q">В документы не заглянул.</p>') + (t.answered ? '' : `<p class="q">Ушло старшему. Причина: <b>${esc(t.why)}</b></p>`)).join('');
}
$('types').addEventListener('click', e => { const x = e.target.closest('button'); if (x) { type = x.dataset.k; list(); } }); $('find').addEventListener('input', list);
$('list').addEventListener('click', e => { const x = e.target.closest('button'); if (x) { show(Q[+x.dataset.i]); $('list').querySelector('[aria-current=true]')?.focus(); } });
$('docs').innerHTML = [...new Set(parts.map(p => p.doc))].map(d => { const L = parts.filter(p => p.doc === d); return `<details><summary>${d}. ${esc(L[0].title)}</summary><div>${L.map(p => `<h3>${esc(p.head)}</h3><p>${esc(p.text)}</p>`).join('')}</div></details>`; }).join('');
if (Q.length) show(Q[0]); else list();
