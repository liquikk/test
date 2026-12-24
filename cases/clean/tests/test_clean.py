"""python3 -m unittest discover -s cases/clean/tests -v"""
import csv
import json
import os
import random
import sys
import tempfile
import time
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import clean  # noqa: E402
from check import score  # noqa: E402


def base(*rows):
    head = ["Имя", "Телефон", "Почта", "Город", "Дата", "Заказов на сумму", "Комментарий"]
    return clean.run([dict(zip(head, [*r, *[""] * 7])) for r in rows])


class Clean(unittest.TestCase):
    def test_01(self):
        "Телефон в шести написаниях приводится к одному"
        for s in ("+7 803 111-22-33", "88031112233", "8 (803) 111 22 33", "8031112233", "7-803-111-2233", "8 803 111 22 33 (Анна)"):
            self.assertEqual(clean.phones(s), (["+78031112233"], False), s)

    def test_02(self):
        "Два телефона в одной ячейке сохраняются оба, мусор помечается"
        self.assertEqual(clean.phones("88031112233, +7 803 444-55-66")[0], ["+78031112233", "+78034445566"])
        for s in ("803", "уточнить", "0000000000"):
            self.assertEqual(clean.phones(s), ([], True), s)

    def test_03(self):
        "Почта: опечатка в домене, русская «с» и прочерк"
        self.assertEqual(clean.email(" Anna@Gmail.CON ")[0], "anna@gmail.com")
        self.assertEqual(clean.email("сopy@mail.ry")[0], "copy@mail.ru")
        self.assertEqual(clean.email("нет"), ("", False))
        self.assertEqual(clean.email("anna@mail"), ("", True))

    def test_04(self):
        "Аня, Anna, АННА и «Aнна» с латинской буквой это одно имя"
        for s in ("Аня Петрова", "Anna Petrova", "ПЕТРОВА АННА", "Петрова Aнна Ивановна"):
            n = clean.name(s)
            self.assertIn("анна", n.keys, s)
            self.assertEqual(clean.same_last(n, clean.name("Анна Петрова")), "same", s)

    def test_05(self):
        "Одна и та же покупательница из трёх источников становится одной строкой"
        r = base(["Аня", "88031112233", "", "", "2026-01-01", "2490"], ["ПЕТРОВА АННА", "8031112233", "a@mail.ru", "Казань", "05.02.2026", "4 980,00"], ["Anna Petrova", "", "A@mail.ru", "", "2025-01-01", ""])
        self.assertEqual(len(r["clean"]), 1)
        p = r["clean"][0]
        self.assertEqual((p["Фамилия"], p["Имя"], p["Город"], p["Заказов на сумму"], p["Последнее обращение"]), ("Петрова", "Анна", "Казань", 7470, "2026-02-05"))

    def test_06(self):
        "Мама и сын с одним телефоном не склеиваются, пара уходит человеку"
        r = base(["Ольга Белова", "88031112233"], ["Иван Белов", "88031112233"])
        self.assertEqual((len(r["clean"]), len(r["ask"])), (2, 1))

    def test_07(self):
        "Запись без имени не соединяет двух разных людей"
        r = base(["Ольга Белова", "88031112233", "o@mail.ru"], ["", "88031112233", "i@mail.ru"], ["Иван Белов", "", "i@mail.ru"])
        self.assertEqual((len(r["clean"]), len(r["ask"])), (3, 2))

    def test_08(self):
        "Телефон магазина у пяти клиентов не делает их одним человеком"
        r = base(*[[n, "88030000001"] for n in ("Ольга Белова", "Иван Котов", "Анна Лапина", "Олег Рогов", "Вера Туманова", "Вера")])
        self.assertEqual(len(r["clean"]), 6)
        self.assertEqual(r["shared"], {"+78030000001"})
        self.assertEqual(r["clean"][0]["Телефон"], "")

    def test_09(self):
        "Просьба не писать сохраняется, даже если свежая запись её не содержит"
        r = base(["Анна Котова", "88031112233", "", "", "2024-01-01", "", "Не писать"], ["Анна Котова", "88031112233", "", "", "2026-01-01", "", "Постоянный"])
        self.assertEqual((len(r["clean"]), r["clean"][0]["Писать"]), (1, "нет"))

    def test_10(self):
        "Тёзки из одного города показываются человеку, из разных не трогаются"
        self.assertEqual(len(base(["Анна Котова", "88031112233", "", "Казань"], ["Анна Котова", "88034445566", "", "Казань"])["ask"]), 1)
        self.assertEqual(len(base(["Анна Котова", "88031112233", "", "Казань"], ["Анна Котова", "88034445566", "", "Пермь"])["ask"]), 0)

    def test_11(self):
        "Порядок строк в файле не меняет результат"
        from make_data import Maker
        key = lambda rs: sorted(tuple(sorted(int(rs[i]["№"]) for i in g)) for g in clean.run(rs)["groups"])
        for seed in range(11, 31):
            rows, _ = Maker(seed, 300).build()
            mixed = random.Random(seed).sample(rows, len(rows))
            self.assertEqual(key(rows), key(rows[::-1]), seed)
            self.assertEqual(key(rows), key(mixed), seed)

    def test_12(self):
        "Файл из старого Excel читается, исходник не меняется, формулы обезврежены"
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / "база.csv"
            f.write_bytes("ФИО;Телефон;Комментарий\r\nКотова Анна;88031112233;=1+1\r\nАня Котова;8031112233;\r\n".encode("cp1251"))
            was = f.read_bytes()
            sys.stdout, keep = open(os.devnull, "w"), sys.stdout
            try:
                clean.main([str(f), "-o", d + "/out"])
            finally:
                sys.stdout.close()
                sys.stdout = keep
            self.assertEqual(f.read_bytes(), was)
            rows = list(csv.DictReader(Path(d + "/out/clean.csv").read_text("utf-8-sig").splitlines(), delimiter=";"))
            self.assertEqual((len(rows), rows[0]["Комментарий"], rows[0]["Телефон"]), (1, "'=1+1", "+78031112233"))
            self.assertEqual(json.loads(Path(d + "/out/report.json").read_text("utf-8"))["объединено"], 1)

    def test_13(self):
        "Пять новых баз, около 7800 строк: ни одного разного человека не склеено"
        for s in range(101, 106):
            x = score(s)
            self.assertEqual(x["false"], 0, x["wrong"][:2])
            self.assertGreater(x["found"] / x["total"], .88)

    def test_14(self):
        "Сто тысяч строк обрабатываются быстрее минуты"
        from make_data import Maker
        rows, _ = Maker(5, 58000).build()
        t = time.time()
        r = clean.run(rows)
        self.assertGreater(len(rows), 1e5)
        self.assertLess(time.time() - t, 60)
        print(f"{len(rows)} строк за {time.time() - t:.0f} с, людей {len(r['groups'])}")


if __name__ == "__main__":
    unittest.main()
