"""Собирает учебную базу клиентов с известными двойниками: python3 make_data.py [зерно] [людей] [папка]

Люди вымышлены, телефоны взяты из кода 803, которого у мобильных операторов нет.
Правильные ответы лежат отдельно в truth.csv, программа чистки их не видит."""
import csv
import random
import sys
from datetime import date, timedelta
from pathlib import Path

F = "Анна Мария Елена Ольга Наталья Екатерина Татьяна Ирина Светлана Юлия Дарья Ксения Алина Полина Виктория Марина Людмила Вера Софья Алёна".split()
M = "Александр Сергей Дмитрий Алексей Андрей Михаил Иван Евгений Николай Павел Владимир Артём Константин Виктор Олег Игорь Юрий Роман Фёдор Пётр".split()
SUR = "Иванов Смирнов Кузнецов Попов Соколов Лебедев Козлов Новиков Морозов Волков Соловьёв Васильев Зайцев Павлов Семёнов Голубев Виноградов Богданов Воробьёв Фёдоров Михайлов Беляев Тарасов Белов Комаров Орлов Киселёв Макаров Андреев Ковалёв Ильин Гусев Титов Кузьмин Кудрявцев Баранов Куликов Алексеев Степанов Яковлев Сорокин Сергеев Романов Захаров Борисов Королёв Герасимов Пономарёв Григорьев Лазарев Медведев Ершов Никитин Соболев Рябов Поляков Цветков Данилов Жуков Фролов Журавлёв Николаев Крылов Максимов Сидоров Осипов Белоусов Федотов Дорофеев Егоров Матвеев Бобров Дмитриев Калинин Анисимов Петухов Антонов Тимофеев Никифоров Веселов Филиппов Марков Большаков Суханов Миронов Ширяев Александров Коновалов Шестаков Казаков Ефимов Денисов Громов Фомин Давыдов Мельников Щербаков Блинов Колесников Карпов Афанасьев Власов Маслов Исаков Тихонов Аксёнов Гаврилов Родионов Котов Горбунов Кудряшов Быков Зуев Третьяков Савельев Панов Рыбаков Суворов Абрамов Воронов Мухин Архипов Трофимов Мартынов Емельянов Горшков Чернов Овчинников Селезнёв Панфилов Копылов Михеев Галкин Назаров Лобанов Лукин Беляков Потапов Некрасов Хохлов Жданов Наумов Шилов Воронцов Ермаков Дроздов Игнатьев Савин Логинов Сафонов Капустин Кириллов Моисеев Елисеев Кошелев Костин Горбачёв Орехов Ефремов Исаев Евдокимов Калашников Кабанов Носков Юдин Кулагин Лапин Прохоров Нестеров Харитонов Агафонов Муравьёв Ларионов Федосеев Зимин Пахомов Шубин Игнатов Филатов Крюков Рогов Кулаков Терентьев Молчанов Владимиров Артемьев Гурьев Зиновьев Гришин Кононов Дементьев Ситников Симонов Мишин Фадеев Комиссаров Мамонтов Носов Гуляев Шаров Устинов Вишняков Евсеев Лаврентьев Брагин Константинов Корнилов Авдеев Зыков Бирюков Шарапов Никонов Щукин Дьячков Одинцов Сазонов Якушев Красильников Гордеев Самойлов Князев Беспалов Уваров Шашков Бобылёв Доронин Белозёров Рожков Самсонов Мясников Лихачёв Буров Сысоев Фомичёв Русаков Стрелков Гущин Тетерин Колобов Субботин Фокин Блохин Селиверстов Пестов Кондратьев Силин Меркушев Лыткин Туров".split()
PAT = "Александр Сергее Дмитрие Алексее Андрее Михайло Ивано Евгенье Николае Павло Викторо Олего Игоре Юрье Романо".split()
CITY = "Москва Санкт-Петербург Казань Екатеринбург Новосибирск Самара Пермь Тверь Калуга Ярославль".split()
SHORT = {"Анна": "Аня", "Мария": "Маша", "Елена": "Лена", "Ольга": "Оля", "Наталья": "Наташа", "Екатерина": "Катя", "Татьяна": "Таня", "Ирина": "Ира", "Светлана": "Света", "Юлия": "Юля", "Дарья": "Даша", "Ксения": "Ксюша", "Полина": "Поля", "Виктория": "Вика", "Александр": "Саша", "Сергей": "Серёжа", "Дмитрий": "Дима", "Алексей": "Лёша", "Михаил": "Миша", "Иван": "Ваня", "Евгений": "Женя", "Николай": "Коля", "Павел": "Паша", "Владимир": "Вова", "Константин": "Костя", "Роман": "Рома", "Пётр": "Петя", "Софья": "Соня", "Людмила": "Люда"}
TR = dict(zip("абвгдеёжзийклмнопрстуфхцчшщъыьэюя", "a b v g d e e zh z i y k l m n o p r s t u f kh ts ch sh shch _ y _ e yu ya".split()))
MAIL = ["mail.ru", "yandex.ru", "gmail.com", "bk.ru", "inbox.ru"]


