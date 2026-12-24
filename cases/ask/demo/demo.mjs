// Ответы модели записаны заранее, а запросы выполняются здесь, на копии базы без личных данных
const $ = id => document.getElementById(id), D = await (await fetch('data.json')).json(), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const COLOR = { деньги: '--deni', заказы: '--zak', товары: '--tov', покупатели: '--pok', реклама: '--rek', ловушка: '--lov' }, NAME = { ловушка: 'ловушки' }, cap = s => s[0].toUpperCase() + s.slice(1);
let group = 'деньги', ver = 'v2', now = null, n = 0, db;
const base = (async () => { const [SQL, raw] = await Promise.all([initSqlJs({ locateFile: f => 'lib/' + f }), fetch('shop.db').then(r => r.arrayBuffer())]); db = () => { const d = new SQL.Database(new Uint8Array(raw)); d.create_function('lower', s => typeof s === 'string' ? s.toLowerCase() : s); return d; }; })();
const run = sql => { const d = db(); try { const r = d.exec(sql)[0]; return r ? { columns: r.columns, rows: r.values } : { columns: [], rows: [] }; } finally { d.close(); } };
const money = v => v === null ? 'нет данных' : typeof v !== 'number' ? String(v) : (Number.isInteger(v) ? v.toLocaleString('ru') : v.toLocaleString('ru', { maximumFractionDigits: 2 })).replace(/\s/g, ' ');
const score = s => s ? `${s.right} из ${s.total} верно` : ''; $('s1').textContent = score(D.v1); $('s2').textContent = score(D.v2);
function keys() {
  $('groups').innerHTML = Object.keys(COLOR).map(t => `<button role="tab" data-t="${t}" aria-selected="${t === group}" style="--k:var(${COLOR[t]})">${cap(NAME[t] ?? t)}</button>`).join('');
  $('qs').innerHTML = D.rows.map((r, i) => [r, i]).filter(([r]) => r.type === group && r[ver]).map(([r, i]) => `<button data-i="${i}" aria-pressed="${i === now}" class="${r[ver].ok ? '' : 'no'}">${esc(r.q)}</button>`).join('');
}
// Таблица ответа: строки чека с точками, а у списков с числом ещё и полоска
function lines({ columns, rows }, what) {
  if (!rows.length) return '<p>Ничего не нашлось.</p>'; if (rows.length === 1) return `${what ? `<p>${esc(cap(what))}</p>` : ''}<p class="sum">${esc(rows[0].map(money).join(', '))}</p>`;
  if (columns.length === 1) return rows.map(r => `<p>${esc(money(r[0]))}</p>`).join('');
  if (columns.length === 2 && rows.every(r => typeof r[1] === 'number')) { const max = Math.max(...rows.map(r => Math.abs(r[1]))) || 1; return `<p>${esc(columns.join(', '))}</p>` + rows.slice(0, 40).map(r => `<p class="ln"><span>${esc(money(r[0]))}</span><b>${money(r[1])}</b></p><div class="bar" style="width:${Math.max(1.5, 100 * Math.abs(r[1]) / max)}%"></div>`).join(''); }
  return `<div class="tbl" tabindex="0"><table><tr>${columns.map(c => `<th>${esc(c)}</th>`).join('')}</tr>${rows.slice(0, 40).map(r => `<tr>${r.map(v => `<td>${esc(money(v))}</td>`).join('')}</tr>`).join('')}</table></div>`;
}
const GOT = { ask: 'Агент переспросил', none: 'Агент отказался', fail: 'Агент не справился' };
async function show(i) {
  now = i; const r = D.rows[i], a = r[ver]; keys(); await base; let out, got; $('ask').textContent = r.q;
  if (a.sql) { try { got = run(a.sql); out = lines(got, a.what); } catch (e) { out = `<p class="err">${esc(e.message)}</p>`; } } else out = `<p>${GOT[a.kind]}</p><p class="sum" style="font-family:Fira,sans-serif;font-size:21px">${esc(a.text)}</p>`;
  const top = got && got.rows.length > 1 && got.columns.length === 2 && got.rows.every(x => typeof x[1] === 'number') ? got.rows.reduce((x, y) => y[1] > x[1] ? y : x) : null;
  const big = top ? top.map(money).join(': ') : got ? got.rows.length === 1 ? got.rows[0].map(money).join(', ') : `${got.rows.length} ${got.rows.length % 10 > 1 && got.rows.length % 10 < 5 && (got.rows.length < 10 || got.rows.length > 20) ? 'строки' : got.rows.length % 10 === 1 && got.rows.length !== 11 ? 'строка' : 'строк'}` : { ask: 'Уточните', none: 'Нет данных', fail: 'Не вышло' }[a.kind]; $('big').textContent = big; $('big').className = big.length > 13 ? 'long' : '';
  const tries = a.steps.slice(0, a.sql ? -1 : undefined).map((s, k) => `<p class="try">${k + 1}. ${esc(s.error ?? s.doubt ?? 'запрос выполнен')}</p>`).join(''), el = document.createElement('article'); el.className = 'check fresh';
  let gold = ''; if (!a.ok) { try { gold = r.gold === 'none' ? 'Надо было отказаться: таких данных в базе нет.' : 'Правильный ответ: ' + run(r.gold).rows.slice(0, 5).map(x => x.map(money).join(', ')).join('; '); } catch {} }
  el.innerHTML = `<h2>${esc(r.q)}</h2><hr>${out}<hr>${a.facts ? `<p>${esc(a.facts)}</p>` : ''}${tries ? `<p>${a.sql ? 'Исправлено по дороге:' : 'Попытки:'}</p>${tries}` : ''}${a.warning ? `<p class="err">Предупреждение: ${esc(a.warning)}</p>` : ''}<p><span class="stamp ${a.ok ? 'ok' : 'no'}">${a.ok ? 'Совпало с эталоном' : 'Ошибка агента'}</span></p>${gold ? `<p>${esc(gold)}</p>` : ''}${a.sql ? `<hr><p><label for="t${++n}">Запрос, который написала модель. Его можно поправить.</label></p><textarea id="t${n}" spellcheck="false">${esc(a.sql)}</textarea><p><button class="run" type="button">Выполнить</button></p><div class="live" role="status"></div>` : ''}<p>Ответ модели занял ${a.sec} с на обычном процессоре.${r.new ? ' Вопрос из тех, что писались уже после доработки.' : ''}</p>`;
  $('roll').prepend(el); while ($('roll').children.length > 6) $('roll').lastChild.remove(); $('roll').scrollTop = 0; if (innerWidth <= 1000) document.querySelector('.printer').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  el.querySelector('.run')?.addEventListener('click', () => { const box = el.querySelector('.live'); try { const t = performance.now(), g = run(el.querySelector('textarea').value); box.innerHTML = lines(g) + `<p>Строк: ${g.rows.length}, ${(performance.now() - t).toFixed(0)} мс</p>`; } catch (e) { box.innerHTML = `<p class="err">База ответила: ${esc(e.message)}</p>`; } });
}
$('groups').onclick = e => { const b = e.target.closest('button'); if (b) { group = b.dataset.t; keys(); } }; $('qs').onclick = e => { const b = e.target.closest('button'); if (b) show(+b.dataset.i); };
for (const r of document.getElementsByName('v')) { r.disabled = !D[r.value]; r.onchange = () => { ver = r.value; keys(); if (now !== null && D.rows[now][ver]) show(now); }; }
const h = decodeURIComponent(location.hash.slice(1)), first = D.rows.findIndex(r => r.q.startsWith(h || 'Выручка по категориям') && r.v2); if (first >= 0) { group = D.rows[first].type; keys(); await show(first); } else keys();
