"""Terms an interviewer says, and the basic operations with their price: kb/terms.toml, found in the problems by their pattern and their code.

    python3 -m algorhythm.terms       prints which problems have which term
"""
import re
from functools import cache

from . import kb, walks


@cache
def build():
    """{term: {step, cost, lcs: [problems that have it]}}. A term that meets no problem is a mistake in kb/terms.toml."""
    main = {p["lc"]: p["main"] for p in kb.problems()}
    out = {}
    for name, rule in kb.terms().items():
        lcs = [lc for lc in kb.by_lc() if (not rule.get("patterns") or main[lc] in rule["patterns"])
               and (not rule.get("re") or re.search(rule["re"], walks.code(str(lc)), re.M))]
        assert lcs, f"the term {name} meets no problem"
        out[name] = {"step": rule["step"], "cost": rule.get("cost", ""), "page": rule.get("page", ""), "lcs": lcs}
    return out


if __name__ == "__main__":
    for name, row in build().items():
        print(f"{name:18} {row['step']:8} {len(row['lcs']):2} {row['lcs']}")
