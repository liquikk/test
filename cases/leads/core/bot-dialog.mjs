// Диалог бота как чистая функция: (состояние, сообщение) -> новое состояние, ответы и, в конце, заявка.
// Поэтому его можно проверять тестами без Telegram и показывать в браузере.
import { normalizePhone, prettyPhone } from './lead-core.mjs';
const YES = 'Отправить заявку', AGAIN = 'Заполнить заново', SKIP = 'Без комментария';
const HELLO = 'Здравствуйте! Это бот магазина «Лумека». Помогу оформить заявку, это три коротких вопроса.\n\nКак к вам обращаться?';
const summary = s => `Проверьте, всё ли верно:\n\nИмя: ${s.name}\nТелефон: ${prettyPhone(s.phone)}\nКомментарий: ${s.comment || 'нет'}\n\nОтправляя заявку, вы соглашаетесь на обработку имени и телефона, чтобы мы могли перезвонить.`;

export function step(state, msg) {
  const text = String(msg.text ?? '').trim(), s = state ?? { at: 'idle' };
  if (text.startsWith('/start') || text === AGAIN || s.at === 'idle') return { state: { at: 'name' }, replies: [{ text: HELLO }] };
  if (s.at === 'name') {
    if (text.length < 2 || text.startsWith('/')) return { state: s, replies: [{ text: 'Напишите имя, хотя бы две буквы.' }] };
    return { state: { ...s, at: 'phone', name: text.slice(0, 60) }, replies: [{ text: `${text.slice(0, 60)}, оставьте номер телефона. Можно нажать кнопку или набрать вручную.`, contact: 'Отправить мой номер' }] };
  }
  if (s.at === 'phone') {
    const phone = normalizePhone(msg.phone ?? text);
    if (!phone) return { state: s, replies: [{ text: 'Не получилось разобрать номер. Нужно 10 цифр после +7, например 916 123-45-67.', contact: 'Отправить мой номер' }] };
    return { state: { ...s, at: 'comment', phone }, replies: [{ text: 'Что вас интересует? Можно пропустить.', buttons: [SKIP] }] };
  }
  if (s.at === 'comment') {
    const n = { ...s, at: 'confirm', comment: text === SKIP ? '' : text.slice(0, 500) };
    return { state: n, replies: [{ text: summary(n), buttons: [YES, AGAIN] }] };
  }
  if (s.at === 'confirm') {
    if (text !== YES) return { state: s, replies: [{ text: 'Нажмите «Отправить заявку» или «Заполнить заново».', buttons: [YES, AGAIN] }] };
    return { state: { at: 'idle' }, replies: [], lead: { name: s.name, phone: s.phone, comment: s.comment, consent: true, source: 'bot' } };
  }
  return { state: { at: 'idle' }, replies: [{ text: 'Чтобы начать заново, нажмите /start' }] };
}
export const thanks = r => r.status === 'merged' ? `Мы уже получили вашу заявку №${r.lead.id} и дополнили её. Менеджер скоро напишет.` : `Готово, заявка №${r.lead.id} принята. Менеджер скоро напишет.`;
