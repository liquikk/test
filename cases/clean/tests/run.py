"""Запускает проверки и сохраняет таблицу для страницы кейса: python3 cases/clean/tests/run.py"""
import json
import unittest
from pathlib import Path

here = Path(__file__).parent
rows = []


class Table(unittest.TextTestResult):
    def stopTest(self, test):
        bad = any(t is test for t, _ in self.failures + self.errors)
        rows.append({"name": (test.shortDescription() or str(test)), "ok": not bad})
        super().stopTest(test)


r = unittest.TextTestRunner(resultclass=Table, verbosity=0).run(unittest.defaultTestLoader.discover(str(here)))
(here / "report.json").write_text(json.dumps({"total": len(rows), "passed": sum(x["ok"] for x in rows), "rows": rows}, ensure_ascii=False, indent=1), "utf-8")
raise SystemExit(not r.wasSuccessful())
