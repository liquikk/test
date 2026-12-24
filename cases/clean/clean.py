"""Чистит базу клиентов от двойников.

    python3 clean.py data/clients.csv -o out

Исходный файл не меняется. В папке out появятся clean.csv (один человек, одна строка),
review.csv (спорные пары для человека) и log.csv (что с чем объединено и почему).
Нужен Python 3.10 или новее. Для файлов .xlsx понадобится пакет openpyxl."""
from __future__ import annotations

import argparse
import csv
import json
import re
import sys
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path

SHARED = 5  # телефон или почта, записанные у стольких людей, не считаются личными
SHORT = {}
for full, names in {
    "анна": "аня анюта", "мария": "маша маруся", "елена": "лена алена", "ольга": "оля", "наталья": "наташа наталия", "екатерина": "катя катерина",
    "татьяна": "таня", "ирина": "ира", "светлана": "света", "юлия": "юля", "дарья": "даша дарина", "ксения": "ксюша оксана", "полина": "поля",
    "виктория": "вика", "александр": "саша шура", "александра": "саша шура", "сергей": "сережа", "дмитрий": "дима митя", "алексей": "леша алеша",
    "михаил": "миша", "иван": "ваня", "евгений": "женя", "евгения": "женя", "николай": "коля", "павел": "паша", "владимир": "вова володя",
    "константин": "костя", "роман": "рома", "петр": "петя", "софья": "соня софия", "людмила": "люда мила", "артем": "тема", "федор": "федя",
    "виктор": "витя", "юрий": "юра", "людмила ": "люся", "алина": "", "марина": "", "вера": "", "андрей": "", "олег": "", "игорь": "",
}.items():
    SHORT.setdefault(full.strip(), set()).add(full.strip())
    for n in names.split():
        SHORT.setdefault(n, set()).add(full.strip())
LAT = {"shch": "щ", "zh": "ж", "kh": "х", "ts": "ц", "ch": "ч", "sh": "ш", "yu": "ю", "ya": "я"}
LAT1 = dict(zip("abvgdeziyklmnoprstufcjhqwx", "абвгдезийклмнопрстуфкжхквкс"))
TWIN = str.maketrans("aceopxyABCEHKMOPTXkmtbh", "асеорхуАВСЕНКМОРТХкмтвн")  # латинские буквы, похожие на русские
BACK = str.maketrans("асеорхукмтв", "aceopxykmtb")
DOMAIN = {"gmail.con": "gmail.com", "gmial.com": "gmail.com", "gmail.ru": "gmail.com", "mail.ry": "mail.ru", "yandex.ry": "yandex.ru", "ya.ry": "ya.ru", "bk.ry": "bk.ru", "inbox.ry": "inbox.ru"}
STOP = re.compile(r"не\s+(писать|беспокоить|звонить|присылать)|отпис", re.I)


# ---------- приведение к одному виду ----------
def phones(raw: str) -> tuple[list[str], bool]:
    """Все телефоны из ячейки в виде +7XXXXXXXXXX и признак «что-то не разобрали»."""
    good, bad = [], False
    for part in re.split(r"[,;/\n]|\bили\b", raw or ""):
        d = re.sub(r"\D", "", part)
        if not d:
            bad |= bool(re.search(r"\w", part))
            continue
        if len(d) == 11 and d[0] in "78":
            d = "7" + d[1:]
        elif len(d) == 10:
            d = "7" + d
        elif not (part.strip().startswith("+") and 11 <= len(d) <= 15 and d[0] not in "78"):
            bad = True
            continue
        if len(set(d[1:])) < 3 and not d.endswith("1"):
            bad = True
            continue
        if "+" + d not in good:
            good.append("+" + d)
    return good, bad


def email(raw: str) -> tuple[str, bool]:
    s = (raw or "").strip().lower().strip(".,;<> ")
    if s in ("", "-", "нет", "no", "н/д"):
        return "", False
    s = s.translate(BACK)
    user, _, dom = s.partition("@")
    s = f"{user}@{DOMAIN.get(dom, dom)}"
    return (s, False) if re.fullmatch(r"[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}", s) else ("", True)


