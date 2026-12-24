// Учебный Битрикс24: сделки, товары, лента, дела. Умеет ломаться и, как настоящий, сообщает о каждом сохранении сделки, даже о нашем
import { CATALOG } from '../core/price.mjs';
export const DEALS = {
  41: { title: 'Ночники на столики', company: 'Кафе «Полночь»', note: 'Кафе, 40 столиков, открыты до двух ночи. Свечи запретил пожарный, хотят мягкий свет на стол. Гости всё роняют. Владелица торгуется, не дави.', rows: [['LM-01', 24], ['LM-02', 16]] },
  42: { title: 'Свет в детскую зону', company: 'Клиника «Лор и дети»', note: 'Детская клиника. Дети боятся тёмного кабинета, где смотрят уши. Нужно мыть каждый день. Бюджет до 30 тысяч, конкурент дал дешевле.', rows: [['LM-02', 9], ['LM-17', 6]] },
  43: { title: 'Подарки сотрудникам', company: 'Бюро «Чертёж»', note: 'Архитекторы, подарок к Новому году. Любят простые формы, просили без упаковки с бантами. Платят быстро.', rows: [['LM-04', 30], ['LM-14', 5]] },
  44: { title: 'Номера с детьми', company: 'Гостевой дом «Сосны»', note: 'Гостевой дом у озера, 11 семейных номеров. В посёлке часто отключают свет. Маржа хорошая.', rows: [['LM-03', 11], ['LM-15', 11]] } };
export function fakeBitrix({ now = () => Date.now(), onEvent = () => {} } = {}) {
  const S = { deals: {}, down: 0, limit: 0, lose: 0, calls: [], events: 0 }; for (const [id, d] of Object.entries(DEALS)) S.deals[id] = { id: +id, title: d.title, stage: 'NEW', company: d.company, note: d.note, sum: 0, rows: d.rows.map(([sku, q]) => ({ PRODUCT_ID: CATALOG[sku].id, PRODUCT_NAME: CATALOG[sku].name, PRICE: CATALOG[sku].list, QUANTITY: q })), feed: [], todo: [] };
  const fail = (m, x = {}) => { throw Object.assign(Error(m), x); }, get = id => S.deals[id] ?? fail('ERROR_NOT_FOUND', { fatal: true }), event = id => { S.events++; queueMicrotask(() => onEvent(id)); };
  async function call(method, p) {
    S.calls.push(method); if (S.down) fail('нет связи'); if (S.limit > 0) { S.limit--; fail('QUERY_LIMIT_EXCEEDED'); }
    const run = { 'crm.deal.get': () => { const d = get(p.id); return { ID: String(d.id), TITLE: d.title, STAGE_ID: d.stage, COMPANY_ID: String(d.id), COMMENTS: d.note, ASSIGNED_BY_ID: '7', OPPORTUNITY: String(d.sum) }; }, 'crm.deal.productrows.get': () => get(p.id).rows.map(r => ({ ...r })), 'crm.company.get': () => ({ TITLE: get(p.id).company }),
      'crm.timeline.comment.add': () => get(p.fields.ENTITY_ID).feed.push({ at: now(), text: p.fields.COMMENT }), 'crm.activity.todo.add': () => get(p.ownerId).todo.push({ ...p, at: now() }), 'crm.deal.productrows.set': () => { get(p.id).rows = p.rows.map(r => ({ ...r })); event(p.id); return true; },
      'crm.deal.update': () => { const d = get(p.id), f = p.fields; if (f.STAGE_ID) d.stage = f.STAGE_ID; if (f.OPPORTUNITY != null) d.sum = f.OPPORTUNITY; event(p.id); return true; } }[method] ?? (() => fail('ERROR_METHOD_NOT_FOUND', { fatal: true }));
    const result = run(); if (S.lose > 0) { S.lose--; fail('ответ потерялся'); } return { result }; }
  return { S, call, save(id, x) { Object.assign(S.deals[id], x); event(id); } };
}
