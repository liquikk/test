"""Агент. Модель пишет запрос, база его проверяет и считает, а ответ с числами собирает код. Число из модели в ответ не попадает."""
import json
import re

import probe
from calendar_ru import periods, tell
from guard import Refused, run
from schema import prompt

TRIES = 3


def parse(text):
    """Достаёт JSON из ответа модели: она любит обернуть его в пояснения."""
    text = re.sub(r"<think>.*?</think>", "", text, flags=re.S)
    for m in re.finditer(r"\{", text):
        try:
            got, _ = json.JSONDecoder(strict=False).raw_decode(text[m.start():])
            if isinstance(got, dict) and got.get("kind") in ("sql", "ask", "none"):
                return got
        except ValueError:
            continue
    m = re.search(r"```(?:sql)?\s*(select\b.*?|with\b.*?)```", text, re.S | re.I)
    return {"kind": "sql", "sql": m[1].strip(), "what": ""} if m else None


def doubts(question, sql, got):
    """Проверки смысла. Опираются не на слова запроса, а на список столбцов, которые база прочитала на самом деле."""
    reads, q = set(got["reads"]), question.lower()
    about_bad = re.search(r"отмен|возврат|верн|статус", q)
    if "order_items.price" in reads and "orders.status" not in reads:
        return "Считаются деньги, но не исключены отменённые заказы и возвраты. Добавь условие по orders.status."
    if "orders.id" in reads and "orders.status" not in reads and not about_bad and re.search(r"\bcount\s*\(", sql, re.I):
        return "Считаются заказы, но не исключены отменённые и возвраты. Добавь условие по orders.status."
    if ("orders.delivery" in reads or "orders.discount" in reads) and any(r.startswith("order_items.") for r in reads) and re.search(r"sum\s*\(\s*(\w+\.)?(delivery|discount)", sql, re.I):
        return "Доставка или скидка складывается после соединения со строками заказа, поэтому посчитана несколько раз. Считай по orders без order_items."
    if not got["rows"] or all(v is None for r in got["rows"] for v in r):
        return "Запрос выполнился, но ничего не нашёл. Проверь даты, статус и написание названий."
    if len(got["rows"]) > 1 and re.search(r"\b(как(ой|ая|ое)|кто) (товар|месяц|день|город|цвет|источник|магазин)?\s*.*(сам(ый|ая|ое)|лучше|хуже|больше всего|меньше всего|чаще всего)", q):
        return "Спросили про одно, самое большое или самое маленькое, а строк несколько. Оставь одну."
    return None


def money(v):
    """1234567.8 → 1 234 567,8"""
    if isinstance(v, float) and not v.is_integer():
        s = f"{v:,.2f}".rstrip("0").rstrip(".")
    elif isinstance(v, (int, float)):
        s = f"{int(v):,}"
    else:
        return "нет данных" if v is None else str(v)
    return s.replace(",", "\u202f").replace(".", ",")


def facts(got):
    """Что именно посчитано. Составлено по столбцам, которые прочитала база, а не по словам модели."""
    names = {"products": "товары", "clients": "покупатели", "orders": "заказы", "order_items": "строки заказов", "ads": "реклама"}
    seen = [n for t, n in names.items() if any(r.startswith(t + ".") for r in got["reads"])]
    return "Прочитано: " + ", ".join(seen) + "." if seen else ""


def hint(error):
    """К сухой ошибке базы добавляется, что делать: иначе модель повторяет тот же запрос слово в слово."""
    if m := re.search(r'near "([^"]+)": syntax error', error):
        return error + (" Слово order занято самим языком. Таблица называется orders, дай ей короткое имя: FROM orders o." if m[1] == "." else " Упрости запрос.")
    if "no such column" in error or "ambiguous column" in error:
        return error + " Перечитай список таблиц и пиши столбцы с коротким именем таблицы: o.status, i.qty, p.cost."
    return error


def answer(question, *, path, llm, today, version=3):
    """llm(messages) → текст. Версия 3 сама считает даты и проверяет запрос подменой данных. Возвращает ответ, таблицу, запрос и все попытки."""
    msgs, steps = [{"role": "system", "content": prompt(version, today)}, {"role": "user", "content": question}], []
    checked = version >= 2
    held, when = None, periods(question, today) if version >= 3 else []  # held: запрос выполнился, но вызвал сомнение
    if version >= 3:
        msgs[1]["content"] += "\n\n" + tell(question, when, today)
    for n in range(TRIES if checked else 1):
        raw = llm(msgs)
        got = parse(raw)
        if got is None:
            steps.append({"error": "ответ модели не разобран", "raw": str(raw)[:700]} if version >= 3 else {"error": "ответ модели не разобран"})
            back = "Нужен один объект JSON указанного вида." + (" Запрос пиши в одну строку, без пояснений." if version >= 3 else "")
        elif version >= 3 and got["kind"] == "ask" and not any("ask" in s for s in steps) and re.search(r"период|месяц|недел|\bгод|числ|дат|когда|сегодня|какой час", str(got.get("question")), re.I):
            steps.append({"ask": str(got.get("question")), "error": "переспросила о периоде, хотя он известен"})
            back = tell(question, when, today) + " Составь запрос."
        elif got["kind"] == "ask":
            return {"kind": "ask", "text": str(got.get("question") or "Уточните, что посчитать."), "steps": steps}
        elif got["kind"] == "none":
            return {"kind": "none", "text": str(got.get("why") or "Таких данных в базе нет."), "steps": steps}
        else:
            sql = str(got.get("sql") or "").strip().rstrip(";")
            try:
                if version >= 3 and re.search(r"'now'|\bcurrent_(date|time)", sql, re.I):
                    raise Refused("В запросе часы сервера. " + tell(question, when, today), "часы")
                res = run(path, sql)
                back = doubts(question, sql, res) if checked else None
                if version >= 3 and (not back or "orders.status" in back):
                    back = probe.check(question, sql, path, res, when) or back
                steps.append({"sql": sql, "doubt": back} if back else {"sql": sql})
                done = {"kind": "table", "sql": sql, "what": str(got.get("what") or ""), "facts": facts(res), **res, "steps": steps}
                if not back:
                    return {**done, "text": say(res)}
                held = done
            except Refused as e:
                steps.append({"sql": sql, "error": str(e), "kind": e.kind})
                back = hint(str(e)) if version >= 3 else str(e)
        msgs += [{"role": "assistant", "content": raw}, {"role": "user", "content": back + " Исправь и ответь тем же JSON."}]
    if held:
        return {**held, "text": say(held), "warning": held["steps"][-1].get("doubt") or "Последняя проверка не пройдена."}
    return {"kind": "fail", "text": "Не получилось составить верный запрос. Переформулируйте вопрос или спросите аналитика.", "steps": steps}


def say(res):
    rows = res["rows"]
    if not rows or all(v is None for r in rows for v in r):
        return "По этому условию ничего не нашлось."
    if len(rows) == 1:
        return ", ".join(money(v) for v in rows[0])
    return f"Строк: {len(rows)}" + (", показаны первые 200" if res["cut"] else "")