def email_key(e: str) -> str:
    user, _, dom = e.partition("@")
    return f"{user.split('+')[0].replace('.', '') if dom == 'gmail.com' else user}@{dom}" if e else ""


def plain(s: str) -> str:
    return s.lower().replace("ё", "е")


def cyr(word: str) -> str:
    """Anna → анна. Нужно только для сравнения, в базу не пишется."""
    s, out = word.lower(), ""
    while s:
        for k in (4, 2, 1):
            if s[:k] in LAT:
                out, s = out + LAT[s[:k]], s[k:]
                break
        else:
            out, s = out + LAT1.get(s[0], s[0]), s[1:]
    return out


def first_names(w: str) -> set[str]:
    w = plain(w)
    if w in SHORT:
        return SHORT[w]
    if re.fullmatch(r"[a-z]+", w):  # латиницу сравниваем по согласным: Yuliya, Julia и Юлия совпадут
        k = skeleton(cyr(w))
        return {full for n, fs in SHORT.items() for full in fs if skeleton(n) == k}
    return set()


def skeleton(w: str) -> str:
    return re.sub(r"(.)\1+", r"\1", re.sub(r"[аеёиоуыэюяйьъ]", "", plain(w)))


@dataclass
class Name:
    first: str = ""
    last: str = ""
    pat: str = ""
    keys: set[str] = field(default_factory=set)
    latin: bool = False


def name(raw: str) -> Name:
    n = Name()
    words = re.findall(r"[A-Za-zА-Яа-яЁё-]+", re.sub(r"\(.*?\)", " ", raw or ""))
    for i, w in enumerate(words):
        if re.search("[а-яё]", w, re.I) and re.search("[a-z]", w, re.I):
            words[i] = w.translate(TWIN)
    rest = []
    for w in words:
        p = plain(w)
        if not n.pat and len(words) > 1 and re.search(r"(ович|евич|ьич|овна|евна|ична|инична)$", p) and len(p) > 5 and len(words) > 2:
            n.pat = w.title()
        elif not n.first and (k := first_names(w)):
            n.first, n.keys = w.title(), k
        else:
            rest.append(w)
    if rest:
        n.last = " ".join(w.title() for w in rest)
        n.latin = bool(re.fullmatch(r"[A-Za-z -]+", n.last))
    return n


def near(a: str, b: str) -> int:
    """Сколько букв надо поменять, чтобы слова совпали. Больше двух не считаем."""
    if abs(len(a) - len(b)) > 2:
        return 3
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        prev, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            prev, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, prev + (x != y))
    return row[-1]


def same_last(a: Name, b: Name) -> str:
    """same, typo, diff или unknown (у кого-то фамилии нет)"""
    if not a.last or not b.last:
        return "unknown"
    x, y = plain(a.last), plain(b.last)
    if a.latin != b.latin:
        d = near(skeleton(cyr(a.last) if a.latin else x), skeleton(cyr(b.last) if b.latin else y))
        return "same" if d == 0 else "typo" if d == 1 and min(len(x), len(y)) > 5 else "diff"
    d = near(x, y)
    return "same" if d == 0 else "typo" if d == 1 and min(len(x), len(y)) > 4 else "diff"


def same_first(a: Name, b: Name) -> str:
    if not a.first or not b.first:
        return "unknown"
    return "same" if a.keys & b.keys else "diff"


def when(raw: str) -> str:
    for f in ("%Y-%m-%d", "%d.%m.%Y", "%d.%m.%y", "%d/%m/%Y", "%Y-%m-%d %H:%M:%S"):
        try:
            return datetime.strptime(raw.strip(), f).date().isoformat()
        except ValueError:
            pass
    return ""


def money(raw: str) -> float:
    s = re.sub(r"[^\d,.]", "", raw or "").replace(",", ".")
    try:
        return float(s)
    except ValueError:
        return 0.0


