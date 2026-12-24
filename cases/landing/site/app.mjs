import { validate } from './lead.mjs';
const $ = id => document.getElementById(id), hero = document.querySelector('.hero'), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

// Свет на первом экране: ползунок или нажатие на кита
const NAMES = ['выключен', 'ночь', 'сказка на ночь', 'чтение вслух'];
const level = n => { hero.dataset.level = n; $('dim').value = n; $('lv').textContent = NAMES[n]; $('dim').setAttribute('aria-valuetext', NAMES[n]); };
$('dim').oninput = e => level(+e.target.value); $('stage').onclick = () => level((+hero.dataset.level + 1) % 4);
if (!calm) { level(0); addEventListener('load', () => setTimeout(() => level(2), 500)); }

// Часы идут вместе с прокруткой: страница это одна ночь
const marks = [...document.querySelectorAll('[data-time]')], min = t => { const [h, m] = t.split(':').map(Number); return (h < 12 ? h + 24 : h) * 60 + m; };
function tick() {
  const y = scrollY + innerHeight * .45; let i = marks.findLastIndex(s => s.offsetTop <= y); if (i < 0) i = 0;
  const a = marks[i], b = marks[i + 1], t0 = min(a.dataset.time), k = b ? Math.max(0, Math.min(1, (y - a.offsetTop) / (b.offsetTop - a.offsetTop))) : 0, t = Math.round((t0 + (b ? (min(b.dataset.time) - t0) * k : 0)) / 5) * 5;
  $('clock').textContent = scrollY < 40 ? '20:30' : String(Math.floor(t / 60) % 24).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
  document.querySelector('.bar').classList.toggle('on', scrollY > innerHeight * .6);
}
addEventListener('scroll', () => requestAnimationFrame(tick), { passive: true }); tick();

// Проба управления: три ступени и таймер
const lit = document.querySelector('.lit'); let lvl = 3, timer;
const show = o => lit.style.opacity = o;
$('tap').onclick = () => { clearInterval(timer); lvl = lvl === 3 ? 1 : lvl + 1; show([0, .35, .68, 1][lvl]); $('state').textContent = `Ступень ${lvl} из 3: ${NAMES[lvl]}.`; };
$('hold').onclick = () => { clearInterval(timer); let left = 30; const from = [0, .35, .68, 1][lvl]; $('state').textContent = 'Осталось 30 минут.'; timer = setInterval(() => { left--; show(from * left / 30); $('state').textContent = left ? `Осталось ${left} мин. Свет слабеет.` : 'Тихон уснул. Нажмите, чтобы разбудить.'; if (!left) { clearInterval(timer); lvl = 0; } }, 270); };

// Цвет попадает в заявку
for (const r of document.querySelectorAll('[name=c]')) r.onchange = () => $('fc').textContent = r.value;

// Заявка уходит в процесс n8n, если его адрес указан в config.js. Иначе её покажет демо кейса «ИИ-агент для продаж»
const endpoint = window.PORTFOLIO?.leadEndpoint; let key = crypto.randomUUID();
async function send(input) {
  const v = validate(input); if (!v.ok) return { status: 'invalid', errors: v.errors }; if (v.robot) return { status: 'ok' };
  const text = `Хочу ночник «Тихон», цвет ${input.color}`;
  if (endpoint) { const r = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key, ...v.lead, text }) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return { status: 'ok' }; }
  sessionStorage.setItem('lumeka-lead', JSON.stringify({ ...v.lead, text, raw: JSON.stringify({ kind: 'заказ', items: [{ product: 'Ночник Тихон', color: input.color, qty: 1 }], name: '', when: '', city: '', company: '', budget: '', summary: 'Заказ с лендинга' }) })); return { status: 'ok' };
}
$('form').onsubmit = async e => {
  e.preventDefault(); const f = new FormData(e.target), done = $('done'); let r;
  try { r = await send({ name: f.get('name'), phone: f.get('phone'), website: f.get('website'), consent: f.has('consent'), color: $('fc').textContent }); }
  catch { done.textContent = 'Не получилось отправить: нет связи. Нажмите кнопку ещё раз, дубля не будет.'; return; }
  for (const p of document.querySelectorAll('.err')) { const er = r.errors?.[p.dataset.e] ?? ''; p.textContent = er; const i = e.target.elements[p.dataset.e]; er ? i.setAttribute('aria-invalid', 'true') : i.removeAttribute('aria-invalid'); }
  if (r.status === 'invalid') { done.textContent = ''; e.target.querySelector('[aria-invalid]').focus(); return; }
  key = crypto.randomUUID(); done.innerHTML = `Заявка принята. ${endpoint ? 'Менеджер перезвонит.' : 'Это концепт, поэтому звонка не будет, зато можно <a href="../../sales/demo/">посмотреть, как из неё получится сделка</a>.'}`;
};