def lat(s):
    return "".join(TR.get(c, c) for c in s.lower()).replace("_", "")


def fem(s):
    return s + "а"


class Maker:
    def __init__(self, seed, people):
        self.r = random.Random(seed)
        self.rows, self.truth, self.used, self.n, self.people = [], [], set(), 0, people

    def phone(self):
        while True:
            p = f"7803{self.r.randrange(10 ** 7):07d}"
            if p not in self.used:
                self.used.add(p)
                return p

    def person(self, surname=None, phone=None, city=None, email=True):
        r, self.n = self.r, self.n + 1
        woman = r.random() < .68
        first, base = r.choice(F if woman else M), surname or r.choice(SUR)
        last = fem(base) if woman else base
        pat = r.choice(PAT)
        stem = pat[:-1] if pat.endswith("о") else pat
        pat = (stem + ("овна" if woman else "ович")) if stem[-1] not in "еь" else (stem[:-1] + ("ь" if stem[-1] == "ь" else "е") + ("вна" if woman else "вич"))
        user = r.choice([lat(last) + "." + lat(first)[:1], lat(first) + lat(last)[:4] + str(r.randrange(10, 99)), lat(last) + str(r.randrange(1970, 2005))]) + str(self.n)
        return dict(id=self.n, first=first, last=last, pat=pat, base=base, woman=woman, city=city or r.choice(CITY), phone=phone or self.phone(), phone2=self.phone() if r.random() < .06 else "", email=f"{user}@{r.choice(MAIL)}" if email and r.random() < .8 else "")

    def fmt_phone(self, p, sloppy):
        r, d = self.r, p[1:]
        forms = [f"+7 {d[:3]} {d[3:6]}-{d[6:8]}-{d[8:]}", f"8{d}", f"8 ({d[:3]}) {d[3:6]} {d[6:8]} {d[8:]}", f"+7{d}", d, f"7-{d[:3]}-{d[3:6]}-{d[6:]}"]
        return r.choice(forms if sloppy else forms[:1])

    def fmt_name(self, p, source):
        r, first, last = self.r, p["first"], p["last"]
        if source == "сайт":
            return r.choice([f"{first} {last}", f"{last} {first}", first, f"{last} {first} {p['pat']}"])
        if source == "telegram":
            nick = SHORT.get(first, first)
            return r.choice([nick, f"{nick} {last}", f"{first} {last}", f"{lat(first).title()} {lat(last).title()}", first.lower()])
        s = r.choice([f"{last} {first} {p['pat']}", f"{last} {first}", f"{last.upper()} {first.upper()}", f"{first} {last}"])
        if r.random() < .12:
            s = s.replace("а", "a", 1)  # латинская буква внутри русского слова
        if r.random() < .15:
            s = s.replace("ё", "е")
        if r.random() < .08 and len(last) > 6:
            k = r.randrange(2, len(last) - 2)
            s = s.replace(last, last[:k] + last[k + 1:])
        return s

    def row(self, p, source=None, **over):
        r = self.r
        source = source or r.choices(["сайт", "telegram", "тетрадь"], [5, 3, 3])[0]
        sloppy = source != "сайт"
        phone = self.fmt_phone(p["phone"], sloppy)
        if p["phone2"] and r.random() < .5:
            phone = phone + ", " + self.fmt_phone(p["phone2"], sloppy) if r.random() < .5 else self.fmt_phone(p["phone2"], sloppy)
        email = p["email"]
        if email and source == "тетрадь" and r.random() < .2:
            email = email.replace(".ru", ".ry").replace(".com", ".con")
        if email and r.random() < .2:
            email = email.title() if r.random() < .5 else " " + email
        if source == "telegram" and r.random() < .7:
            email = ""
        if source == "тетрадь" and r.random() < .5:
            email = r.choice(["", "нет", "-"])
        if email.strip() and r.random() < .12:
            phone = ""
        d = date(2024, 1, 10) + timedelta(days=r.randrange(1060))
        rec = {"Имя": self.fmt_name(p, source), "Телефон": phone, "Почта": email, "Город": p["city"] if r.random() < .75 else "", "Источник": source, "Дата": d.strftime("%d.%m.%Y") if source == "тетрадь" else d.isoformat(), "Заказов на сумму": r.choice(["", "0", "2490", "2 490", "4980,00", "2490 ₽", "6 470"]), "Комментарий": r.choices(["", "Постоянный", "Не писать, просит не беспокоить", "Подарок сыну", "Звонить после 18"], [70, 8, 4, 9, 9])[0]}
        rec.update(over)
        self.rows.append(rec)
        self.truth.append(p["id"])

    def build(self):
        r = self.r
        for _ in range(self.people):
            p = self.person()
            for _ in range(r.choices([1, 2, 3, 4], [58, 27, 11, 4])[0]):
                self.row(p)
        for _ in range(self.people // 40):  # семья с одним телефоном
            a = self.person()
            b = self.person(surname=a["base"], phone=a["phone"], city=a["city"])
            while b["first"] == a["first"]:
                b = self.person(surname=a["base"], phone=a["phone"], city=a["city"])
            a["phone2"] = b["phone2"] = ""
            for p in (a, b):
                self.row(p, "сайт", Имя=f"{p['first']} {p['last']}")
        for _ in range(self.people // 60):  # полные тёзки в одном городе
            a = self.person()
            b = dict(self.person(city=a["city"]), first=a["first"], last=a["last"], pat=r.choice([a["pat"]]), woman=a["woman"])
            for p in (a, b):
                self.row(p, "сайт", Имя=f"{p['first']} {p['last']}", Город=p["city"])
        for _ in range(self.people // 60):  # новая фамилия, телефон прежний
            a = self.person()
            self.row(a, "сайт", Имя=f"{a['first']} {a['last']}")
            nb = r.choice(SUR)
            self.row(a, "сайт", Имя=f"{a['first']} {fem(nb) if a['woman'] else nb}", Почта="")
        for _ in range(9):  # в тетради вместо телефона клиента записан телефон магазина
            self.row(self.person(email=False), "тетрадь", Телефон="8 803 000-00-01")
        for _ in range(6):
            self.row(self.person(), "тетрадь", Телефон=r.choice(["803", "000000", "уточнить", "+7 803 12"]))
        order = list(range(len(self.rows)))
        r.shuffle(order)
        return [{"№": i + 1, **self.rows[k]} for i, k in enumerate(order)], [self.truth[k] for k in order]


def save(seed, people, folder):
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    rows, truth = Maker(seed, people).build()
    with open(folder / "clients.csv", "w", encoding="cp1251", errors="replace", newline="") as f:
        w = csv.DictWriter(f, rows[0].keys(), delimiter=";")
        w.writeheader()
        w.writerows(rows)
    with open(folder / "truth.csv", "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(["№", "человек"])
        w.writerows((r["№"], t) for r, t in zip(rows, truth))
    return rows, truth


if __name__ == "__main__":
    a = sys.argv[1:] + ["7", "900", str(Path(__file__).parent / "data")][len(sys.argv) - 1:]
    rows, truth = save(int(a[0]), int(a[1]), a[2])
    print(f"строк {len(rows)}, людей {len(set(truth))}")
