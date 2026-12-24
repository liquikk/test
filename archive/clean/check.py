"""Сверяет ответы программы с известной правдой: python3 check.py [зерно ...]"""
import sys
from collections import Counter
import clean
from make_data import Maker


def score(seed, people=900):
    rows, truth = Maker(seed, people).build()
    r = clean.run([{k: str(v) for k, v in x.items()} for x in rows])
    comb = lambda n: n * (n - 1) // 2
    good = bad = 0
    wrong = []
    for g in r["groups"]:
        t = Counter(truth[i] for i in g)
        good += sum(comb(n) for n in t.values())
        if len(t) > 1:
            bad += comb(len(g)) - sum(comb(n) for n in t.values())
            wrong.append(g)
    total = sum(comb(n) for n in Counter(truth).values())
    where = {i: k for k, g in enumerate(r["groups"]) for i in g}
    asked = {tuple(sorted((where[a], where[b]))) for a, b, _ in r["ask"]}
    missed = [(i, j) for i in range(len(rows)) for j in range(i + 1, len(rows)) if truth[i] == truth[j] and where[i] != where[j]] if people <= 900 else []
    shown = sum(tuple(sorted((where[i], where[j]))) in asked for i, j in missed)
    return dict(seed=seed, rows=len(rows), people=len(set(truth)), found=good, total=total, false=bad, groups=len(r["groups"]), ask=len(r["ask"]), ask_same=sum(truth[a] == truth[b] for a, b, _ in r["ask"]), missed=len(missed), shown=shown, wrong=wrong, r=r, truth=truth, miss=missed)


if __name__ == "__main__":
    for s in map(int, sys.argv[1:] or ["7"]):
        x = score(s)
        print(f"зерно {s}: строк {x['rows']}, людей {x['people']}, стало {x['groups']}. Пар-двойников {x['total']}: объединено {x['found']}, показано человеку {x['shown']}, пропущено {x['missed'] - x['shown']}. Склеено зря {x['false']}. Спорных {x['ask']}, из них один человек {x['ask_same']}")
