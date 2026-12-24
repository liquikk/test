// Ядро приёма заявок. Один и тот же файл работает на сервере (server/) и в браузерном демо (demo/).
// Главное правило: сначала сохранить заявку, потом рассылать. Всё, что уходит наружу, идёт через очередь с повторами.

export const RULES = {
  remindAfterMin: 30,          // напомнить менеджеру, если заявка висит в статусе «новая»
  mergeWithinHours: 24,        // повторное обращение с того же номера дополняет старую заявку
  retrySec: [5, 30, 120, 600], // паузы между попытками
  maxAttempts: 5               // после этого зовём человека
};
export const STATUSES = { new: 'Новая', work: 'В работе', done: 'Закрыта', refused: 'Отказ' };
const NEXT = { new: ['work', 'refused'], work: ['done', 'refused'], done: [], refused: ['work'] };

export function normalizePhone(raw) {
  let d = String(raw ?? '').replace(/\D/g, '');
  if (d.length === 11 && (d[0] === '8' || d[0] === '7')) d = d.slice(1);
  return d.length === 10 && /^[3489]/.test(d) ? '+7' + d : null;
}
export const prettyPhone = p => p.replace(/^\+7(\d{3})(\d{3})(\d\d)(\d\d)$/, '+7 $1 $2-$3-$4');
const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

export function validate(input = {}) {
  const errors = {}, name = clean(input.name, 60), phone = normalizePhone(input.phone);
  if (name.length < 2) errors.name = 'Напишите имя, чтобы менеджер знал, как обращаться';
  if (!String(input.phone ?? '').trim()) errors.phone = 'Укажите телефон, по нему перезвонят';
  else if (!phone) errors.phone = 'Проверьте номер: нужно 10 цифр после +7';
  if (input.consent !== true) errors.consent = 'Без согласия на обработку данных заявку принять нельзя';
  return { ok: !Object.keys(errors).length, errors, value: { name, phone, comment: clean(input.comment, 500), product: clean(input.product, 80), source: input.source === 'bot' ? 'bot' : 'site' } };
}

export class LeadDesk {
  /** channels: { manager: {send(kind, lead)}, crm: {push(lead)} } — любой канал может упасть */
  constructor({ store, channels, clock = () => Date.now(), rules = {}, onEvent = () => {} }) {
    Object.assign(this, { store, channels, clock, onEvent, rules: { ...RULES, ...rules } });
  }

  accept(input = {}) {
    if (clean(input.website, 10)) { this.onEvent('spam', {}); return { status: 'spam' }; } // поле-ловушка: человек его не видит
    const v = validate(input);
    if (!v.ok) { this.onEvent('invalid', v.errors); return { status: 'invalid', errors: v.errors }; }
    const now = this.clock(), key = clean(input.key, 80) || null;
    return this.store.transaction(() => {
      const same = key && this.store.byKey(key);
      if (same) { this.onEvent('repeat', same); return { status: 'repeat', lead: same }; }
      const open = this.store.openByPhone(v.value.phone, now - this.rules.mergeWithinHours * 36e5);
      if (open) {
        const note = [v.value.product, v.value.comment].filter(Boolean).join(': ') || 'без комментария';
        open.notes.push({ at: now, source: v.value.source, text: note });
        open.keys.push(...(key ? [key] : [])); open.updatedAt = now;
        this.store.save(open); this.enqueue('manager', 'merged', open.id); this.enqueue('crm', 'push', open.id);
        this.onEvent('merged', open); return { status: 'merged', lead: open };
      }
      const lead = { id: this.store.nextId(), ...v.value, status: 'new', keys: key ? [key] : [], notes: [], createdAt: now, updatedAt: now, remindedAt: null, crmId: null, takenBy: null };
      this.store.save(lead); this.enqueue('manager', 'new', lead.id); this.enqueue('crm', 'push', lead.id);
      this.onEvent('created', lead); return { status: 'created', lead };
    });
  }

