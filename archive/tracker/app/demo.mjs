// Пример: вымышленные компании, даты считаются от сегодняшнего дня
import { workdays } from '../core/plan.mjs'; const D = 864e5;
export const EXAMPLE = `Специалист по автоматизации и ИИ-агентам
Компания: «Берег данных»
Удалённо, частичная занятость. От 80 000 до 120 000 ₽ на руки.
Нужно: n8n или Make, вебхуки и API, amoCRM, Telegram-боты.
Будет тестовое на 6 рабочих дней. Для пропуска пришлите скан паспорта.
Писать @bereg_hr`;
export function demo(now) {
  const back = n => { let t = now - D; while (workdays(t, now) < n) t -= D; return t; }, hour = (t, h) => { const d = new Date(t); d.setHours(h, 0, 0, 0); return d.getTime(); }, S = (from, to = null) => ({ from, to, cur: 'RUB', net: true }); let id = 0;
  const c = (company, title, status, events, x = {}) => ({ id: 'd' + ++id, company, title, status, events, salary: null, contact: '', skills: [], ...x }), L = ['Короткое', 'С разбором задачи'];
  const list = [
    c('Мастерская «Клён»', 'Настройка ботов и рассылок', 'interview', [{ type: 'sent', at: back(6) }, { type: 'talk', at: back(4) }, { type: 'interview', at: back(1), due: hour(now + D, 15) }], { salary: S(70000, 90000), contact: '@klen_work', skills: ['Telegram-боты', 'CRM'], letter: L[1] }),
    c('Берег данных', 'Специалист по автоматизации', 'sent', [{ type: 'sent', at: back(5) }], { salary: S(80000, 120000), contact: '@bereg_hr', skills: ['n8n', 'API', 'ИИ-агенты'], letter: L[1] }),
    c('Типография «Верста»', 'ИИ-дизайнер', 'sent', [{ type: 'sent', at: back(4) }], { salary: S(60000), skills: ['Figma', 'Баннеры'], letter: L[0] }),
    c('Чайная «Пар»', 'Помощник по нейросетям', 'test', [{ type: 'sent', at: back(8) }, { type: 'test', at: back(2), due: hour(now + 3 * D, 18) }], { salary: S(65000), skills: ['Промпты'], letter: L[1] }),
    c('Школа «Девять слов»', 'Интегратор CRM', 'interview', [{ type: 'sent', at: back(12) }, { type: 'talk', at: back(9) }, { type: 'interview', at: back(6), due: back(3) }], { salary: S(90000), contact: 'hr@nine.example', skills: ['CRM', 'API'], letter: L[1] }),
    c('Северный склад', 'Автоматизация заявок', 'sent', [{ type: 'sent', at: back(12) }, { type: 'remind', at: back(7) }], { salary: S(75000), skills: ['n8n', '1С'], letter: L[0] }),
    c('Бюро «Окна»', 'Разработчик ботов', 'sent', [{ type: 'sent', at: back(1) }], { salary: S(100000), skills: ['Telegram-боты', 'Python'], letter: L[1] }),
    c('Пекарня «Утро»', 'Контент с ИИ', 'saved', [{ type: 'saved', at: back(3) }], { salary: S(60000, 80000), skills: ['Midjourney'] }),
    c('Клуб «Маяк»', 'Дизайнер лендингов', 'closed', [{ type: 'sent', at: back(15) }, { type: 'talk', at: back(13) }, { type: 'closed', at: back(10), by: 'them' }], { why: 'Отказ', letter: L[0], skills: ['Лендинги', 'Tilda'] })];
  for (const [n, t, l, k] of [['Аптека «Ромашка и сын»', 'Бот для записи', 0, 0], ['Фабрика «Нить»', 'Маркетолог с ИИ', 0, 0], ['Сервис «Полка»', 'Автоматизатор', 1, 1], ['Студия «Пятый угол»', 'Верстальщик писем', 0, 0], ['Ферма «Луг»', 'Чат-бот', 1, 0]]) list.push(c(n, t, 'closed', [{ type: 'sent', at: back(20 - list.length % 4) }, { type: 'closed', at: back(11 - list.length % 5), by: k ? 'them' : 'me' }], { why: k ? 'Отказ' : 'Не ответили', letter: L[l] }));
  return list;
}
