// Конфигурация ночника: цены, проверка надписи, ссылка с настройками. Без браузера, поэтому легко проверяется.
export const BASE = 2490;
export const COLORS = { fog: { name: 'туман', back: '#8fb0cf', belly: '#f3f1ea' }, milk: { name: 'молоко', back: '#f1ebdf', belly: '#fbf8f1' }, powder: { name: 'пудра', back: '#e3b1a6', belly: '#f8ece6' }, moss: { name: 'мох', back: '#93a888', belly: '#f2f0e2' }, plum: { name: 'слива', back: '#7d6a92', belly: '#efe9ef', add: 300 }, coal: { name: 'уголь', back: '#4a5263', belly: '#e6e6e4', add: 300 } };
export const WOODS = { birch: { name: 'берёза', a: '#e2c79f', b: '#cfa877' }, walnut: { name: 'орех', a: '#8a5c3b', b: '#5e3a23', add: 450 }, ash: { name: 'чёрный ясень', a: '#4b4643', b: '#2c2a29', add: 450 } };
export const TEXT = { max: 12, add: 390 }, GIFT = 250;
export const START = { color: 'fog', wood: 'birch', text: '', gift: false };
export const rub = n => String(n).replace(/\B(?=(\d{3})+$)/g, '\u00a0') + '\u00a0₽';

/** Надпись выжигают на подставке: буквы, цифры, пробел, дефис. Лишнее убираем, длину ограничиваем */
export const cleanText = s => String(s ?? '').normalize('NFC').replace(/[^\p{Script=Cyrillic}a-zA-Z0-9 \-]/gu, '').replace(/\s+/g, ' ').replace(/^\s/, '').slice(0, TEXT.max);
export const normal = c => ({ color: Object.hasOwn(COLORS, c?.color) ? c.color : START.color, wood: Object.hasOwn(WOODS, c?.wood) ? c.wood : START.wood, text: cleanText(c?.text).trim(), gift: !!c?.gift });
export function price(c0) {
  const c = normal(c0), rows = [['Ночник «Тихон»', BASE]]; if (COLORS[c.color].add) rows.push([`Цвет «${COLORS[c.color].name}», отливаем под заказ`, COLORS[c.color].add]); if (WOODS[c.wood].add) rows.push([`Подставка: ${WOODS[c.wood].name}`, WOODS[c.wood].add]); if (c.text) rows.push([`Надпись «${c.text}»`, TEXT.add]); if (c.gift) rows.push(['Подарочная коробка', GIFT]);
  return { rows, total: rows.reduce((a, r) => a + r[1], 0), days: c.text || COLORS[c.color].add ? 5 : 1 };
}
export const describe = c0 => { const c = normal(c0); return `Тихон, ${COLORS[c.color].name}, подставка: ${WOODS[c.wood].name}${c.text ? `, надпись «${c.text}»` : ''}${c.gift ? ', в подарочной коробке' : ''}`; };
/** Настройки в адресе: ссылку можно отправить бабушке, и она увидит того же кита */
export const toLink = c0 => { const c = normal(c0), p = new URLSearchParams(); for (const k in START) if (c[k] !== START[k]) p.set(k, c[k] === true ? '1' : c[k]); return p.toString(); };
export const fromLink = s => { const p = new URLSearchParams(String(s).replace(/^[#?]/, '')); return normal({ color: p.get('color'), wood: p.get('wood'), text: p.get('text'), gift: p.get('gift') === '1' }); };