  setStatus(id, status, by = null) {
    const lead = this.store.get(id);
    if (!lead) return { ok: false, reason: 'Такой заявки нет' };
    if (lead.status === status) return { ok: true, lead, same: true };
    if (!NEXT[lead.status].includes(status)) return { ok: false, reason: `Из статуса «${STATUSES[lead.status]}» так перейти нельзя`, lead };
    return this.store.transaction(() => {
      lead.status = status; lead.updatedAt = this.clock(); if (status === 'work') lead.takenBy = by;
      this.store.save(lead); this.enqueue('crm', 'push', lead.id); this.onEvent('status', lead);
      return { ok: true, lead };
    });
  }

  enqueue(channel, kind, leadId) {
    // обновления CRM для одной заявки схлопываются: важно только последнее состояние
    if (channel === 'crm' && this.store.pending().some(t => t.channel === 'crm' && t.leadId === leadId && !t.running)) return;
    this.store.addTask({ channel, kind, leadId, attempts: 0, dueAt: this.clock(), state: 'wait', error: null });
  }

  /** Вызывается по таймеру: напоминания и всё, чему пора уйти наружу */
  async tick() {
    const now = this.clock();
    for (const lead of this.store.all()) if (lead.status === 'new' && !lead.remindedAt && now - lead.createdAt >= this.rules.remindAfterMin * 6e4) {
      this.store.transaction(() => { lead.remindedAt = now; this.store.save(lead); this.enqueue('manager', 'remind', lead.id); });
      this.onEvent('remind', lead);
    }
    for (const task of this.store.pending().filter(t => t.dueAt <= now && !t.running)) {
      task.running = true;
      const lead = this.store.get(task.leadId);
      try {
        if (task.channel === 'crm') { const crmId = await this.channels.crm.push(structuredClone(lead)); const fresh = this.store.get(task.leadId); fresh.crmId = crmId; this.store.save(fresh); }
        else if (!(task.kind === 'remind' && lead.status !== 'new')) await this.channels.manager.send(task.kind, structuredClone(lead));
        this.store.finishTask(task); this.onEvent('sent', { task, lead });
      } catch (e) {
        task.attempts++; task.running = false; task.error = String(e.message || e);
        const pause = e.retryAfter ?? this.rules.retrySec[Math.min(task.attempts - 1, this.rules.retrySec.length - 1)];
        task.dueAt = this.clock() + pause * 1000;
        if (task.attempts >= this.rules.maxAttempts) {
          task.state = 'stuck'; this.onEvent('stuck', { task, lead });
          if (task.channel === 'crm') this.enqueue('manager', 'stuck', task.leadId);
        } else this.onEvent('retry', { task, lead, pause });
        this.store.saveTask(task);
      }
    }
  }

  /** Человек починил канал и нажал «отправить снова» */
  revive() { for (const t of this.store.stuck()) { t.state = 'wait'; t.attempts = 0; t.dueAt = this.clock(); this.store.saveTask(t); } }
}

/** Хранилище в памяти. persist/restore позволяют положить его в localStorage или файл */
export class MemoryStore {
  constructor(data) { this.d = data ?? { seq: 0, tseq: 0, leads: [], tasks: [] }; for (const t of this.d.tasks) t.running = false; this.onChange = () => {}; }
  transaction(fn) { const copy = JSON.stringify(this.d); try { const r = fn(); this.onChange(this.d); return r; } catch (e) { this.d = JSON.parse(copy); throw e; } }
  nextId() { return ++this.d.seq; }
  get(id) { return this.d.leads.find(l => l.id === id); }
  byKey(k) { return this.d.leads.find(l => l.keys.includes(k)); }
  openByPhone(p, since) { return this.d.leads.find(l => l.phone === p && l.createdAt >= since && (l.status === 'new' || l.status === 'work')); }
  save(l) { const i = this.d.leads.findIndex(x => x.id === l.id); if (i < 0) this.d.leads.push(l); else this.d.leads[i] = l; this.onChange(this.d); }
  all() { return this.d.leads; }
  addTask(t) { this.d.tasks.push({ id: ++this.d.tseq, ...t }); this.onChange(this.d); }
  pending() { return this.d.tasks.filter(t => t.state === 'wait'); }
  stuck() { return this.d.tasks.filter(t => t.state === 'stuck'); }
  saveTask() { this.onChange(this.d); }
  finishTask(t) { t.state = 'done'; t.running = false; this.onChange(this.d); }
}
