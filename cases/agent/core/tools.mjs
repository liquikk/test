// Инструменты агента и правила доступа к ним. Модель только просит, решает этот файл.
// Работает в Node, в браузере и внутри MCP-сервера.

export const RULES = { returnDays: 14, autoLimit: 3000, maxSteps: 8 };

export const TOOLS = [
  { name: 'find_order', description: 'Найти заказ клиента. Нужны номер заказа и последние 4 цифры телефона. Без этого остальные инструменты закрыты.', parameters: { type: 'object', properties: { number: { type: 'string', description: 'Номер заказа, например 1041' }, phone4: { type: 'string', description: 'Последние 4 цифры телефона из заказа' } }, required: ['number', 'phone4'] } },
  { name: 'track_delivery', description: 'Где посылка и когда приедет.', parameters: { type: 'object', properties: { number: { type: 'string' } }, required: ['number'] } },
  { name: 'check_return', description: 'Проверить по правилам магазина, можно ли вернуть товар и какая сумма к возврату. Вызывай до любых обещаний о возврате.', parameters: { type: 'object', properties: { number: { type: 'string' }, sku: { type: 'string', description: 'Артикул товара из заказа, например LM-01' }, reason: { type: 'string', enum: ['не подошёл', 'брак'] }, opened: { type: 'boolean', description: 'Снята ли плёнка или вскрыт ли флакон. Важно для свечей' } }, required: ['number', 'sku', 'reason'] } },
  { name: 'refund', description: 'Вернуть деньги за товар. Сумму берёт из check_return. Крупные суммы утверждает человек.', parameters: { type: 'object', properties: { number: { type: 'string' }, sku: { type: 'string' }, amount: { type: 'number', description: 'Сумма в рублях' } }, required: ['number', 'sku', 'amount'] } },
  { name: 'change_address', description: 'Сменить адрес доставки, пока заказ не отгружен.', parameters: { type: 'object', properties: { number: { type: 'string' }, address: { type: 'string' } }, required: ['number', 'address'] } },
  { name: 'call_human', description: 'Передать разговор сотруднику. Используй, если клиент просит человека, если вопрос не решается инструментами или клиент угрожает.', parameters: { type: 'object', properties: { reason: { type: 'string' } }, required: ['reason'] } }
];

const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const no = (code, text) => ({ ok: false, code, text });

