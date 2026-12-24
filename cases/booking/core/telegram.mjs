// Проверка, что запрос пришёл из Telegram от настоящего пользователя.
// Правило из документации Mini Apps: ключ = HMAC(токен бота, "WebAppData"), подпись = HMAC(строки полей, ключ)
import { createHmac, timingSafeEqual } from 'node:crypto';
export const sign = (fields, token) => createHmac('sha256', createHmac('sha256', 'WebAppData').update(token).digest()).update(Object.entries(fields).filter(([k]) => k !== 'hash').map(([k, v]) => `${k}=${v}`).sort().join('\n')).digest('hex');
/** Возвращает { id, name } или null. Старше суток не принимаем: перехваченная строка не должна работать вечно */
export function verify(initData, token, now = Date.now(), maxAge = 24 * 3600e3) {
  let f; try { const q = new URLSearchParams(String(initData ?? '')); if ([...q.keys()].length !== new Set(q.keys()).size) return null; f = Object.fromEntries(q); } catch { return null; }
  if (!token || !/^[0-9a-f]{64}$/.test(f.hash ?? '')) return null; if (!timingSafeEqual(Buffer.from(sign(f, token), 'hex'), Buffer.from(f.hash, 'hex'))) return null; const age = now - Number(f.auth_date) * 1000; if (!(age >= -300e3 && age <= maxAge)) return null;
  try { const u = JSON.parse(f.user); return Number.isSafeInteger(u.id) ? { id: 'tg' + u.id, chat: u.id, name: String(u.first_name ?? 'Гость').slice(0, 60) } : null; } catch { return null; }
}
