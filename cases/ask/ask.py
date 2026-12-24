"""Вопрос из терминала: LLM_URL=... python3 ask.py "Какая выручка была в ноябре?" """
import sys
from pathlib import Path
here = Path(__file__).parent; sys.path[:0] = [str(here / "core"), str(here / "eval")]
from agent import answer, money
from run import DB, TODAY, llm
r = answer(" ".join(sys.argv[1:]), path=DB, llm=llm, today=TODAY)
print(r["text"])
if r["kind"] == "table":
    if len(r["rows"]) > 1:
        print("\n" + " | ".join(r["columns"])); print("\n".join(" | ".join(money(v) for v in row) for row in r["rows"]))
    print(f"\n{r['facts']}\n{r['sql']}")
    if r.get("warning"): print("Внимание:", r["warning"])