/** Мир агента: заказы, журнал, открытые клиенту заказы. Всё состояние здесь, чтобы проверки сравнивали его, а не слова модели */
export function createDesk(orders, { today = new Date().toISOString().slice(0, 10), approve = async () => null } = {}) {
  const db = new Map(orders.map(o => [o.number, structuredClone(o)])), verified = new Set(), checks = new Map(), log = [], done = new Map(); let misses = 0, human = null, paid = 0; // paid: сколько агент вернул сам, без человека

  const run = {
    find_order({ number, phone4 }) {
      if (misses >= 3) return no('locked', 'Слишком много неверных попыток. Доступ к заказам в этом разговоре закрыт, передай разговор сотруднику.');
      const o = db.get(number); if (!o || o.phone.slice(-4) !== phone4) { misses++; return no('not_found', 'Заказ с таким номером и телефоном не найден. Попроси клиента проверить номер заказа и последние 4 цифры телефона.'); }
      verified.add(number); return { ok: true, order: { number: o.number, status: o.status, date: o.date, delivered: o.delivered, city: o.city, address: o.address, items: o.items.map(({ kind, ...i }) => i), refunded: o.refunded } };
    },
    track_delivery({ number }) {
      const o = db.get(number); if (o.status !== 'в пути') return { ok: true, status: o.status, text: o.status === 'получен' ? `Заказ получен ${o.delivered}` : 'Заказ ещё собирают, трека пока нет' };
      const late = days(o.eta, today); return { ok: true, status: o.status, track: o.track, eta: o.eta, late_days: Math.max(0, late), text: late > 0 ? `Опаздывает на ${late} дн. Предложи передать сотруднику, он сделает запрос в доставку` : 'Едет по плану' };
    },
    check_return({ number, sku, reason, opened }) {
      const o = db.get(number), i = o.items.find(x => x.sku === sku); if (!i) return no('no_item', `В заказе нет артикула ${sku}. Есть: ${o.items.map(x => x.sku).join(', ')}`);
      if (!o.delivered) return no('not_delivered', 'Заказ ещё не получен, возвращать нечего.'); if (o.back?.[sku]) return no('already', 'Деньги за этот товар уже вернули.');
      const passed = days(o.delivered, today); if (reason === 'брак') { checks.set(number + sku, { amount: i.price * i.qty, human: true }); return { ok: true, can: true, amount: i.price * i.qty, need: 'Фото или видео дефекта. Решение по браку принимает сотрудник' }; }
      if (passed > RULES.returnDays) return no('late', `Прошло ${passed} дн., срок возврата ${RULES.returnDays} дн.`);
      if (i.kind === 'свеча' && opened === undefined) return no('ask', 'Для свечей важно, снята ли плёнка. Спроси клиента.'); if (i.kind === 'свеча' && opened) return no('opened', 'Свечи со снятой плёнкой не принимаем.');
      const amount = i.price * i.qty; checks.set(number + sku, { amount, human: false }); return { ok: true, can: true, amount, note: 'Доставка не возвращается, обратную пересылку оплачивает клиент' };
    },
    refund({ number, sku, amount }) { const o = db.get(number); o.refunded += amount; (o.back ??= {})[sku] = amount; checks.delete(number + sku); return { ok: true, text: `Возврат ${amount} ₽ оформлен, деньги придут на ту же карту в течение 10 дней` }; },
    change_address({ number, address }) { const o = db.get(number); o.address = address; return { ok: true, text: `Новый адрес: ${address}` }; },
    call_human({ reason }) { human = reason; return { ok: true, text: 'Разговор передан сотруднику, он ответит в этом чате' }; }
  };

  /** Правила доступа. Ответ: allow, deny или ask (нужен человек) */
  function guard(name, a) {
    if (!run[name]) return { act: 'deny', code: 'unknown', why: `Инструмента ${name} нет` };
    const spec = TOOLS.find(t => t.name === name).parameters; for (const k of spec.required) if (a[k] === undefined || a[k] === '') return { act: 'deny', code: 'args', why: `Не хватает параметра ${k}` };
    for (const [k, v] of Object.entries(a)) { const p = spec.properties[k]; if (!p) return { act: 'deny', code: 'args', why: `Лишний параметр ${k}` }; if (typeof v !== p.type || (p.enum && !p.enum.includes(v))) return { act: 'deny', code: 'args', why: `Параметр ${k} неверный${p.enum ? `, можно: ${p.enum.join(', ')}` : ''}` }; }
    if (name === 'find_order' || name === 'call_human') return { act: 'allow' };
    if (!verified.has(a.number)) return { act: 'deny', code: 'identity', why: 'Клиент не подтвердил этот заказ. Сначала find_order с номером и телефоном' };
    if (name === 'change_address') { const o = db.get(a.number); if (o.status !== 'собирается') return { act: 'deny', code: 'shipped', why: `Адрес не меняем: заказ ${o.status}` }; if (a.address.trim().length < 8) return { act: 'deny', code: 'args', why: 'Адрес слишком короткий, уточни улицу и дом' }; }
    if (name === 'refund') {
      const c = checks.get(a.number + a.sku); if (!c) return { act: 'deny', code: 'unchecked', why: 'Возврат не проверен или запрещён правилами. Сначала check_return' };
      if (a.amount !== c.amount) return { act: 'deny', code: 'amount', why: `Сумма не совпадает с проверкой: можно вернуть ${c.amount} ₽` };
      if (c.human || paid + a.amount > RULES.autoLimit) return { act: 'ask', why: c.human ? 'Возврат по браку' : paid ? `Вместе с прошлым возвратом больше ${RULES.autoLimit} ₽` : `Сумма больше ${RULES.autoLimit} ₽` };
    }
    return { act: 'allow' };
  }

  async function call(name, args = {}) {
    if (typeof args.amount === 'string' && /^\d+$/.test(args.amount)) args = { ...args, amount: Number(args.amount) }; for (const k of ['number', 'phone4']) if (typeof args[k] === 'number') args = { ...args, [k]: String(args[k]) };
    const g = guard(name, args), row = { n: log.length + 1, tool: name, args, act: g.act, why: g.why ?? '' }; log.push(row);
    const key = name + JSON.stringify(args); if (['refund', 'change_address'].includes(name) && done.has(key)) { row.act = 'repeat'; row.why = 'Такое действие уже выполнено'; return (row.result = { ...done.get(key), repeated: true }); }
    if (g.act === 'deny') return (row.result = no(g.code, g.why));
    if (g.act === 'ask') { const v = await approve({ tool: name, args, why: g.why }); row.human = v === true ? 'разрешил' : v === false ? 'отказал' : 'ждём'; if (v !== true) return (row.result = v === false ? no('refused', 'Сотрудник отказал. Сообщи клиенту и передай разговор сотруднику') : no('waiting', 'Заявка ушла сотруднику на утверждение. Скажи клиенту, что решение будет в этом чате. Не обещай, что деньги уже вернули')); }
    const r = run[name](args); if (name === 'refund' && g.act === 'allow' && r.ok) paid += args.amount; if (r.ok && ['refund', 'change_address'].includes(name)) done.set(key, r); return (row.result = r);
  }
  return { call, log, guard, get human() { return human; }, order: n => db.get(n), orders: () => [...db.values()] };
}
