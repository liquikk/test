// Учебный портал Битрикс24 в памяти: контакты, сделки, товары, задачи. Ответы в том же виде, что у REST. Нужен демо и проверкам
export function portal() {
  const S = { contacts: [], deals: [], tasks: [], calls: [], id: 100 }, one = (l, id) => l.find(x => String(x.ID ?? x.id) === String(id));
  const run = {
    'crm.duplicate.findbycomm': p => { const ids = S.contacts.filter(c => p.values.includes(c.PHONE?.[0]?.VALUE)).map(c => +c.ID); return ids.length ? { CONTACT: ids } : []; },
    'crm.contact.add': p => { S.contacts.push({ ID: String(++S.id), ...p.fields }); return S.id; },
    'crm.deal.list': p => S.deals.filter(d => Object.entries(p.filter).every(([k, v]) => String(d[k.replace('=', '')]) === String(v))).map(d => ({ ...d })),
    'crm.deal.add': p => { S.deals.push({ ID: String(++S.id), CLOSED: 'N', ...p.fields, rows: [] }); return S.id; },
    'crm.deal.update': p => { const d = one(S.deals, p.id); if (!d) throw Error('Not found'); Object.assign(d, p.fields); return true; },
    'crm.deal.productrows.set': p => { const d = one(S.deals, p.id); d.rows = p.rows; d.OPPORTUNITY = p.rows.reduce((s, r) => s + r.PRICE * r.QUANTITY, 0); return true; },
    'tasks.task.list': p => ({ tasks: S.tasks.filter(t => t.UF_CRM_TASK?.includes(p.filter.UF_CRM_TASK) && t.status !== '5').map(t => ({ id: t.id, title: t.TITLE })) }),
    'tasks.task.add': p => { S.tasks.push({ id: String(++S.id), status: '2', ...p.fields }); return { task: { id: String(S.id) } }; },
    'tasks.task.update': p => { Object.assign(one(S.tasks, p.taskId), p.fields); return { task: { id: p.taskId } }; }
  };
  return { S, run, reset: () => Object.assign(S, { contacts: [], deals: [], tasks: [], calls: [] }) };
}
