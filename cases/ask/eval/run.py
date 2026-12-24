"""Прогон вопросов через настоящую модель. Ответ верен, если строки совпали с эталоном, а не если запрос похож.
LLM_URL=http://127.0.0.1:8090/v1/chat/completions python3 eval/run.py --version 2 [--set holdout] [--only 3,7]"""
import argparse, json, os, re, sys, time, urllib.request
from pathlib import Path
here = Path(__file__).parent; sys.path.insert(0, str(here.parent / "core"))
import agent
TODAY, DB = "2026-12-22", str(here.parent / "data/shop.db")
DAYS = {"0": "воскресенье", "1": "понедельник", "2": "вторник", "3": "среда", "4": "четверг", "5": "пятница", "6": "суббота"}


def llm(messages):
    body = {"model": os.environ.get("LLM_MODEL", "local"), "messages": messages, "temperature": 0, "max_tokens": 500}
    req = urllib.request.Request(os.environ["LLM_URL"], json.dumps(body).encode(), {"content-type": "application/json", "authorization": "Bearer " + os.environ.get("LLM_KEY", "local")})
    with urllib.request.urlopen(req, timeout=600) as r:
        return json.load(r)["choices"][0]["message"]["content"]


def norm(v):
    """Приводит значение к виду, в котором его можно сравнить: 09 и 9, 2026-11 и 11, воскресенье и 0."""
    if isinstance(v, str):
        v = v.strip().lower()
        v = next((k for k, d in DAYS.items() if d == v), v)
        m = re.fullmatch(r"(?:2026-)?(\d\d?)", v)
        return float(m[1]) if m else v
    return v


def same(a, b):
    a, b = norm(a), norm(b)
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return abs(a - b) <= max(abs(a) * .005, .006)
    return a == b


def right(gold, got):
    """Каждой эталонной строке нужна своя строка ответа со всеми её значениями. Лишние столбцы не мешают, лишние строки мешают."""
    if len(gold) != len(got):
        return False
    left = list(got)
    for g in gold:
        hit = next((r for r in left if all(any(same(x, y) for y in r) for x in g)), None)
        if hit is None:
            return False
        left.remove(hit)
    return True


def judge(q, r):
    if q["rows"] is None:
        return r["kind"] in ("none", "ask", "fail")
    return r["kind"] == "table" and right(q["rows"], r["rows"])


if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("--version", type=int, default=2); ap.add_argument("--set", default="questions"); ap.add_argument("--only"); a = ap.parse_args()
    Q = json.loads((here / f"{a.set}.json").read_text("utf-8")); only = a.only and set(map(int, a.only.split(","))); out, rows = here / f"result-v{a.version}-{a.set}.json", []
    if out.exists() and not only: rows = json.loads(out.read_text("utf-8"))["rows"]
    have = {r["id"] for r in rows}
    for q in Q:
        if (only and q["id"] not in only) or (not only and q["id"] in have): continue
        t = time.time(); r = agent.answer(q["q"], path=DB, llm=llm, today=TODAY, version=a.version); ok = judge(q, r)
        rows.append({"id": q["id"], "type": q["type"], "q": q["q"], "ok": ok, "sec": round(time.time() - t), **{k: r.get(k) for k in ("kind", "text", "sql", "what", "facts", "columns", "rows", "warning", "steps")}, **({} if ok else {"gold": q["rows"]})})
        print("верно " if ok else "НЕ ТАК", q["id"], q["q"], "|", r["text"][:90], "|", len(r["steps"]), "поп.,", rows[-1]["sec"], "с", "" if ok else f"| эталон {str(q['rows'])[:80]} | {r.get('sql', '')}", flush=True)
        if not only: out.write_text(json.dumps({"model": os.environ.get("MODEL_NAME", "Qwen 3.5, 4 млрд параметров, локально"), "version": a.version, "right": sum(r["ok"] for r in rows), "total": len(rows), "of": len(Q), "rows": rows}, ensure_ascii=False, indent=1), "utf-8")
    print("Итого:", sum(r["ok"] for r in rows), "из", len(rows))
