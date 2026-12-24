// node --test cases/configurator/tests/config.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import { statSync, readFileSync } from 'node:fs';
import { COLORS, WOODS, START, cleanText, normal, price, describe, toLink, fromLink, rub } from '../core/config.mjs';
test('Простой кит стоит 2 490 ₽ и уходит на следующий день', () => assert.deepEqual([price(START).total, price(START).days], [2490, 1]));
test('Цвет под заказ, дерево, надпись и коробка складываются', () => { const p = price({ color: 'plum', wood: 'walnut', text: 'Ева', gift: true }); assert.equal(p.total, 2490 + 300 + 450 + 390 + 250); assert.equal(p.days, 5); assert.equal(p.rows.reduce((a, r) => a + r[1], 0), p.total); });
test('Стёртая надпись убирает доплату', () => assert.equal(price({ ...START, text: '   ' }).total, 2490));
test('Эмодзи, кавычки и код не попадают на подставку', () => { assert.equal(cleanText('Ева 🐳<b>"'), 'Ева b'); assert.equal(cleanText('  Лев  Л. '), 'Лев Л '); });
test('Буква ё из двух знаков и обрезка до 12 букв', () => { assert.equal(cleanText('Семён'), 'Семён'); assert.equal([...cleanText('Константинополь')].length, 12); });
test('Все сочетания цвета и дерева переживают ссылку туда и обратно', () => { let n = 0; for (const color in COLORS) for (const wood in WOODS) for (const text of ['', 'Ева', 'Анна-Мария', 'Tom 2']) for (const gift of [false, true]) { const c = { color, wood, text, gift }; assert.deepEqual(fromLink('#' + toLink(c)), c); n++; } assert.equal(n, 144); });
test('Испорченная ссылка открывает обычного кита, а не ошибку', () => { assert.deepEqual(fromLink('#color=__proto__&wood=gold&gift=yes'), START); assert.deepEqual(normal(null), START); assert.deepEqual(normal({ color: 'constructor' }), START); });
test('Менеджер видит в заявке всё, что выбрали', () => assert.equal(describe({ color: 'moss', wood: 'ash', text: 'Лев', gift: true }), 'Тихон, мох, подставка: чёрный ясень, надпись «Лев», в подарочной коробке'));
test('Модель легче 350 КБ и целая', () => { const f = new URL('../app/whale.bin', import.meta.url), b = readFileSync(f), n = b.readUInt32LE(0), m = b.readUInt32LE(4); assert.ok(statSync(f).size < 350 * 1024); assert.equal(b.length, 32 + n * 12 + m * 2); let max = 0; for (let i = 0; i < m; i++) max = Math.max(max, b.readUInt16LE(32 + n * 12 + i * 2)); assert.ok(max < n); });
test('Цена разбивается по разрядам', () => assert.equal(rub(3880), '3\u00a0880\u00a0₽'));
