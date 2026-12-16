"""What to understand before a problem: concepts from kb/concepts.toml, found in the code the page shows, each with a small run.

    python3 -m algorhythm.concepts       prints who needs what
"""
import json
import re
from functools import cache

from . import kb, walks


@cache
def build():
    """{concept: {needs, lcs: [problems that use it], code, marks, args, runs}} in the order of learning."""
    out, small = {}, kb.code()["python"]["concepts"]
    for name, rule in kb.concepts().items():
        demo = small[name]
        source, args = demo["code"].strip("\n"), json.loads(demo["input"])
        run = walks.tracer()["trace"](source, {"name": re.search(r"^def (\w+)", source, re.M)[1], "args": demo["args"]}, json.loads(demo["input"]))
        assert "error" not in run, (name, run)
        out[name] = {"needs": rule["needs"], "lcs": [lc for lc in kb.by_lc() if re.search(rule["re"], walks.code(str(lc)), re.M)],
                     "code": source, "marks": run["marks"], "args": demo["args"], "runs": [{"args": args, "frames": run["frames"], "got": run["got"]}]}
    return out


if __name__ == "__main__":
    rows = build()
    for name, row in rows.items():
        print(f"{name:10} {len(row['runs'][0]['frames']):3} steps, gives {row['runs'][0]['got']}, {len(row['lcs']):2} problems: {row['lcs']}")
    for lc in kb.by_lc():
        print(lc, [name for name, row in rows.items() if lc in row["lcs"]])
