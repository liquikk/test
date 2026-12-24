"""Страж. Доступ ограничивает сама SQLite: она спрашивает его про каждую таблицу и каждый столбец до выполнения запроса.
Поэтому не важно, как хитро написан запрос: через подзапрос, представление или звёздочку."""
import re
import sqlite3
import time

TABLES = {"products", "clients", "orders", "order_items", "ads"}
HIDDEN = {("clients", "phone"), ("clients", "email")}  # личные данные не нужны ни для одного отчёта
FUNCTIONS = {"sum", "count", "avg", "min", "max", "total", "round", "abs", "coalesce", "ifnull", "nullif", "iif", "like", "lower", "upper", "length", "substr", "substring", "trim", "replace", "instr", "date", "datetime", "time", "strftime", "julianday", "group_concat", "row_number", "rank", "dense_rank", "lag", "lead", "first_value", "last_value", "ntile", "printf", "format", "cast", "floor", "ceil"}
MAX_ROWS, MAX_SECONDS = 200, 2.0


class Refused(Exception):
    """Запрос не выполнен: его остановил страж или сама база. Текст годится, чтобы вернуть его модели."""

    def __init__(self, text, kind="ошибка"):
        super().__init__(text)
        self.kind = kind


def run(path, sql, views=()):
    """Выполняет один запрос на чтение. Возвращает столбцы, строки и список прочитанных столбцов.
    views: временные подмены таблиц, на которых запрос проверяют (см. probe.py). Сама база при этом не меняется."""
    con = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
    for name, body in views:
        con.execute(f"CREATE TEMP VIEW {name} AS {body}")
    con.create_function("lower", 1, lambda s: s.lower() if isinstance(s, str) else s, deterministic=True)  # встроенная функция не знает кириллицу
    con.setlimit(sqlite3.SQLITE_LIMIT_LENGTH, 1_000_000)
    con.setlimit(sqlite3.SQLITE_LIMIT_SQL_LENGTH, 8_000)
    real = {r[0] for r in con.execute("SELECT name FROM sqlite_master")}
    named = {m.lower() for m in re.findall(r"(\w+)\s*(?:\([^()]*\))?\s+as\s+(?:not\s+)?(?:materialized\s*)?\(", sql, re.I)}  # временные имена из WITH
    reads, why = set(), []

    def ask(action, a, b, _db, _trigger):
        if action in (sqlite3.SQLITE_SELECT, sqlite3.SQLITE_RECURSIVE):
            return sqlite3.SQLITE_OK
        if action == sqlite3.SQLITE_READ:
            if (a, b) in HIDDEN:
                why.append(f"Столбец {a}.{b} закрыт: это личные данные.")
            elif a not in TABLES and a not in real and a.lower() in named and not re.match("pragma_|sqlite_|json_", a, re.I):
                return sqlite3.SQLITE_OK
            elif a not in TABLES:
                why.append(f"Таблица {a} закрыта.")
            else:
                reads.add((a, b))
                return sqlite3.SQLITE_OK
        elif action == sqlite3.SQLITE_FUNCTION:
            if (b or "").lower() in FUNCTIONS:
                return sqlite3.SQLITE_OK
            why.append(f"Функция {b} запрещена.")
        else:
            why.append("Разрешено только чтение.")
        return sqlite3.SQLITE_DENY

    stop = time.monotonic() + MAX_SECONDS
    con.set_authorizer(ask)
    con.set_progress_handler(lambda: time.monotonic() > stop, 5_000)
    try:
        cur = con.execute(sql)
        if cur.description is None:
            raise Refused("Нужен запрос SELECT.", "запрет")
        rows = cur.fetchmany(MAX_ROWS + 1)
        return {"columns": [c[0] for c in cur.description], "rows": [list(r) for r in rows[:MAX_ROWS]], "cut": len(rows) > MAX_ROWS, "reads": sorted(".".join(r) for r in reads if r[1])}
    except (sqlite3.Error, sqlite3.Warning) as e:
        if why:
            raise Refused(why[0], "запрет") from None
        if "interrupted" in str(e):
            raise Refused(f"Запрос работал дольше {MAX_SECONDS:g} с и остановлен.", "запрет") from None
        raise Refused(f"База ответила: {e}") from None
    finally:
        con.close()
