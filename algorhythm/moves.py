"""Moves that solutions of different patterns share, read from their code by the rules of kb/moves.toml.

    python3 -m algorhythm.moves          print who makes what
"""
import re
from functools import cache

from . import kb

LEAST = 3                                                    # a move of one or two patterns is a part of them


@cache
def build():
    """{move: [[lc, the line that makes it], …]}, the move with the most patterns first, its problems in the order of kb/problems.toml."""
    main, code, out = {p["lc"]: p["main"] for p in kb.problems()}, kb.code()["python"]["solutions"], {}
    for name, rule in kb.moves().items():
        found = {lc: re.search(rule["re"], code[lc], re.M) for lc in main}
        line = lambda lc: code[lc][code[lc].rfind("\n", 0, found[lc].end() - 1) + 1:].splitlines()[0].strip()
        out[name] = [[lc, line(lc)] for lc in main if found[lc]]
    return dict(sorted(out.items(), key=lambda move: (-len({main[lc] for lc, _ in move[1]}), -len(move[1]))))


if __name__ == "__main__":
    by, rows = kb.by_lc(), build()
    for name, found in rows.items():
        print(f"\n{name}: {len(found)} problems, {len({by[lc]['main'] for lc, _ in found})} patterns")
        for lc, line in found:
            print(f"  {lc:5} {by[lc]['main']:13} {line}")
    each = {lc: sum(lc in dict(found) for found in rows.values()) for lc in by}
    print("\nwithout a move:", [lc for lc, n in each.items() if not n], " average:", round(sum(each.values()) / len(each), 1))