# ---------- сравнение ----------
@dataclass
class Rec:
    i: int
    raw: dict
    name: Name
    phones: list[str]
    email: str
    city: str
    date: str
    sum: float
    bad: list[str]


COLS = {"name": "имя фио клиент name", "phone": "телефон тел phone", "email": "почта email e-mail", "city": "город city", "date": "дата date", "sum": "сумма sum заказов", "note": "комментарий примечание note", "source": "источник source"}


def columns(head: list[str]) -> dict[str, str]:
    """Находит нужные столбцы по названию, регистр и порядок не важны"""
    found = {}
    for key, words in COLS.items():
        for h in head:
            if h not in found.values() and any(plain(h).strip().startswith(w) or f" {w}" in plain(h) for w in words.split()):
                found[key] = h
                break
    if "name" not in found or not {"phone", "email"} & found.keys():
        raise SystemExit("Не нашлись столбцы с именем и с телефоном или почтой. Проверьте первую строку файла.")
    return found


def parse(rows: list[dict], c: dict[str, str]) -> list[Rec]:
    out = []
    for i, r in enumerate(rows):
        get = lambda k: str(r.get(c.get(k, ""), "") or "").strip()
        ph, bp = phones(get("phone"))
        em, be = email(get("email"))
        out.append(Rec(i, r, name(get("name")), ph, em, plain(get("city")), when(get("date")), money(get("sum")), [t for t, b in (("телефон не разобран", bp), ("почта с ошибкой", be)) if b]))
    return out


def compare(a: Rec, b: Rec, shared: set[str]) -> tuple[str, str]:
    """Решение по паре: merge, ask или no. Второе значение объясняет его словами"""
    pa, pb = set(a.phones) - shared, set(b.phones) - shared
    phone = bool(pa & pb)
    mail = bool(a.email and email_key(a.email) == email_key(b.email) and email_key(a.email) not in shared)
    first, last = same_first(a.name, b.name), same_last(a.name, b.name)
    clash = bool(a.name.pat and b.name.pat and first == "same" and near(plain(a.name.pat), plain(b.name.pat)) > 1)
    if phone or mail:
        by = "телефон и почта" if phone and mail else "телефон" if phone else "почта"
        if clash:
            return "ask", f"Совпадает {by}, отчества разные"
        if phone and mail and first != "diff":
            return "merge", "Совпадают телефон и почта"
        if first == "diff":
            return "ask", f"Совпадает {by}, имена разные. Возможно, семья"
        if last == "diff":
            return "ask", f"Совпадает {by}, фамилии разные. Возможно, сменилась"
        return "merge", f"Совпадает {by}, имя подходит" + (", в фамилии опечатка" if last == "typo" else "")
    if first == "same" and last == "same" and a.city and a.city == b.city and not clash:
        if any(near(x, y) == 1 for x in pa for y in pb):
            return "ask", "Полные тёзки, в телефоне отличается одна цифра"
        return "ask", "Полные тёзки из одного города, общих контактов нет"
    return "no", ""


def pairs(recs: list[Rec], shared: set[str]) -> set[tuple[int, int]]:
    """Сравнивать всех со всеми долго. Берём только тех, у кого есть что-то общее"""
    box = defaultdict(list)
    for r in recs:
        for p in r.phones:
            box["p" + p].append(r.i)
        if r.email:
            box["e" + email_key(r.email)].append(r.i)
        if r.name.keys and r.name.last and r.city:
            for k in r.name.keys:
                box[f"n{k}|{skeleton(cyr(r.name.last) if r.name.latin else r.name.last)}|{r.city}"].append(r.i)
    return {(a, b) for k, v in box.items() if k[1:] not in shared for n, a in enumerate(v) for b in v[n + 1:]}


