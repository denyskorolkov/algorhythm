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


def rules():
    return tomllib.loads((kb.KB / "ladder.toml").read_text(encoding="utf-8"))


def truth(expression, spec):
    """The brute force answer as a function of args."""
    names = {"runs": runs, "picks": picks}
    exec(RUN.PRELUDE, names)
    code = compile(expression, "truth", "eval")
    return lambda args: eval(code, names | dict(zip((a.partition(":")[0] for a in spec["args"]), args)))


def glued(recipe, spec, kit, split=False):
    """The code of a recipe as one text. split: as one loop and the functions it calls."""
    engine = kb.engines()[recipe["engine"]]
    names = knobs.names_for(engine, recipe, spec, kit)
    write, parts = (knobs.functions, kit["functions"]) if split else (knobs.assemble, kit["engines"])
    return "\n".join(line for line, *_ in write(parts[recipe["engine"]], recipe["knobs"], names))


def after(recipe, swap):
    """The recipe with the knobs and the names the new word asks for."""
    return recipe | {"knobs": recipe["knobs"] | swap.get("knobs", {}), "names": recipe["names"] | swap.get("names", {})}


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
    rule = rules()[lc] | ({"args": swap["args"]} if "args" in swap else {})
    old, new = (ready(ast.parse(glued(r, spec, kit)), spec) for r in (recipe, after(recipe, swap)))
    right = truth(swap["truth"], spec)
    return [(args, old(args), new(args), right(args)) for args in inputs(rule, spec)]


def count(swap):
    rows = tries(swap)
    if turns(swap):
        wrong = [row for row in rows if row[2] != row[3]]
        assert not wrong, f"{swap['id']}: the new code is wrong: {wrong[0]}"
    show = next((args, was, want) for args, was, _, want in rows if was != want)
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
