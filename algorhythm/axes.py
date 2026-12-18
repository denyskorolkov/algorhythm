"""What can be said about a problem besides its pattern: speed, data, loops, parts, memory.

The facts are written by hand in kb/axes.toml. The loops are read from the code, see outline.py,
and what the solution keeps its memory in comes from running it, see walks.py.
"""
import re
from functools import cache

from . import kb, outline, walks

STEPS = ["syntax", "terms", "time", "pattern", "struct", "loops", "cond", "code", "cost", "talk"]    # time = the budget the limits allow, cost = what the solution takes, talk = the questions of an interview    # what learning goes through in every problem, in this order
AXES = [*(x for x in STEPS if x != "pattern"), "data", "sub", "cache", "swap"]            # every axis has a picture, the pattern has its own
STRUCTS = ["few", "dict", "set", "list", "stack", "queue", "heap", "calls"]
KINDS = {"int[]": "array", "string": "string", "int": "number", "int[][]": "pairs", "string[]": "words",
         "tree": "tree", "list": "list", "cycle": "list", "random": "list"}
NAMED = {"grid": "grid", "matrix": "grid", "board": "grid", "graph": "graph"}    # int[][] says nothing, the name does


def inputs(lc):
    """[(argument, kind)], with queries for a class that is called many times."""
    spec = kb.tests()[lc]
    pairs = [arg.split(": ") for arg in spec["args"] if arg]
    return [(name, NAMED.get(name) or KINDS[kind]) for name, kind in pairs] + ([("queries", "queries")] if "methods" in spec else [])


def bones(lc):
    """The loops and conditions of a problem without an engine: [[depth, kind, line of code]]. A class has none of its own."""
    code = kb.code()["python"]["solutions"][int(lc)]
    if "methods" in kb.tests()[lc]:
        return None
    lines = code.splitlines()
    return [[depth, kind, lines[at - 1].strip()] for depth, kind, at, _ in outline.rows(code, [()] * len(lines))]


def letters(time):
    """The letters of "O(n log k)" that need a word of explanation: n, k."""
    return sorted({{"ⁿ": "n", "ᵗ": "t"}.get(c, c) for c in re.sub(r"O\(|log", "", time) if c.isalpha()})


@cache
def build():
    table = kb.axes()
    facts, built = {}, outline.build()
    for lc, f in table["facts"].items():
        rows = built.get(lc) or bones(lc)
        shape = [*f["loops"], False] if "loops" in f else rows and list(outline.shape([(*row, ()) for row in rows] if lc not in built else rows))
        facts[lc] = {k: f[k] for k in ("time", "fast", "sub", "cache")} | {"letters": letters(f["time"]),
            "data": [[name, kind, f["data"][name]] for name, kind in inputs(lc)], "loops": shape, "struct": walks.build()[lc]["keeps"] or ["few"],
            **({"bones": rows} if rows and lc not in built and "loops" not in f else {})}
    return {name: table[name] for name in ("time", "size", "data", "sub", "cache")} | {"facts": facts, "steps": STEPS, "list": [*STEPS, *(x for x in AXES if x not in STEPS)],
            "struct": [kind for kind in STRUCTS if any(kind in f["struct"] for f in facts.values())]}
