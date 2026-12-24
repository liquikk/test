// Тексты для чата менеджера. HTML экранируется: имя клиента не должно ломать разметку.
import { prettyPhone } from './lead-core.mjs';
export const escapeHtml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const FROM = { site: 'с сайта', bot: 'из бота' };
export function managerMessage(kind, l) {
  const e = escapeHtml, body = `${e(l.name)}, ${prettyPhone(l.phone)}${l.product ? `\nТовар: ${e(l.product)}` : ''}${l.comment ? `\nКомментарий: ${e(l.comment)}` : ''}`;
  if (kind === 'merged') return { text: `<b>Клиент написал ещё раз, заявка №${l.id}</b>\n${body}\nДобавлено: ${e(l.notes.at(-1)?.text ?? '')}` };
  if (kind === 'remind') return { text: `<b>Заявка №${l.id} ждёт больше 30 минут</b>\n${body}`, actions: [['Взять в работу', `work:${l.id}`]] };
  if (kind === 'stuck') return { text: `<b>Заявка №${l.id} не попала в CRM</b>\nПять попыток подряд не удались. Заявка сохранена у нас, занесите её вручную:\n${body}` };
  return { text: `<b>Новая заявка №${l.id} ${FROM[l.source]}</b>\n${body}`, actions: [['Взять в работу', `work:${l.id}`], ['Отказ', `refused:${l.id}`]] };
}
