"""Собирает данные страницы: ответы двух версий и копию базы без телефонов и зарплат. python3 demo/export.py"""
import json, shutil, sqlite3
from pathlib import Path
here = Path(__file__).parent; ev = here.parent / "eval"
db = here / "shop.db"; shutil.copy(here.parent / "data/shop.db", db); c = sqlite3.connect(db)
for s in ("ALTER TABLE clients DROP COLUMN phone", "ALTER TABLE clients DROP COLUMN email", "DROP TABLE staff"): c.execute(s)
c.commit(); c.execute("VACUUM"); c.close()
load = lambda n: json.loads((ev / n).read_text("utf-8")) if (ev / n).exists() else None
keep = lambda r: {k: r.get(k) for k in ("ok", "sec", "kind", "text", "sql", "what", "facts", "warning", "steps")}
Q, H, one, two, hold = (load(n) for n in ("questions.json", "holdout.json", "result-v1-questions.json", "result-v2-questions.json", "result-v2-holdout.json")); by = lambda r: {x["id"]: keep(x) for x in r["rows"]} if r else {}
v1, v2, vh = by(one), by(two), by(hold)
rows = [{"q": q["q"], "type": q["type"], "gold": q["gold"], "v1": v1.get(q["id"]), "v2": v2.get(q["id"])} for q in Q] + [{"q": q["q"], "type": q["type"], "gold": q["gold"], "new": True, "v1": None, "v2": vh.get(q["id"])} for q in H]
s = lambda r: r and {"right": r["right"], "total": r["total"]}
(here / "data.json").write_text(json.dumps({"model": (two or one or {}).get("model"), "v1": s(one), "v2": s(two), "new": s(hold), "rows": rows}, ensure_ascii=False), "utf-8"); print(s(one), s(two), s(hold), db.stat().st_size // 1024, "КБ")
