"""The order to learn the problems in: from simple to complex, with the patterns mixed.

A pattern comes back after a gap, when a part of it is forgotten: recalling it is what makes it stay.
The gaps here are counted in problems. The days between reviews of one problem are in web/memory.js.
"""
from functools import cache

from . import axes, kb

LEVELS = ["easy", "medium", "hard"]
GAPS = [3, 5, 7, 9]                                         # the least to wait after the first, the second, the third... one of a pattern


def weight(lc):
    """How hard a problem is: the level first, then how much there is to decide."""
    problem, recipe = kb.by_lc()[lc], kb.recipes().get(str(lc))
    fact = axes.build()["facts"][str(lc)]
    chosen = recipe and [k for k, v in recipe["knobs"].items() if not kb.engines()[recipe["engine"]]["knobs"][k][v].get("usual")]
    loops, deep, itself = fact["loops"] or (2, 2, False)      # a class has several methods to write
    # Without a shared skeleton there is nothing to lean on, so such a problem waits a little.
    return LEVELS.index(problem["level"]), (len(chosen) if recipe else 4) + loops + deep + 3 * itself, len(fact["time"]), lc


def price(order, main, place):
    """What is wrong with an order: gaps that are too short first of all, then problems that stand far from where their weight puts them."""
    last, count, out = {}, {}, 0
    for at, lc in enumerate(order):
        p = main[lc]
        if p in last:
            out += 100 * max(0, GAPS[min(count[p], len(GAPS)) - 1] - at + last[p]) ** 2
        last[p], count[p] = at, count.get(p, 0) + 1
    return out + sum((at - place[lc]) ** 2 for at, lc in enumerate(order))


@cache
def build():
    """Start from simple to complex and swap two problems as long as that helps. A pattern keeps its own order."""
    order = sorted((p["lc"] for p in kb.problems()), key=weight)
    main, place = {p["lc"]: p["main"] for p in kb.problems()}, {lc: at for at, lc in enumerate(order)}

    def swapped(a, b):
        new = order[:]
        new[a], new[b] = new[b], new[a]
        rows = {}
        for lc in new:
            rows.setdefault(main[lc], []).append(place[lc])
        return new if all(row == sorted(row) for row in rows.values()) else order

    while True:
        best = min((swapped(a, b) for a in range(len(order)) for b in range(a)), key=lambda new: price(new, main, place))
        if price(best, main, place) >= price(order, main, place):
            return order
        order = best