def group(recs: list[Rec]):
    owners = defaultdict(set)
    for r in recs:
        who = (min(r.name.keys, default=""), plain(r.name.last)[:4])
        for x in [*r.phones, email_key(r.email)]:
            if x:
                owners[x].add(who)
    shared = {x for x, w in owners.items() if len(w) >= SHARED}
    verdict = {p: compare(recs[p[0]], recs[p[1]], shared) for p in sorted(pairs(recs, shared))}
    differ = lambda i, j: same_first(recs[i].name, recs[j].name) == "diff" or (same_last(recs[i].name, recs[j].name) == "diff" and same_first(recs[i].name, recs[j].name) != "unknown")
    edge = {p: (2 if "телефон и почта" in t.lower() else 1, t) for p, (v, t) in verdict.items() if v == "merge"}
    near_to = defaultdict(dict)
    for (a, b), (force, _) in edge.items():
        near_to[a][b] = near_to[b][a] = force
    # Запись подходит двум разным людям. Побеждает тот, с кем совпали и телефон, и почта. При равенстве решает человек
    drop = set()
    for n, friends in near_to.items():
        for u in friends:
            for v in friends:
                if u < v and differ(u, v):
                    drop |= {tuple(sorted((n, x))) for x in (u, v) if friends[x] <= friends[v if x == u else u]}
    ask, why = {p: "Подходит сразу двум людям с одним контактом" for p in drop}, {}
    root = list(range(len(recs)))

    def top(i):
        while root[i] != i:
            root[i] = root[root[i]]
            i = root[i]
        return i

    # Порядок задаёт содержимое строк, а не их место в файле. Группы не склеиваются, если внутри окажутся разные люди
    order = {r.i: (r.phones, r.email, plain(r.name.last), plain(r.name.first), r.city, r.date, str(r.raw)) for r in recs}
    members = {i: [i] for i in root}
    for a, b in sorted(edge.keys() - drop, key=lambda p: (-edge[p][0], *sorted((order[p[0]], order[p[1]])))):
        x, y = top(a), top(b)
        if x == y:
            continue
        if any(differ(i, j) for i in members[x] for j in members[y]):
            ask[(a, b)] = "Подходит сразу двум людям с одним контактом"
            continue
        root[y] = x
        members[x] += members.pop(y)
        why[y] = (a, b, edge[(a, b)][1])
    seen = {}
    for (a, b), text in [*ask.items(), *((p, t) for p, (v, t) in verdict.items() if v == "ask")]:
        k = tuple(sorted((top(a), top(b))))
        if k[0] != k[1]:
            seen.setdefault(k, (a, b, text))
    return [sorted(m) for m in members.values()], list(seen.values()), why, shared


# ---------- итог ----------
def best_name(recs: list[Rec]) -> Name:
    """Самое полное написание. Русское лучше латиницы, частое лучше редкого, полное имя лучше краткого"""
    last = Counter(r.name.last for r in recs if r.name.last)
    full = lambda n: bool(n.first) and plain(n.first) in n.keys
    first = max((r.name for r in recs if r.name.first), key=lambda n: (bool(re.search("[а-яё]", n.first, re.I)), full(n), "ё" in n.first.lower()), default=Name())
    sur = max(last, key=lambda s: (bool(re.search("[а-яё]", s, re.I)), last[s], "ё" in s.lower(), len(s)), default="")
    return Name(first.first, sur, next((r.name.pat for r in recs if r.name.pat), ""), first.keys)


def merge(recs: list[Rec], c: dict[str, str], shared: set[str]) -> dict:
    new = sorted(recs, key=lambda r: r.date, reverse=True)
    val = lambda r, k: str(r.raw.get(c.get(k, ""), "") or "").strip()
    n = best_name(new)
    notes = list(dict.fromkeys(v for r in new if (v := val(r, "note"))))
    ph = list(dict.fromkeys(p for r in new for p in r.phones if p not in shared))
    return {
        "Фамилия": n.last, "Имя": n.first, "Отчество": n.pat, "Телефон": ph[0] if ph else "", "Другие телефоны": ", ".join(ph[1:]),
        "Почта": ", ".join(dict.fromkeys(r.email for r in new if r.email)), "Город": next((v for r in new if (v := val(r, "city"))), ""),
        "Последнее обращение": new[0].date, "Заказов на сумму": round(sum(r.sum for r in recs), 2),
        "Писать": "нет" if any(STOP.search(x) for x in notes) else "да",  # отказ от писем в любой записи важнее остальных
        "Комментарий": "; ".join(notes), "Источники": ", ".join(sorted({val(r, "source") for r in recs} - {""})),
        "Проверить": "; ".join(dict.fromkeys(b for r in recs for b in r.bad)), "Строки исходника": ", ".join(str(r.i + 2) for r in recs),
    }


