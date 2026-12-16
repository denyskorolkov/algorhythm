"""Which solutions really have no conditions? Counted from the syntax tree, not by eye.

    python3 -m algorhythm.branches path/to/solutions.md

The file holds solutions in ```python blocks, each with its LeetCode number in a comment
on the `def` line: `def two_sum(nums, target):  # 1`.

A fork    = if / ternary / filter in a comprehension / and-or used as a decision.
A loop by data = `while`: how many steps it makes depends on the values, not on the size.
"""
import ast
import json
import re
import sys
from pathlib import Path

from . import kb


def count(fn):
    nodes = list(ast.walk(fn))
    return {
        "forks": sum(isinstance(n, (ast.If, ast.IfExp)) for n in nodes)
                 + sum(len(n.ifs) for n in nodes if isinstance(n, ast.comprehension)),
        "whiles": sum(isinstance(n, ast.While) for n in nodes),
        "fors": sum(isinstance(n, (ast.For, ast.comprehension)) for n in nodes),
        "minmax": sum(isinstance(n, ast.Call) and getattr(n.func, "id", "") in ("min", "max", "any", "all", "sum")
                      for n in nodes),
    }


def scan(markdown):
    """Every numbered solution, with the forks of the helpers it calls added to its own."""
    every, out = {}, {}
    for block in re.findall(r"```python\n(.*?)```", markdown, re.S):
        lines = block.splitlines()
        for node in ast.parse(block).body:
            if not isinstance(node, (ast.FunctionDef, ast.ClassDef)):
                continue
            number = re.search(r"#\s*(\d+)\b", lines[node.lineno - 1])
            calls = {n.func.id for n in ast.walk(node)
                     if isinstance(n, ast.Call) and isinstance(n.func, ast.Name)}
            every[node.name] = {"lc": number and int(number[1]), **count(node), "calls": calls}

    def reach(name, seen):
        for callee in every[name]["calls"] & set(every) - seen:
            reach(callee, seen | {name} | seen)
            seen.add(callee)
        return seen

    for name, r in every.items():
        if r["lc"]:
            family = reach(name, set()) | {name}
            out[name] = {"lc": r["lc"], "helpers": sorted(family - {name}),
                         "forks": sum(every[f]["forks"] for f in family),
                         "whiles": sum(every[f]["whiles"] for f in family)}
    return out


if __name__ == "__main__":
    table = scan(Path(sys.argv[1]).read_text(encoding="utf-8"))
    (kb.KB / "branches.json").write_text(json.dumps(table, indent=1))
    for name, r in sorted(table.items(), key=lambda x: (x[1]["forks"] + x[1]["whiles"], x[0])):
        print(f"{r['lc']:5} {name:32} forks {r['forks']}  while {r['whiles']}  {r['helpers']}")
