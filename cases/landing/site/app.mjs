import { LeadDesk, MemoryStore } from '../../leads/core/lead-core.mjs';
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

// Заявка: на сервер, если он указан в config.js, иначе в учебную CRM из кейса «Заявки без потерь» (тот же код, хранилище браузера)
const KEY = 'lumeka-leads-demo', endpoint = window.PORTFOLIO?.leadEndpoint; let key = crypto.randomUUID();
async function send(input) {
  if (endpoint) { const r = await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input) }), j = await r.json(); return r.status === 422 ? { status: 'invalid', errors: j.errors } : r.ok ? { status: j.status, lead: { id: j.id } } : Promise.reject(new Error(j.error)); }
  const saved = JSON.parse(localStorage.getItem(KEY) || '{}'), store = new MemoryStore(saved.store), desk = new LeadDesk({ store, channels: {}, clock: () => Date.now() + (saved.ui?.shift ?? 0) }), r = desk.accept(input);
  localStorage.setItem(KEY, JSON.stringify({ ...saved, store: store.d })); return r;
}
$('form').onsubmit = async e => {
  e.preventDefault(); const f = new FormData(e.target), done = $('done'); let r;
  try { r = await send({ name: f.get('name'), phone: f.get('phone'), website: f.get('website'), consent: f.has('consent'), product: `Ночник «Тихон», цвет ${$('fc').textContent}`, key, source: 'site' }); }
  catch { done.textContent = 'Не получилось отправить: нет связи. Нажмите кнопку ещё раз, дубля не будет.'; return; }
  for (const p of document.querySelectorAll('.err')) { const er = r.errors?.[p.dataset.e] ?? ''; p.textContent = er; const i = e.target.elements[p.dataset.e]; er ? i.setAttribute('aria-invalid', 'true') : i.removeAttribute('aria-invalid'); }
  if (r.status === 'invalid') { done.textContent = ''; e.target.querySelector('[aria-invalid]').focus(); return; }
  key = crypto.randomUUID(); done.innerHTML = `Заявка ${r.lead ? '№' + Number(r.lead.id) + ' ' : ''}принята. ${endpoint ? 'Менеджер перезвонит.' : 'Это концепт, поэтому звонка не будет, зато можно <a href="../../leads/demo/">посмотреть, куда она попала</a>.'}`;
};
