"""Готовит данные для страницы: python3 cases/clean/demo/export.py. Всё берётся из настоящего прогона программы"""
import json
import sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(root))
import check  # noqa: E402
import clean  # noqa: E402

x = check.score(7)
r, truth = x["r"], x["truth"]
row = lambda i: {k: str(v) for k, v in r["recs"][i].raw.items()}
kind = lambda g: len({clean.skeleton(r["recs"][i].name.first) for i in g}) + 2 * len({r["recs"][i].raw["Источник"] for i in g}) + 2 * any(r["recs"][i].name.latin for i in g) + 2 * any("Не писать" in r["recs"][i].raw["Комментарий"] for i in g) + sum(any(b"\x00" <= c.encode()[:1] <= b"\x7f" and c.isalpha() for c in r["recs"][i].raw["Имя"]) for i in g) + bool({r["recs"][i].raw["Телефон"] for i in g if "," in r["recs"][i].raw["Телефон"]})
big = sorted((g for g in r["groups"] if len(g) in (3, 4)), key=lambda g: (-kind(g), g))[:6]
people = [{"rows": [row(i) for i in g], "one": r["clean"][r["groups"].index(g)], "why": [t for a, b, t in r["why"].values() if a in g]} for g in big]
ask = [{"why": t, "a": row(a), "b": row(b), "same": truth[a] == truth[b]} for a, b, t in r["ask"]]
data = {k: x[k] for k in ("rows", "people", "groups", "found", "total", "false", "ask", "ask_same", "missed", "shown")} | {"list": people, "pairs": ask, "sources": sorted({row(i)["Источник"] for i in range(x["rows"])}), "noted": sum(c["Писать"] == "нет" for c in r["clean"])}
(root / "demo/data.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), "utf-8")
print({k: v for k, v in data.items() if not isinstance(v, list)})
for p in people:
    print(*(f"{q['Имя']} | {q['Телефон']} | {q['Почта']} | {q['Источник']} | {q['Комментарий']}" for q in p["rows"]), sep="\n", end=f"\n→ {p['one']}\n\n")
