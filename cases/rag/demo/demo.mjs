import { chunk, buildIndex, search, words, stem, SYN } from '../logic/kb.js';
const $ = id => document.getElementById(id), esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), json = f => fetch(f).then(r => r.json());
const [files, a1, a2, ho] = await Promise.all([json('../kb.json'), json('../tests/result-v1-questions.json'), json('../tests/result-v2-questions.json'), json('../tests/result-v2-holdout.json')]);
const list = chunk(files), ix = buildIndex(list), TYPES = ['обычный', 'нет в базе', 'каверзный'];
const Q = a2.rows.map(r => ({ ...r, v1: a1.rows.find(x => x.id === r.id) })), title = id => list.find(c => c.id === id)?.title ?? id;

// Сетка вопросов: две строки, по клетке на вопрос
const grid = $('grid'); grid.style.setProperty('--n', Q.length); let h = '<span class="void"></span>';
for (const t of TYPES) { const n = Q.filter(q => q.type === t).length; if (n) h += `<span class="grp" style="grid-column:span ${n}">${t === 'обычный' ? 'Обычные вопросы' : t === 'нет в базе' ? 'Ответа в базе нет' : 'Каверзные'}</span>`; }
const row = (name, v) => `<b>${name}<small>${Q.filter(q => v(q)?.ok).length} из ${Q.filter(q => v(q)).length}</small></b>` + Q.map((q, i) => `<button type="button" data-i="${i}" class="${v(q) ? v(q).ok ? '' : 'bad' : 'none'}" aria-pressed="false" aria-label="${name}, вопрос ${i + 1}: ${esc(q.q)} ${v(q) ? v(q).ok ? 'верно' : 'неверно' : 'не задавали'}">${i + 1}</button>`).join('');
grid.innerHTML = h + row('Первая версия', q => q.v1) + row('Вторая версия', q => q);
grid.addEventListener('click', e => { const b = e.target.closest('button'); if (b) recorded(+b.dataset.i); });

const say = (html, cls = '') => { const m = document.createElement('div'); m.className = 'm ' + cls; m.innerHTML = html; $('chat').append(m); $('chat').scrollTop = 1e6; };
function light(text, q) { // подсвечиваем слова, по которым поиск нашёл выдержку
  const keys = new Set(words(q).flatMap(w => [w, ...Object.entries(SYN).filter(([k]) => w.startsWith(k)).flatMap(([, v]) => v.split(' '))]).map(stem)); return esc(text).replace(/[А-Яа-яЁёA-Za-z0-9]+/g, w => keys.has(stem(w)) && w.length > 2 ? `<mark>${w}</mark>` : w);
}
function show(q, sources) {
  const hits = search(ix, q, { k: 4 }); $('found').innerHTML = hits.length ? hits.map(x => `<article class="${sources.includes(x.id) ? 'hit' : ''}"><h3>${esc(x.head)} <span>${x.id}, ${esc(x.title.toLowerCase())}</span></h3><p>${light(x.text, q)}</p></article>`).join('') : '<article class="none"><h3>Ничего не нашлось</h3><p>В регламентах нет слов из этого вопроса. Помощник передаст его старшему смены.</p></article>'; return hits;
}
function recorded(i) {
  const q = Q[i]; grid.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.i === i)); $('chat').textContent = ''; say(esc(q.q), 'me');
  if (q.v1) say(`<strong>Первая версия, ${q.v1.ok ? 'верно' : 'неверно'}</strong>\n${esc(q.v1.answer).slice(0, 700)}`, 'v1');
  say(`<strong>Вторая версия, ${q.ok ? 'верно' : 'неверно'}</strong>\n${esc(q.answer)}${q.sources?.length ? `<span class="src">Источник: ${q.sources.map(s => `${s}, ${esc(title(s).toLowerCase())}`).join('; ')}</span>` : q.why ? `<span class="src">Почему передал: ${esc(q.why)}</span>` : ''}`, q.sources?.length ? '' : 'hand'); show(q.q, q.sources ?? []);
}
$('ask').addEventListener('submit', e => { e.preventDefault(); const t = $('q').value.trim(); if (!t) return $('q').focus(); $('q').value = ''; free(t); });
function free(t) {
  const known = [...Q].findIndex(q => q.q.toLowerCase() === t.toLowerCase()); if (known >= 0) return recorded(known); grid.querySelectorAll('[aria-pressed=true]').forEach(b => b.setAttribute('aria-pressed', false)); say(esc(t), 'me');
  const hits = search(ix, t, { k: 4 }), key = [...new Set(words(t).map(stem))], best = hits[0], cover = best ? key.filter(w => [...words(best.text + ' ' + best.head + ' ' + best.title)].map(stem).includes(w)).length / key.length : 0;
  if (!best || best.score < 3.2 || cover < .3) { say('В документах этого нет. Передаю вопрос старшему смены.', 'hand'); return show(t, []); }
  // Модель в демо не подключена: показываем предложения, где больше всего слов из вопроса
  const st = best.text.split(/(?<=[.!?])\s+/), sc = s => words(s).map(stem).filter(w => key.includes(w)).length, top = st.map((s, i) => [sc(s) + (i ? 0 : .5), i]).sort((a, b) => b[0] - a[0]).slice(0, 2).map(x => x[1]).sort((a, b) => a - b);
  say(`${top.map(i => esc(st[i])).join(' ')}<span class="src">Цитата из ${best.id}, раздел «${esc(best.head)}»</span>`); show(t, [best.id]);
}
$('hints').innerHTML = ['Как быть с мятой коробкой?', 'Когда отвечать на отзыв?', 'Какая погода завтра?'].map(t => `<button type="button">${t}</button>`).join(''); $('hints').addEventListener('click', e => { if (e.target.closest('button')) free(e.target.textContent); });
$('docs').innerHTML = [...new Set(list.map(c => c.id))].map(id => `<details><summary>${id}. ${esc(title(id))}</summary><div>${list.filter(c => c.id === id).map(c => `<h3>${esc(c.head)}</h3><p>${esc(c.text)}</p>`).join('')}</div></details>`).join('');
const first = Q.findIndex(q => q.v1 && !q.v1.ok && q.ok); recorded(first < 0 ? 0 : first);