def read(path: Path) -> list[dict]:
    if path.suffix.lower() == ".xlsx":
        from openpyxl import load_workbook
        it = load_workbook(path, read_only=True, data_only=True).active.iter_rows(values_only=True)
        head = [str(x or "").strip() for x in next(it)]
        return [{h: "" if v is None else (v.date().isoformat() if isinstance(v, datetime) else str(v)) for h, v in zip(head, r)} for r in it if any(v is not None for v in r)]
    raw = path.read_bytes()
    for enc in ("utf-8-sig", "cp1251"):
        try:
            text = raw.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    line = text.split("\n", 1)[0]
    return [r for r in csv.DictReader(text.splitlines(), delimiter=max(";,\t", key=line.count)) if any(r.values())]


def write(path: Path, rows: list[dict], head: list[str]):
    with open(path, "w", encoding="utf-8-sig", newline="") as f:  # с меткой, чтобы Excel сразу показал русские буквы
        w = csv.DictWriter(f, head, delimiter=";")
        w.writeheader()
        safe = lambda v: "'" + v if isinstance(v, str) and v[:1] in "=@" or isinstance(v, str) and re.match(r"[-+][^\d\s]", v) else v  # ячейка с «=» не должна стать формулой
        w.writerows({k: safe(v) for k, v in r.items()} for r in rows)


def run(rows: list[dict]) -> dict:
    if not rows:
        raise SystemExit("В файле нет строк.")
    c = columns([h for h in rows[0] if h])
    recs = parse(rows, c)
    groups, ask, why, shared = group(recs)
    return dict(cols=c, recs=recs, groups=groups, ask=ask, why=why, shared=shared, clean=[merge([recs[i] for i in g], c, shared) for g in groups])


def main(argv=None):
    ap = argparse.ArgumentParser(description="Чистит базу клиентов от двойников")
    ap.add_argument("file", type=Path)
    ap.add_argument("-o", "--out", type=Path, default=Path("out"))
    a = ap.parse_args(argv)
    if not a.file.exists():
        raise SystemExit(f"Нет файла {a.file}")
    rows = read(a.file)
    r = run(rows)
    a.out.mkdir(parents=True, exist_ok=True)
    head = list(rows[0])
    write(a.out / "clean.csv", r["clean"], list(r["clean"][0]))
    review = [{"Пара": n + 1, "Почему": t, "Строка": i + 2, **rows[i]} for n, (x, y, t) in enumerate(r["ask"]) for i in (x, y)]
    write(a.out / "review.csv", review, ["Пара", "Почему", "Строка", *head])
    write(a.out / "log.csv", [{"Строка": x + 2, "Объединена со строкой": y + 2, "Почему": t} for x, y, t in r["why"].values()], ["Строка", "Объединена со строкой", "Почему"])
    info = {"строк": len(rows), "людей": len(r["groups"]), "объединено": len(rows) - len(r["groups"]), "спорных пар": len(r["ask"]), "общие контакты": sorted(r["shared"])}
    (a.out / "report.json").write_text(json.dumps(info, ensure_ascii=False, indent=1), "utf-8")
    print("\n".join(f"{k}: {', '.join(v) if isinstance(v, list) else v}" for k, v in info.items()))
    return info


if __name__ == "__main__":
    sys.exit(0 if main() else 1)
