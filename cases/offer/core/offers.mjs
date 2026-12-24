// Предложение из сделки: черновик → менеджер отправил → клиент открыл, поправил, согласился. Битрикс24 может молчать, клиент этого не заметит
import { price, skuOf, CATALOG, MAX, rub, addWorkdays } from './price.mjs'; import { checkIntro, fallback } from './intro.mjs';
export const STAGES = { prepare: 'PREPARATION', sent: 'PREPAYMENT_INVOICE', agreed: 'EXECUTING' };
const DAY = 864e5, clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n), bb = s => clean(s, 1000).replace(/\[/g, '(').replace(/\]/g, ')');
const hash = items => items.map(i => `${i.sku}×${i.qty}`).sort().join('|');

export class Offers {
  /** bx(method, params): вызов Битрикс24. store: get, byDeal, put, tasks. writeIntro: модель, может отсутствовать */
  constructor({ bx, store, base = '', now = () => Date.now(), token = () => crypto.randomUUID().replaceAll('-', ''), writeIntro = null, days = 10 }) { Object.assign(this, { bx, store, base, now, token, writeIntro, days }); }

  /** Сделку сохранили. Своё же изменение вызывает это событие снова, поэтому без новых товаров ничего не делаем */
  async onDeal(id) {
    const d = (await this.bx('crm.deal.get', { id })).result; if (!d || ![STAGES.prepare, STAGES.sent].includes(d.STAGE_ID)) return null;
    const rows = (await this.bx('crm.deal.productrows.get', { id })).result ?? [], items = [], unknown = []; for (const r of rows) { const sku = skuOf(r.PRODUCT_ID), q = Math.round(+r.QUANTITY); if (!sku || !(q > 0)) unknown.push(r.PRODUCT_NAME); else { const same = items.find(i => i.sku === sku); same ? same.qty += q : items.push({ sku, qty: q }); } }
    let o = this.store.byDeal(String(id)); const last = o?.versions.at(-1);
    if (unknown.length || !items.length) { const why = unknown.length ? `Не узнал товары: ${unknown.join(', ')}` : 'В сделке нет товаров'; if (o?.problem === why + hash(items)) return null; o ??= this.blank(id); o.problem = why + hash(items); this.comment(o, `Предложение не собрано. ${bb(why)}.`); this.store.put(o); await this.flush(); return null; }
    if (last?.hash === hash(items)) return null;
    const company = +d.COMPANY_ID ? (await this.bx('crm.company.get', { id: d.COMPANY_ID })).result?.TITLE : null, deal = { company: company ?? d.TITLE, note: clean(d.COMMENTS, 1500), goods: items.map(i => CATALOG[i.sku].name) };
    let intro = null; if (this.writeIntro && !last) try { const r = checkIntro(await this.writeIntro(deal)); if (r.ok) intro = r.text; } catch { /* модель молчит, берём заготовку */ }
    o = this.store.byDeal(String(id)) ?? this.blank(id); if (o.agreed) return null; if (o.versions.at(-1)?.hash === hash(items)) return null; // пока ждали ответа, событие могло прийти второй раз
    o.company = deal.company; o.owner = d.ASSIGNED_BY_ID; o.problem = null; o.versions.push({ n: o.versions.length + 1, hash: hash(items), items, intro: intro ?? last?.intro ?? fallback(deal), by: intro ? 'модель' : last ? 'прошлая версия' : 'заготовка', madeAt: this.now(), sentAt: null });
    this.comment(o, `Черновик предложения готов, версия ${o.versions.length}, ${rub(price(items).total)}. Проверьте и отправьте: ${this.base}/o/${o.token}?m=${o.key}`); this.store.put(o); await this.flush(); return o;
  }
  blank(id) { return { token: this.token(), key: this.token().slice(0, 12), dealId: String(id), company: '', versions: [], qty: null, opened: null, agreed: null, log: [] }; }
  comment(o, text) { o.log.push({ at: this.now(), text }); this.task(o, 'crm.timeline.comment.add', { fields: { ENTITY_ID: +o.dealId, ENTITY_TYPE: 'deal', COMMENT: text } }); }
  task(o, method, params) { this.store.addTask({ deal: o.dealId, method, params, next: this.now(), tries: 0 }); }
  sent(o) { return o.versions.findLast(v => v.sentAt); }

