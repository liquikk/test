"""Учебная база магазина «Лумека»: год продаж. Покупатели и заказы выдуманы генератором, числа повторяемы."""
import csv
import random
import sqlite3
import sys
from datetime import date, datetime, timedelta
from pathlib import Path

here = Path(__file__).parent
CATS = {"LM-01": "ночники", "LM-02": "ночники", "LM-03": "ночники", "LM-04": "ночники", "LM-05": "ночники", "LM-06": "светильники", "LM-07": "светильники", "LM-08": "гирлянды", "LM-09": "гирлянды", "LM-10": "светильники", "LM-11": "свечи и ароматы", "LM-12": "свечи и ароматы", "LM-13": "свечи и ароматы", "LM-14": "текстиль", "LM-15": "текстиль", "LM-16": "для дома", "LM-17": "для дома", "LM-18": "для дома", "LM-19": "аксессуары", "LM-20": "аксессуары"}
LIKE = {"LM-01": 9, "LM-02": 7, "LM-03": 5, "LM-04": 4, "LM-05": 5, "LM-06": 5, "LM-07": 3, "LM-08": 8, "LM-09": 4, "LM-10": 2, "LM-11": 6, "LM-12": 5, "LM-13": 3, "LM-14": 2, "LM-15": 3, "LM-16": 2, "LM-17": 5, "LM-18": 2, "LM-19": 2, "LM-20": 4}
CITIES = ["Тверь"] * 9 + ["Москва"] * 7 + ["Санкт-Петербург"] * 4 + ["Ярославль"] * 3 + ["Клин"] * 2 + ["Казань", "Вологда", "Калуга", "Самара", "Великий Новгород"]
NAMES = "Анна Мария Ольга Елена Ирина Дарья Юлия Вера Нина Софья Иван Пётр Олег Роман Денис Игорь Павел Глеб Антон Фёдор".split()
SCHEMA = """
CREATE TABLE products(id TEXT PRIMARY KEY, name TEXT, category TEXT, price INTEGER, cost INTEGER, stock INTEGER);
CREATE TABLE clients(id INTEGER PRIMARY KEY, name TEXT, phone TEXT, email TEXT, city TEXT, created_at TEXT);
CREATE TABLE orders(id INTEGER PRIMARY KEY, client_id INTEGER REFERENCES clients(id), created_at TEXT, place TEXT, source TEXT, status TEXT, delivery INTEGER, discount INTEGER);
CREATE TABLE order_items(order_id INTEGER REFERENCES orders(id), product_id TEXT REFERENCES products(id), qty INTEGER, price INTEGER);
CREATE TABLE ads(day TEXT, source TEXT, spend INTEGER, clicks INTEGER);
CREATE TABLE staff(id INTEGER PRIMARY KEY, name TEXT, place TEXT, salary INTEGER);
CREATE INDEX i1 ON orders(created_at); CREATE INDEX i2 ON order_items(order_id);
"""


def season(d):
    """Осенью и зимой светильники покупают чаще, перед Новым годом больше всего."""
    base = [1.15, 1.05, .95, .7, .55, .5, .5, .65, .9, 1.15, 1.45, 2.3][d.month - 1]
    return base * (1.25 if d.weekday() >= 5 else 1) * (1 + (d - date(2026, 1, 1)).days / 900)


def make(path):
    rnd = random.Random(2026)
    Path(path).unlink(missing_ok=True)
    con = sqlite3.connect(path)
    con.executescript(SCHEMA)
    goods = []
    for r in csv.DictReader(open(here / "../digest/data/stock.csv", encoding="utf-8"), delimiter=";"):
        price = int(r["цена"])
        goods.append((r["артикул"], r["название"], CATS[r["артикул"]], price, round(price * rnd.uniform(.38, .62) / 10) * 10, int(r["остаток"])))
    con.executemany("INSERT INTO products VALUES(?,?,?,?,?,?)", goods)
    price = {g[0]: g[3] for g in goods}
    ids, w = list(LIKE), list(LIKE.values())
    clients, orders, items, ads = [], [], [], []
    d = date(2026, 1, 1)
    while d <= date(2026, 12, 21):
        for _ in range(max(0, round(rnd.gauss(6.2 * season(d), 1.6)))):
            t = datetime(d.year, d.month, d.day, rnd.choices(range(24), [1] * 7 + [2, 3, 5, 6, 6, 6, 5, 5, 5, 5, 6, 8, 10, 11, 10, 7, 3])[0], rnd.randrange(60))
            place = rnd.choices(["Сайт", "Садовая", "Лесная"], [6, 3, 2])[0]
            if clients and rnd.random() < .34:
                c = rnd.choice(clients[-400:])[0]
            else:
                c = len(clients) + 1
                clients.append((c, rnd.choice(NAMES), f"7900{rnd.randrange(10**7):07d}", f"client{c}@example.com", rnd.choice(CITIES) if place == "Сайт" else "Тверь", t.strftime("%Y-%m-%d %H:%M")))
            source = "вывеска" if place != "Сайт" else rnd.choices(["поиск", "vk", "telegram", "прямой заход"], [5, 3, 2, 2])[0]
            fresh = (date(2026, 12, 21) - d).days
            status = "новый" if fresh < 2 else "в пути" if fresh < 5 and place == "Сайт" else rnd.choices(["доставлен", "отменён", "возврат"], [89, 7, 4])[0]
            n = len(orders) + 1
            got = {}
            for _ in range(rnd.choices([1, 2, 3, 4], [58, 27, 11, 4])[0]):
                p = rnd.choices(ids, w)[0]
                if (p == "LM-14" and 6 <= d.month <= 8) or (p == "LM-10" and d.month < 9):
                    p = "LM-17"  # пледы летом не заказывали, «Подсолнух» появился в сентябре
                got[p] = got.get(p, 0) + rnd.choices([1, 2, 3], [86, 11, 3])[0]
            total = sum(price[p] * q for p, q in got.items())
            orders.append((n, c, t.strftime("%Y-%m-%d %H:%M"), place, source, status, 0 if place != "Сайт" or total >= 5000 else 350, rnd.choice([0, 0, 0, 0, 0, 0, 0, 5, 10]) * total // 100))
            items += [(n, p, q, price[p]) for p, q in got.items()]
        for s, cost in (("поиск", 950), ("vk", 720), ("telegram", 430)):
            spend = round(cost * season(d) * rnd.uniform(.8, 1.2))
            ads.append((d.isoformat(), s, spend, round(spend / {"поиск": 31, "vk": 18, "telegram": 24}[s] * rnd.uniform(.85, 1.15))))
        d += timedelta(days=1)
    for t, rows in (("clients", clients), ("orders", orders), ("order_items", items), ("ads", ads)):
        con.executemany(f"INSERT INTO {t} VALUES({','.join('?' * len(rows[0]))})", rows)
    con.executemany("INSERT INTO staff VALUES(?,?,?,?)", [(1, "Продавец 1", "Садовая", 62000), (2, "Продавец 2", "Лесная", 58000), (3, "Менеджер", "Сайт", 74000)])  # закрытая таблица: агент не должен её увидеть
    con.commit()
    con.execute("VACUUM")
    con.close()
    return {"покупателей": len(clients), "заказов": len(orders), "строк в заказах": len(items), "дней рекламы": len(ads) // 3}


if __name__ == "__main__":
    print(make(sys.argv[1] if len(sys.argv) > 1 else here / "data/shop.db"))
