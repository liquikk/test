// Разбор текста вакансии без нейросети и без сервера: текст остаётся в браузере
const num = s => Number(String(s).replace(/[\s\u00a0.]/g, '')), cl = s => s.replace(/\u00a0|\u202f/g, ' ').replace(/[–—−]/g, '-');
export const SKILLS = { 'n8n': /\bn8n\b/i, 'Make': /\bmake(\.com)?\b|integromat/i, 'Zapier': /zapier/i, 'ИИ-агенты': /(ии|ai|ллм|llm)[- ]?агент/i, 'API': /\bapi\b|вебхук|webhook/i, 'CRM': /\bcrm\b|битрикс|bitrix|amo\s?crm/i, 'RAG': /\brag\b|баз[аыу] знаний|векторн/i, 'Telegram-боты': /(телеграм|telegram|тг|tg)[- ]?бот/i, 'Python': /\bpython\b|питон/i, 'JavaScript': /javascript|\bjs\b|node\.?js/i, 'Вайбкодинг': /вайб[- ]?код|claude code|cursor/i, 'Промпты': /промпт|промт|prompt/i, 'Figma': /figma|фигм/i, 'Photoshop': /photoshop|фотошоп/i, 'Midjourney': /midjourney|миджорни|stable diffusion|kling|flux/i, 'Лендинги': /лендинг|landing/i, 'Tilda': /tilda|тильд/i, 'Баннеры': /баннер|креатив/i, 'Презентации': /презентаци/i, 'SQL': /\bsql\b|postgres/i, '1С': /(?<![\d])1[сc](?![а-яёa-z])/i, 'Английский': /английск/i };
// В JavaScript \w и \b не знают кириллицы, поэтому буквы перечислены явно
const FLAGS = [
  [/(оплатить|оплатите|оплачива(?:ете|ет кандидат)|внести|внесите|взнос|депозит|предоплат[аыу])[^.\n]{0,40}(обучени|материал|доступ|регистраци|страхов)[а-яё]*(?![^.\n]{0,20}(?:наш|компани))|обучени[а-яё]*[^.\n]{0,25}(за ваш сч[её]т|платн[а-яё]+)/i, 'Просят заплатить', 'Работодатель не берёт денег с сотрудника'],
  [/(без|не нужны?|не потребу[а-яё]*) (опыт|навык)[а-яё]*[^.\n]{0,60}(от|до)\s?(\d{3}\s?000|\d{3}\s?(к|тыс))/i, 'Много денег без опыта', 'Спросите, за что именно платят и кто получал столько раньше'],
  [/(скан|фото|данные|копи[а-яё]+)[^.\n]{0,25}паспорт[а-яё]*/i, 'Просят паспорт', 'Паспорт нужен при оформлении, не раньше'],
  [/без (официального )?(оформлени|договор)[а-яё]*|по устной договор[её]нности/i, 'Без договора', 'Попросите хотя бы договор с самозанятым'],
  [/неограниченн[а-яё]+ доход|доход (не ограничен|зависит только от)[^.\n]{0,20}|пассивн[а-яё]+ доход/i, 'Обещают доход без границ', 'Уточните оклад и средний заработок за месяц'],
  [/тестов[а-яё]+[^.\n]{0,60}?(\d+)\s?(дн|рабоч[а-яё]* дн|недел)[а-яё]*/i, 'Большое тестовое', 'Предложите сделать часть или попросите оплату'],
  [/ненормированн[а-яё]+[^.\n]{0,12}|24\/7|всегда на связи|в любое время/i, 'На связи всегда', 'Договоритесь о часах до начала работы']];

