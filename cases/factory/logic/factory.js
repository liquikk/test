// Контент-завод: план, задание автору, проверка редактора, решения человека. Один код для n8n, проверок и демо.
const CHANNELS = { telegram: { name: 'Телеграм', min: 220, max: 700, tags: [0, 0] }, vk: { name: 'ВКонтакте', min: 260, max: 900, tags: [1, 3] } }, LIMIT = 3;
const parsePlan = t => { const [h, ...r] = t.replace(/^\ufeff/, '').trim().split(/\r?\n/).map(l => l.split(';').map(c => c.trim())); return r.filter(x => x.length === h.length && x[0]).map(x => Object.fromEntries(h.map((k, i) => [k, x[i]]))); };
/** Что делать сейчас. Сначала утверждённое, которое не вышло, потом написанное, которое человек не увидел, потом новая тема */
function nextJob(plan, posts, day) {
  const stuck = Object.values(posts).find(p => p.status === 'утверждён'); if (stuck) return { kind: 'publish', post: stuck };
  const unseen = Object.values(posts).find(p => p.status === 'написан'); if (unseen) return { kind: 'show', post: unseen };
  const t = plan.find(p => p['дата'] <= day && !posts[p.id]); return t ? { kind: 'write', task: { id: t.id, date: t['дата'], channel: t['канал'], sku: t['товар'], topic: t['тема'] } } : { kind: 'none' };
}
function promptAuthor(task, product, notes = [], prev = '') {
  const c = CHANNELS[task.channel]; const m = [{ role: 'system', content: `Ты пишешь посты для магазина «Лумека»: ночники и вещи для спокойного дома. Голос: говорит взрослый человек, спокойно и с лёгкой улыбкой. Конкретные бытовые детали вместо похвалы.
Правила:
1. Длина от ${c.min + 40} до ${c.max - 150} знаков, два или три коротких абзаца.
2. Факты и числа только из списка. Ничего не добавляй: ни скидок, ни отзывов, ни пользы для здоровья.
3. Не пиши «лучший», «уникальный», «идеальный», «самый». Не больше одного восклицательного знака. Без эмодзи.
4. Название товара и цену назови один раз. Последняя строка: ссылка ${product.link}.
5. ${c.tags[1] ? 'После ссылки добавь один-три хештега.' : 'Без хештегов.'}
Верни только текст поста.` }, { role: 'user', content: `Тема: ${task.topic}\nТовар: ${product.name}, ${product.price} ₽\nФакты:\n${product.facts.map(f => '- ' + f).join('\n')}` }];
  if (prev) m.push({ role: 'assistant', content: prev }, { role: 'user', content: `Редактор вернул текст. Исправь и пришли пост целиком:\n${notes.map(n => '- ' + n).join('\n')}` }); return m;
}
const clean = t => String(t ?? '').replace(/<think>[\s\S]*?(<\/think>|$)/g, '').replace(/[*_`]/g, '').replace(/^#+ /gm, '').trim(), low = s => s.toLowerCase().replace(/ё/g, 'е');
const BAN = [[/(?<![а-я])(лучш(ий|ая|ее|ие|его|ей|их)|самы[йехм]|самая|самое|уникальн|идеальн|номер один|№\s?1|единственн(ый|ая|ое))/i, 'превосходная степень, по закону о рекламе её нужно доказывать'], [/(лечит|излечи|от бессонниц|полезн[а-я]* для (сна|здоровь|зрени)|улучшает сон|безопас(ен|на|но) для|врач|педиатр)/i, 'обещание пользы для здоровья'], [/(гарантируем|гарантированно|навсегда|на 100\s?%)/i, 'обещание, которое нельзя сдержать'], [/(скидк|акци[яи]|промокод|бесплатн|успей|только сегодня|количество ограничен)/i, 'акция, которой нет в данных'], [/(отзыв|покупател[а-я]+ (говор|пиш|счита)|нам пишут)/i, 'отзыв, которого никто не писал'], [/(инновацион|премиальн|высококачествен|широкий ассортимент|окунитесь|волшебн[а-я]+ атмосфер)/i, 'штамп']];
/** Редактор. Проверяет код, поэтому замечания всегда одинаковые и их можно показать автору */
function review(raw, task, product, published = []) {
  const t = clean(raw), c = CHANNELS[task.channel], n = [], add = x => n.push(x); if (!t) return { ok: false, text: '', notes: ['Пустой ответ'] };
  if (t.length < c.min) add(`Коротко: ${t.length} знаков, нужно от ${c.min}`); if (t.length > c.max) add(`Длинно: ${t.length} знаков, нужно до ${c.max}`);
  for (const [re, why] of BAN) { const m = t.match(re); if (m) add(`«${m[0]}»: ${why}`); }
  const src = low([product.name, product.price, ...product.facts, task.topic].join(' ')).replace(/(\d)[\s\u00a0](?=\d{3})/g, '$1'), alien = [...new Set(low(t).replace(product.link, '').replace(/(\d)[\s\u00a0](?=\d{3}(?!\d))/g, '$1').match(/\d+(?:[.,]\d+)?/g) ?? [])].filter(x => !new RegExp(`(?<![\\d.,])${x.replace('.', '[.,]')}(?![\\d])`).test(src)); if (alien.length) add(`Чисел нет в фактах: ${alien.join(', ')}`);
  const key = (product.name.match(/«(.+)»/) ?? [])[1] ?? product.name; if (!low(t).includes(low(key))) add(`Не названо: ${product.name}`); if (!t.includes(product.link)) add(`Нет ссылки ${product.link}`);
  if ((t.match(/!/g) ?? []).length > 1) add('Восклицательных знаков больше одного'); if (/\p{Extended_Pictographic}/u.test(t)) add('Эмодзи не используем');
  const tags = (t.match(/#[\p{L}\d_]+/gu) ?? []).length; if (tags < c.tags[0] || tags > c.tags[1]) add(c.tags[1] ? `Хештегов ${tags}, нужно от ${c.tags[0]} до ${c.tags[1]}` : 'Хештеги в этом канале не ставим');
  const set = s => new Set(low(s).match(/[а-я]{4,}/g) ?? []), a = set(t); for (const p of published) { const b = set(p.text), same = [...a].filter(w => b.has(w)).length / Math.max(1, Math.min(a.size, b.size)); if (same > 0.6) add(`Почти повторяет пост ${p.id}`); }
  return { ok: !n.length, text: t, notes: n };
}
/** Нажатие кнопки. Второе нажатие ничего не меняет */
function decide(posts, data) {
  const [act, id, ver] = String(data).split(':'), p = posts[id]; if (!p) return { act: 'none', answer: 'Такого черновика нет' }; if (p.status !== 'ждёт решения') return { act: 'none', answer: `Уже решено: ${p.status}`, post: p }; if (String(p.version) !== ver) return { act: 'none', answer: 'Это старая версия, решите по новой', post: p };
  if (act === 'ok') { p.status = 'утверждён'; return { act: 'publish', answer: 'Публикую', post: p }; } if (act === 'no') { p.status = 'отклонён'; return { act: 'none', answer: 'Отклонён, в план не вернётся', post: p }; } if (act === 're') { p.status = 'на переделке'; return { act: 'rewrite', answer: 'Отдал автору', post: p }; } return { act: 'none', answer: 'Неизвестная кнопка' };
}
const buttons = p => ({ inline_keyboard: [[{ text: 'Опубликовать', callback_data: `ok:${p.id}:${p.version}` }], [{ text: 'Переписать', callback_data: `re:${p.id}:${p.version}` }, { text: 'Отклонить', callback_data: `no:${p.id}:${p.version}` }]] });
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const draftMessage = p => `<b>${p.id}, ${CHANNELS[p.channel].name}</b>\n${esc(p.topic)}\n\n${esc(p.text)}\n\n${p.notes.length ? `<b>Редактор против:</b>\n${p.notes.map(n => '• ' + esc(n)).join('\n')}` : `Редактор: замечаний нет${p.tries > 1 ? `, попыток ${p.tries}` : ''}`}`;
//--- ниже строки не попадают в n8n
export { CHANNELS, LIMIT, parsePlan, nextJob, promptAuthor, clean, review, decide, buttons, draftMessage };
