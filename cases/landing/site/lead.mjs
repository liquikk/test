// Проверка формы. Телефон приводится к виду +7XXXXXXXXXX, пустое поле-ловушка отсекает роботов
export function phone(s) { const d = String(s ?? '').replace(/\D/g, ''); return d.length === 11 && /^[78]/.test(d) ? '+7' + d.slice(1) : d.length === 10 && d[0] === '9' ? '+7' + d : null; }
export function validate(f) {
  const errors = {}, name = String(f.name ?? '').trim().slice(0, 60), tel = phone(f.phone);
  if (name.length < 2) errors.name = 'Напишите, как к вам обращаться'; if (!tel) errors.phone = 'Проверьте номер: нужно 10 цифр после +7'; if (!f.consent) errors.consent = 'Без согласия мы не можем сохранить номер';
  return { errors, ok: !Object.keys(errors).length, robot: !!f.website, lead: { name, phone: tel } };
}
