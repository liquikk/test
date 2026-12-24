"""Календарь. Находит в вопросе период и сам переводит его в даты: модель на этом ошибалась чаще всего."""
import re
from datetime import date, timedelta

MONTHS = ["январ[ьяеюё]м?", "феврал[ьяеюё]м?", "март[аеу]?", "апрел[ьяеюё]м?", "ма[йяею]", "июн[ьяеюё]м?", "июл[ьяеюё]м?", "август[аеу]?", "сентябр[ьяеюё]м?", "октябр[ьяеюё]м?", "ноябр[ьяеюё]м?", "декабр[ьяеюё]м?"]
MONTH = "|".join(f"(?P<m{i}>{m})" for i, m in enumerate(MONTHS, 1))
NUM = {"один": 1, "два": 2, "две": 2, "три": 3, "четыре": 4, "пять": 5, "шесть": 6, "семь": 7, "восемь": 8, "девять": 9, "десять": 10, "четырнадцать": 14, "тридцать": 30}
QUARTER = {"перв": 1, "втор": 2, "трет": 3, "четв": 4, "четыр": 4, "i": 1, "ii": 2, "iii": 3, "iv": 4, "1": 1, "2": 2, "3": 3, "4": 4}
DAY = timedelta(days=1)
FUTURE = re.compile(r"\b(будет|будут|будем|прода(дим|ст|дут)|заработаем|прогноз\w*|ожида\w+|в следующ\w+|завтра)\b")


def month(y, m):
    a = date(y, m, 1)
    return a, (date(y + m // 12, m % 12 + 1, 1) - DAY)


def back(d, n):
    k = d.year * 12 + d.month - 1 - n
    return month(k // 12, k % 12 + 1)


def periods(question, today):
    """[(как сказано, первый день, последний день)]. Пустой список: период не назван."""
    if FUTURE.search(question.lower()):
        return []
    t, q, out = date.fromisoformat(today), " " + question.lower().replace("ё", "е") + " ", []

    def take(pattern, make):
        nonlocal q
        while m := re.search(pattern, q):
            try: got = make(m)
            except ValueError: got = None
            if got: out.append((m[0].strip(" ,.?"), *got))
            q = q[:m.start()] + " # " + q[m.end():]

    def named(m):
        return next(i for i in range(1, 13) if m.group(f"m{i}"))

    def year(m):
        return int(m["y"]) if m["y"] else t.year if named(m) <= t.month else t.year - 1

    Y = r"(?:\s+(?P<y>20\d\d)(?:\s*г(?:од[а-я]*|\.)?)?)?"
    take(rf"с\s+(?P<a>\d\d?)\s*(?:-?го)?\s+(?:по|до)\s+(?P<b>\d\d?)\s*(?:-?е)?\s+(?:{MONTH})\b{Y}", lambda m: (date(year(m), named(m), int(m["a"])), date(year(m), named(m), int(m["b"]))))
    take(rf"(?<!\d)(?P<a>\d\d?)\s+(?:{MONTH})\b{Y}", lambda m: (date(year(m), named(m), int(m["a"])),) * 2)
    take(rf"\b(?:{MONTH})\b{Y}", lambda m: month(year(m), named(m)))
    take(r"\b(?P<q>перв|втор|трет|четв|четыр|iv|iii|ii|i|[1-4])[а-я-]*\s+квартал[а-я]*", lambda m: (month(t.year, QUARTER[m["q"]] * 3 - 2)[0], month(t.year, QUARTER[m["q"]] * 3)[1]))
    take(r"\bпрошл[а-я]+\s+квартал[а-я]*", lambda m: (lambda k: (month(k // 4, k % 4 * 3 + 1)[0], month(k // 4, k % 4 * 3 + 3)[1]))(t.year * 4 + (t.month - 1) // 3 - 1))
    take(r"\b(?:эт[а-я]+|текущ[а-я]+)\s+квартал[а-я]*", lambda m: (month(t.year, (t.month - 1) // 3 * 3 + 1)[0], t))
    take(r"\b(?P<h>перв|втор)[а-я]+\s+полугоди[а-я]*", lambda m: (date(t.year, 1, 1), date(t.year, 6, 30)) if m["h"] == "перв" else (date(t.year, 7, 1), date(t.year, 12, 31)))
    take(r"\bпозавчера\b", lambda m: (t - 2 * DAY,) * 2)
    take(r"\bвчера\w*\b", lambda m: (t - DAY,) * 2)
    take(r"\bсегодня\b(?!шн)", lambda m: (t, t))
    take(r"\bпоследн[а-я]+\s+(?P<n>\d+|[а-я]+)\s+(?:дн[а-я]+|суток)(?:\s+до\s+сегодня[а-я]*)?", lambda m: (lambda n: n and (t - n * DAY, t - DAY))(int(m["n"]) if m["n"].isdigit() else NUM.get(m["n"])))
    take(r"\bпоследн[а-я]+\s+недел[а-я]+", lambda m: (t - 7 * DAY, t - DAY))
    take(r"\bпрошл[а-я]+\s+недел[а-я]+", lambda m: (t - (t.weekday() + 7) * DAY, t - (t.weekday() + 1) * DAY))
    take(r"\b(?:эт[а-я]+|текущ[а-я]+)\s+недел[а-я]+", lambda m: (t - t.weekday() * DAY, t))
    take(r"\bпозапрошл[а-я]+\s+месяц[а-я]*", lambda m: back(t, 2))
    take(r"\bпрошл[а-я]+\s+месяц[а-я]*", lambda m: back(t, 1))
    take(r"\bпоследн[а-я]+\s+месяц[а-я]*", lambda m: (t - 30 * DAY, t - DAY))
    take(r"\b(?:эт[а-я]+|текущ[а-я]+)\s+месяц[а-я]*", lambda m: (t.replace(day=1), t))
    take(r"\b(?:за|в)\s+(?:(?:эт[а-я]+|весь|текущ[а-я]+|целый)\s+)?год(?:у)?\b|\bс начала года\b", lambda m: (date(t.year, 1, 1), t))
    return out


def tell(question, found, today):
    """Подсказка модели. Даты уже посчитаны, остаётся их вписать."""
    y = today[:4]
    if FUTURE.search(question.lower()):
        return "Вопрос о будущем, а в базе только прошлые продажи."
    if not found:
        return f"Период в вопросе не назван: считай за все данные, то есть за {y} год. Уточнять период не нужно."
    return "Период уже посчитан, впиши эти даты и не уточняй их: " + "; ".join(f"«{w}» это date(created_at) = '{a}'" if a == b else f"«{w}» это date(created_at) BETWEEN '{a}' AND '{b}'" for w, a, b in found) + ". Для рекламы вместо date(created_at) столбец day."