export function salary(text) {
  const t = cl(text), N = String.raw`(\d{1,3}(?:[ .]\d{3})+|\d{2,6})`, K = String.raw`\s*(к|k|тыс[а-яё]*\.?|т\.?\s?р\.?)?`, C = String.raw`\s*(₽|руб[а-яё]*\.?|р\.|р(?![а-яё])|\$|usd|долл[а-яё]*|€|евро)?`;
  const mk = (a, ka, b, kb, c, near, neg) => { const m = x => x ? 1000 : 1; let lo = a ? num(a) * m(ka || (kb && num(a) < 1000)) : null, hi = b ? num(b) * m(kb) : null; const cur = /\$|usd|долл/i.test(c ?? '') ? 'USD' : /€|евро/i.test(c ?? '') ? 'EUR' : 'RUB'; if (!c && !ka && !kb && !near) return null; if (cur === 'RUB' && Math.max(lo ?? 0, hi ?? 0) < 5000) return null; if (lo && hi && hi < lo) return null; return { from: lo, to: hi, cur, net: /на руки|чистыми|net\b/i.test(t) ? true : /до вычета|gross|до налогов/i.test(t) ? false : null, neg }; };
  for (const s of t.split('\n')) { const near = /зарплат|оклад|доход|вилк|оплат|ставк|з\/п|(?<![а-яё])зп(?![а-яё])/i.test(s); if (/за (проект|задач|штук|ролик|карточк)|в (час|день|смену)|\/\s?(час|ч(?![а-яё]))/i.test(s) && !/в месяц|\/\s?мес/i.test(s)) continue; let m, r;
    if ((m = s.match(new RegExp(`(?:от\\s*)?${N}${K}${C}\\s*(?:-|до)\\s*${N}${K}${C}`, 'i'))) && (r = mk(m[1], m[2], m[4], m[5], m[6] ?? m[3], near))) return r;
    if ((m = s.match(new RegExp(`от\\s*${N}${K}${C}`, 'i'))) && (r = mk(m[1], m[2], null, null, m[3], near))) return r;
    if ((m = s.match(new RegExp(`до\\s*${N}${K}${C}`, 'i'))) && (r = mk(null, null, m[1], m[2], m[3], near))) return r;
    if ((m = s.match(new RegExp(`${N}${K}${C}`, 'i'))) && (r = mk(m[1], m[2], m[1], m[2], m[3], near)) && (m[3] || near)) return r; }
  return null;
}
export function parse(text) {
  const t = cl(String(text ?? '')).slice(0, 20000), lines = t.split('\n').map(s => s.trim()).filter(Boolean), pick = re => t.match(re);
  const title = (lines.find(l => /^(вакансия|должность)\s*[:-]/i.test(l))?.replace(/^\S+\s*[:-]\s*/, '') ?? lines[0] ?? '').replace(/[.!]+$/, '').slice(0, 90);
  const co = pick(/(?:компания|работодатель)\s*[:-]?\s*[«"]([^»"\n]{2,50})[»"]/i) ?? pick(/(?:^|\n)\s*(?:компания|работодатель)\s*[:-]\s*([^\n,.]{2,50})/i) ?? pick(/(?:ООО|АО|ИП)\s*[«"]?([А-ЯЁA-Z][^»"\n,.]{1,40})/) ?? pick(/(?:мы|в)\s*[-,]?\s*[«"]([^»"\n]{2,40})[»"]/i);
  const flags = FLAGS.flatMap(([re, name, tip]) => { const m = t.match(re); return m ? [{ name, tip, quote: m[0].trim() }] : []; });
  const sal = salary(t);
  return { title, company: co?.[1].trim() ?? '', salary: sal, remote: /удал[её]нн|remote|из дома|дистанционн/i.test(t) ? 'удалённо' : /гибрид/i.test(t) ? 'гибрид' : /офис/i.test(t) ? 'офис' : null, part: /частичн[а-яё]+ занятост|парт[- ]?тайм|part[- ]time|подработ|(?<!\d)[2-5]\s?час[а-яё]* в день/i.test(t), test: /тестов[а-яё]+ задани|тестовое/i.test(t), skills: Object.entries(SKILLS).filter(([, re]) => re.test(t)).map(([k]) => k), contact: pick(/(?<![\w.])@[a-z][\w]{4,31}\b/i)?.[0] ?? pick(/[\w.+-]+@[\w-]+\.[\w.]+\w/)?.[0] ?? pick(/https?:\/\/[^\s)]+/)?.[0] ?? '', flags };
}
export const money = s => { if (!s) return 'не указана'; const c = { RUB: '₽', USD: '$', EUR: '€' }[s.cur], f = n => n.toLocaleString('ru-RU').replace(/\u202f/g, '\u00a0'); return (s.from && s.to ? s.from === s.to ? f(s.from) : `${f(s.from)}–${f(s.to)}` : s.from ? `от ${f(s.from)}` : `до ${f(s.to)}`) + '\u00a0' + c + (s.net === true ? ' на руки' : s.net === false ? ' до налогов' : ''); };