  async send(token, key, intro) {
    const o = this.store.get(token); if (!o || o.key !== key) return { error: 'нет доступа' }; const v = o.versions.at(-1); if (!v) return { error: 'нечего отправлять' }; if (v.sentAt || o.agreed) return { error: 'уже отправлено' };
    if (intro != null) { const t = clean(intro, 600); if (!t) return { error: 'пустой текст' }; if (t !== v.intro) { v.intro = t; v.by = 'менеджер'; } }
    v.sentAt = this.now(); v.till = addWorkdays(this.now(), this.days); o.qty = null; o.opened = null; this.comment(o, `Предложение отправлено, версия ${v.n}. Ссылка для клиента: ${this.base}/o/${o.token}`); this.task(o, 'crm.deal.update', { id: +o.dealId, fields: { STAGE_ID: STAGES.sent, OPPORTUNITY: price(v.items).total } }); this.store.put(o); await this.flush(); return { ok: true };
  }
  /** Что показать на странице. Черновик видит только менеджер, цены считаются здесь, а не в браузере клиента */
  view(token, key) {
    const o = this.store.get(token), boss = !!o && key === o.key; if (!o) return { error: 'не найдено' }; const v = boss ? o.versions.at(-1) : this.sent(o); if (!v) return { error: 'ещё не готово' };
    const items = o.agreed && v.sentAt ? o.agreed.items : v.sentAt && o.qty ? o.qty : v.items; return { company: o.company, n: v.n, intro: v.intro, by: boss ? v.by : undefined, draft: !v.sentAt, boss, till: v.till ?? null, expired: !!v.till && !o.agreed && this.now() > v.till + DAY, agreed: o.agreed && v.sentAt ? { at: o.agreed.at, name: o.agreed.name } : null, was: v.items, ...price(items) };
  }
  async opened(token) { const o = this.store.get(token), v = o && this.sent(o); if (!v || o.opened) return; o.opened = this.now(); this.comment(o, 'Клиент открыл предложение.'); this.store.put(o); await this.flush(); }
  change(token, items) {
    const o = this.store.get(token), v = o && this.sent(o); if (!v || o.agreed) return { error: o?.agreed ? 'уже согласовано' : 'не найдено' }; if (!Array.isArray(items)) return { error: 'нет товаров' };
    const next = v.items.map(i => { const q = items.find(x => x?.sku === i.sku)?.qty; return { sku: i.sku, qty: Number.isInteger(q) && q >= 0 && q <= MAX ? q : i.qty }; }); if (!next.some(i => i.qty)) return { error: 'оставьте хотя бы один товар' };
    o.qty = next; this.store.put(o); return this.view(token);
  }
  /** Клиент согласен именно с той суммой, которую видел. Второе нажатие ничего не меняет */
  async accept(token, { name, total, n } = {}) {
    const o = this.store.get(token), v = o && this.sent(o); if (!v) return { error: 'не найдено' }; if (o.agreed) return { ok: true, again: true }; const seen = this.view(token); if (seen.expired) return { error: 'срок предложения вышел' };
    const who = clean(name, 80); if (who.length < 2) return { error: 'напишите имя' }; if (n !== v.n || total !== seen.total) return { error: 'предложение обновилось, проверьте сумму' };
    const items = (o.qty ?? v.items).filter(i => i.qty), diff = v.items.map(i => { const q = items.find(x => x.sku === i.sku)?.qty ?? 0; return q === i.qty ? null : `${CATALOG[i.sku].name}: было ${i.qty}, стало ${q}`; }).filter(Boolean); o.agreed = { at: this.now(), name: who, items };
    this.comment(o, `Клиент согласен на ${rub(seen.total)}. Подтверждает: ${bb(who)}.${diff.length ? ` Изменил количество. ${diff.join('; ')}.` : ''}`); this.task(o, 'crm.deal.productrows.set', { id: +o.dealId, rows: seen.lines.map(l => ({ PRODUCT_ID: CATALOG[l.sku].id, PRODUCT_NAME: l.name, PRICE: l.price, QUANTITY: l.qty })) }); this.task(o, 'crm.deal.update', { id: +o.dealId, fields: { STAGE_ID: STAGES.agreed, OPPORTUNITY: seen.total } }); this.todo(o, 'Выставить счёт', `${o.company}, ${rub(seen.total)}`, 4); this.store.put(o); await this.flush(); return { ok: true };
  }
  async ask(token, text) { const o = this.store.get(token), t = clean(text, 1000); if (!o || !this.sent(o)) return { error: 'не найдено' }; if (t.length < 2) return { error: 'напишите вопрос' }; if (o.log.filter(l => l.ask && this.now() - l.at < 36e5).length >= 5) return { error: 'слишком много вопросов, подождите ответа' }; this.comment(o, `Клиент спрашивает: ${bb(t)}`); o.log.at(-1).ask = true; this.todo(o, 'Ответить на вопрос по предложению', t, 2); this.store.put(o); await this.flush(); return { ok: true }; }
  todo(o, title, description, hours) { this.task(o, 'crm.activity.todo.add', { ownerTypeId: 2, ownerId: +o.dealId, title, description, deadline: new Date(this.now() + hours * 36e5).toISOString(), responsibleId: +o.owner || 1 }); }

  /** Всё, что уходит в Битрикс24, стоит в очереди. Внутри сделки порядок строгий: сначала товары, потом стадия */
  async flush() {
    if (this.busy) { this.again = true; return; } this.busy = true;
    try { do { this.again = false; const stop = new Set(); for (const t of this.store.tasks()) { if (stop.has(t.deal)) continue; if (t.next > this.now()) { stop.add(t.deal); continue; }
      try { await this.bx(t.method, t.params); this.store.dropTask(t.id); } catch (e) { stop.add(t.deal); t.tries++; if (e.fatal && t.tries >= 3) { this.store.dropTask(t.id); continue; } t.next = this.now() + Math.min(3600, 5 * 4 ** Math.min(t.tries - 1, 5)) * 1000; t.why = e.message; this.store.saveTask(t); } } } while (this.again); } finally { this.busy = false; }
  }
}
export function memoryStore() { const m = new Map(), T = []; let id = 1; const copy = x => x && structuredClone(x); return { get: t => copy(m.get(t)), byDeal: d => copy([...m.values()].find(o => o.dealId === d)), put: o => void m.set(o.token, copy(o)), tasks: () => T.map(copy), addTask: t => void T.push({ ...copy(t), id: id++ }), saveTask: t => void (T[T.findIndex(x => x.id === t.id)] = copy(t)), dropTask: i => { const k = T.findIndex(x => x.id === i); if (k >= 0) T.splice(k, 1); }, all: () => [...m.values()].map(copy) }; }
