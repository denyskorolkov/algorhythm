"""One word of the statement changes. Does the code change with it, or does it break?

    python3 -m algorhythm.swaps          rebuilds kb/swaps.json

Every new statement has its own brute force answer (kb/swaps.toml). If the knobs can follow the word, the glued code
must agree with brute force on every tiny input. If they cannot, we keep the smallest input where the code is wrong.
"""
import ast
import itertools
import json
import tomllib

from . import kb, knobs
from .ladder import RUN, inputs, ready

SHOWN = 8          # tests for the Run button


def runs(items):
    return [items[i:j] for i in range(len(items)) for j in range(i + 1, len(items) + 1)]


def picks(items):
    return [list(x) for n in range(1, len(items) + 1) for x in itertools.combinations(items, n)]


def chains(root):
    """[(value, its way down from the root)] for every node of a tree in level order. A way is a set of node numbers."""
    found, parents = [], []
    for at, value in enumerate(root):
        parent = parents[(at - 1) // 2] if at else set()
        if value is not None:
            found.append((value, parent | {at}))
            parents.append(parent | {at})
    return found


def clumps(cells, corners=False):
    """Cells that touch, gathered together: join any two groups that touch until none do."""
    touch = lambda a, b: max(abs(a[0] - b[0]), abs(a[1] - b[1])) == 1 and (corners or a[0] == b[0] or a[1] == b[1])
    return joined([{cell} for cell in cells], lambda x, y: any(touch(a, b) for a in x for b in y))


def joined(groups, close):
    """Join any two groups that are close until no two are."""
    groups = list(groups)
    while pair := next(((x, y) for x, y in itertools.combinations(groups, 2) if close(x, y)), None):
        groups = [g for g in groups if g is not pair[0] and g is not pair[1]] + [pair[0] | pair[1]]
    return groups


def where(grid, value):
    return [(r, c) for r, row in enumerate(grid) for c, v in enumerate(row) if v == value]


def minutes(grid, corners=False):
    """Spoil the whole grid minute by minute, looking at every pair of cells. -1 if something stays fresh."""
    bad, fresh, count = set(where(grid, 2)), set(where(grid, 1)), 0
    near = lambda a, b: max(abs(a[0] - b[0]), abs(a[1] - b[1])) == 1 and (corners or a[0] == b[0] or a[1] == b[1])
    while new := {a for a in fresh if any(near(a, b) for b in bad)}:
        bad, fresh, count = bad | new, fresh - new, count + 1
    return -1 if fresh else count


def needed(n, prerequisites):
    """For every course, all the courses that must come before it, however far."""
    before = [{b for a, b in prerequisites if a == course} for course in range(n)]
    for _ in range(n):
        before = [x | {far for near in x for far in before[near]} for x in before]
    return before


def rules():
    return tomllib.loads((kb.KB / "ladder.toml").read_text(encoding="utf-8"))


def truth(expression, spec):
    """The brute force answer as a function of args."""
    names = {f.__name__: f for f in (runs, picks, chains, clumps, joined, where, minutes, needed)}
    exec(RUN.PRELUDE + "from itertools import combinations, combinations_with_replacement, product\n", names)
    code = compile(expression, "truth", "eval")
    return lambda args: eval(code, names | dict(zip((a.partition(":")[0] for a in spec["args"]), args)))


def glued(recipe, spec, kit):
    """The code of a recipe as one text."""
    engine = kb.engines()[recipe["engine"]]
    names = knobs.names_for(engine, recipe, spec | ({"gives": recipe["gives"]} if "gives" in recipe else {}), kit)
    return "\n".join(line for line, *_ in knobs.assemble(kit["engines"][recipe["engine"]], recipe["knobs"], names))


def after(recipe, swap):
    """The recipe with the knobs and the names the new word asks for."""
    return recipe | {"knobs": recipe["knobs"] | swap.get("knobs", {}), "names": recipe["names"] | swap.get("names", {})} | ({"gives": swap["gives"]} if "gives" in swap else {})


def turns(swap):
    return "knobs" in swap or "names" in swap


def edited(text, swap):
    for old, new in swap["edits"]:
        assert text.count(old) == 1, (swap["id"], old)
        text = text.replace(old, new)
    return text


def tries(swap):
    """[(args, the old code, the code after the swap, brute force)] for every tiny input, the simplest first."""
    lc = str(swap["lc"])
    spec, recipe, kit = kb.tests()[lc], kb.recipes()[lc], kb.code()["python"]
    rule = rules()[lc] | {key: swap[key] for key in ("args", "where") if key in swap}
    old, new = (ready(ast.parse(glued(r, spec, kit)), spec) for r in (recipe, after(recipe, swap)))
    right = truth(swap["truth"], spec)
    return [(args, old(args), new(args), right(args)) for args in inputs(rule, spec)]


def count(swap):
    order = kb.tests()[str(swap["lc"])].get("order")
    same = lambda got, want: not isinstance(got, type) and RUN.same(got, want, order)
    rows = tries(swap)
    if turns(swap):
        wrong = [row for row in rows if not same(row[2], row[3])]
        assert not wrong, f"{swap['id']}: the new code is wrong: {wrong[0]}"
    show = next((args, was, want) for args, was, _, want in rows if not isinstance(was, type) and not same(was, want))
    step = max(1, len(rows) // SHOWN)
    cases = [show] + [(args, was, want) for args, was, _, want in rows[step - 1::step] if args != show[0]][:SHOWN - 1]
    return {"args": show[0], "was": show[1], "want": show[2], "tried": len(rows),
            "cases": [{"args": args, "want": want} for args, _, want in cases]}


def main():
    out = {swap["id"]: count(swap) for swap in kb.swaps()}
    for name, row in out.items():
        print(name, row["args"], "was", row["was"], "must be", row["want"], f"({row['tried']} inputs)")
    (kb.KB / "swaps.json").write_text("{\n" + ",\n".join(f' "{k}": {json.dumps(v)}' for k, v in out.items()) + "\n}\n", encoding="utf-8")


if __name__ == "__main__":
    main()
