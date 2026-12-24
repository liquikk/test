"""Проверка подменой. Один и тот же запрос выполняется на изменённых копиях таблиц, и ответ обязан вести себя как положено:
убрали всё, кроме нужного периода, и ответ не изменился; сдвинули все покупки на край периода, и он снова тот же.
Если изменился, запрос берёт чужие дни или теряет свои. Знать, как он написан, для этого не нужно."""
import re

from guard import Refused, run

BAD, GOOD = "('отменён','возврат')", ("новый", "в пути", "доставлен")


def flat(res):
    cell = lambda v: f"{v:.4g}" if isinstance(v, float) and abs(v) < 1 else f"{float(v):.2f}" if isinstance(v, (int, float)) else str(v)
    return sorted("|".join(cell(v) for v in r) for r in res["rows"])


def copies(periods=(), *, status=None, edge=None, clients=False):
    """Подмены таблиц: только эти дни, только такие статусы, все покупки сдвинуты на край периода."""
    def days(col):
        return "(" + " OR ".join(f"date({col}) BETWEEN '{a}' AND '{b}'" for _, a, b in periods) + ")" if periods else "1"

    def moved(col, stamp):
        if edge is None or not periods: return col
        cases = " ".join(f"WHEN date({col}) BETWEEN '{a}' AND '{b}' THEN '{(a if edge == 0 else b if edge == 1 else a + (b - a) // 2).isoformat()}{stamp}'" for _, a, b in periods)
        return f"CASE {cases} ELSE {col} END"

    st = f"status NOT IN {BAD}" if status else "1"
    keep = f"{days('created_at')} AND {st}"
    now = f"'{status}'" if status in GOOD else "status"
    out = [("orders", f"SELECT id, client_id, {moved('created_at', ' 00:00' if edge == 0 else ' 23:59' if edge == 1 else ' 12:00')} AS created_at, place, source, {now} AS status, delivery, discount FROM main.orders WHERE {keep}"),
           ("order_items", f"SELECT * FROM main.order_items WHERE order_id IN (SELECT id FROM main.orders WHERE {keep})"),
           ("ads", f"SELECT {moved('day', '')} AS day, source, spend, clicks FROM main.ads WHERE {days('day')}")]
    if clients:
        out.append(("clients", f"SELECT id, name, city, {moved('created_at', '')} AS created_at FROM main.clients WHERE {days('created_at')}"))
    return out


def check(question, sql, path, got, periods):
    """Возвращает замечание для модели или None."""
    q, base, reads = question.lower().replace("ё", "е"), flat(got), set(got["reads"])
    dated = any(r.startswith(("orders.", "order_items.")) for r in reads)

    def differs(**k):
        try: return flat(run(path, sql, copies(**k))) != base
        except Refused: return False

    if dated and not re.search(r"отмен|возвра|верну|статус", q):
        if differs(status="любой"):
            return "В расчёт попали отменённые заказы или возвраты. Добавь условие orders.status NOT IN ('отменён','возврат')."
        if not re.search(r"доставлен|в пути|новы[ех] заказ", q) and any(differs(status=s) for s in GOOD):
            return "Условие по статусу слишком узкое. Нужны все заказы, кроме отменённых и возвратов: orders.status NOT IN ('отменён','возврат')."
    only_clients = not dated and "clients.created_at" in reads
    if not periods or not (dated or only_clients or any(r.startswith("ads.") for r in reads)) or (dated and "clients.created_at" in reads) or re.search(r"\bнов(ых|ые|ый)\s+(покупател|клиент)", q) and dated:
        return None
    dates = "; ".join(f"BETWEEN '{a}' AND '{b}'" for _, a, b in periods)
    if differs(periods=periods, clients=only_clients):
        return f"Запрос берёт дни за пределами периода. Нужны только date(created_at) {dates}."
    if not re.search(r"%[wdHjWM]|group\s+by[^)]*\bdate\s*\(", sql) and any(differs(periods=periods, edge=e, clients=only_clients) for e in (0, 1, 2)):
        return f"Часть периода не попала в расчёт. Нужны все дни, включая первый и последний: date(created_at) {dates}."
    return None
