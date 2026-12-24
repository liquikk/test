// Вымышленный магазин «Лумека». Числа придуманы для примера, менять их можно прямо на странице
export const LUMEKA = [
  { name: 'Заявки с сайта и из бота', minutes: 6, times: 420, errors: 14, errorCost: 900, share: .85, control: .5, hours: 40, service: 1500, link: '../leads/' },
  { name: 'Счета поставщиков в 1С', minutes: 9, times: 160, errors: 5, errorCost: 1200, share: .8, control: 1.5, hours: 36, service: 1000, link: '../invoices/' },
  { name: 'Сводка продаж за день', minutes: 35, times: 30, errors: 2, errorCost: 500, share: .95, control: 2, hours: 14, service: 300, link: '../digest/' },
  { name: 'Одинаковые вопросы клиентов', minutes: 5, times: 640, errors: 0, errorCost: 0, share: .6, control: .4, hours: 60, service: 4000, link: '../agent/' },
  { name: 'Вопросы сотрудников о правилах', minutes: 8, times: 90, errors: 3, errorCost: 700, share: .7, control: .5, hours: 40, service: 1500, link: '../kb/' },
  { name: 'Посты для соцсетей', minutes: 80, times: 16, errors: 0, errorCost: 0, share: .55, control: 12, hours: 45, service: 2500, link: '../factory/' },
  { name: 'Возвраты', minutes: 25, times: 28, errors: 4, errorCost: 1500, share: .5, control: 3, hours: 50, service: 500, stable: false },
  { name: 'Пересчёт склада', minutes: 480, times: 2, errors: 1, errorCost: 3000, share: .5, control: 30, hours: 60, service: 0, digital: false },
  { name: 'Переговоры с поставщиками', minutes: 60, times: 14, errors: 0, errorCost: 0, share: .3, control: 0, hours: 40, service: 2000, judgement: true },
  { name: 'Поздравления постоянным клиентам', minutes: 4, times: 25, errors: 0, errorCost: 0, share: .9, control: .5, hours: 16, service: 300 }
];
