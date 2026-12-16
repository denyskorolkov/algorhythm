"""A solution run line by line on its test inputs, for the player on the page. The tracing is code/python/trace.py.

    python3 -m algorhythm.walks          prints what every solution keeps and how long its runs are
"""
import ast
import json
import re
from functools import cache

from . import kb, knobs

LONG, RUNS = 110, 3                                              # frames in a run worth watching; runs per problem
DROPS = re.compile(r"\b(?:heappop|pop|popleft|popitem)\(|^del |-= ")
ORDER = ["heap", "queue", "stack", "set", "dict", "answers", "list", "calls"]


@cache
def tracer():
    scope, kit = {"__name__": "trace"}, kb.code()["python"]
    exec(compile(kit["run"], "run.py", "exec"), scope)
    exec(compile(kit["trace"], "trace.py", "exec"), scope)
    return scope


def code(lc):
    """The Python the page shows for a problem: put together from an engine, or a solution of its own."""
    kit, r = kb.code()["python"], kb.recipes().get(lc)
    if not r:
        return kit["solutions"][int(lc)].strip("\n")
    engine = kb.engines()[r["engine"]]
    return "\n".join(line for line, *_ in knobs.assemble(kit["engines"][r["engine"]], r["knobs"], knobs.names_for(engine, r, kb.tests()[lc], kit)))


def cases(lc):
    rows = [line.rpartition(" -> ") for line in kb.tests()[lc]["cases"].strip().splitlines()]
    return [json.loads(args) for args, _, _ in rows]


def keeps(lc, marks, runs):
    """What the solution keeps its memory in, {name: kind}. Nothing but a few variables is {}."""
    tree, out = ast.parse(code(lc)), {}
    given = {arg.partition(":")[0] for arg in kb.tests()[lc]["args"]}
    looked = {ast.unparse(n.value) for n in ast.walk(tree) if isinstance(n, ast.Subscript) and isinstance(n.ctx, ast.Load) and not isinstance(n.slice, (ast.UnaryOp, ast.Slice))}
    for run in runs:
        for _, changed, _, _, calls, _ in run["frames"]:
            if any(a.partition("(")[0] == b.partition("(")[0] for a, b in zip(calls, calls[1:])):
                out["()"] = "calls"
            for name, v in changed.items():
                if name.startswith("@") or name in given or not isinstance(v, dict) or not v:
                    continue
                kind = next(iter(v))
                if kind == "list":
                    kind = "heap" if name in marks["heap"] else "stack" if name in marks["stack"] else "list" if name in looked else ""          # filled, but nobody looks into it
                if kind in ORDER:
                    out[name] = kind
    made = {n.func.id for n in ast.walk(tree) if isinstance(n, ast.Call) and isinstance(n.func, ast.Name)}
    if made & {"Counter", "defaultdict"} and "dict" not in out.values():
        out["Counter"] = "dict"
    if "answers" in out.values():
        out = {name: "dict" if kind == "answers" else kind for name, kind in out.items() if kind != "calls"}
    return out


def uses(lc, kept, runs):
    """Lines that work with the memory: {put, ask, drop: [numbers of lines]}."""
    lines, changed = code(lc).splitlines(), set()
    born = {next((f[0] for run in runs for f in run["frames"] if name in f[1]), 0) for name in kept}
    for run in runs:
        changed |= {line for line, names, *_ in run["frames"] if names.keys() & kept.keys()}
    out = {"put": [], "ask": [], "drop": []}
    for number, line in enumerate(lines, 1):
        text = line.strip()
        if number in born or not any(re.search(rf"(?<![\w.]){re.escape(name)}(?!\w)", text) for name in kept):
            continue
        if text.startswith("def "):                              # a function that remembers its answers: the decorator asks
            number, text = number - 1, lines[number - 2].strip()
            if not text.startswith("@"):
                continue
        kind = "ask" if number not in changed or text.startswith("for ") else "drop" if DROPS.search(text) else "put"
        out[kind].append(number)
    return out


@cache
def build():
    """{lc: {code, marks, climb, runs: [{args, frames, got}], keeps, uses}}. climb = the tiny inputs of the ladder, the simplest first."""
    out, tests, ladder = {}, kb.tests(), kb.ladder()
    for lc in map(str, kb.by_lc()):
        runs, marks, small = [], None, [step["args"] for step in ladder[lc]["steps"]]
        for args in small + cases(lc):
            t = tracer()["trace"](code(lc), tests[lc], json.loads(json.dumps(args)))
            assert "error" not in t, (lc, args, t)
            marks = t["marks"]
            runs.append({"args": args, "frames": t["frames"], "got": t["got"]})
        known, climb = keeps(lc, marks, runs), runs[:len(small)]
        short = [r for r in runs[len(small):] if 1 < len(r["frames"]) <= LONG][:RUNS]
        out[lc] = {"code": code(lc), "marks": marks, "climb": climb, "runs": short, "keeps": [kind for kind in ORDER if kind in known.values()], "uses": uses(lc, known, runs)}
    return out


if __name__ == "__main__":
    for lc, walk in build().items():
        print(f"{lc:>5} {', '.join(walk['keeps']) or 'few':24} {[len(r['frames']) for r in walk['runs']]}")
    print(len(json.dumps(build(), ensure_ascii=False, separators=(",", ":"))) // 1024, "KB")
