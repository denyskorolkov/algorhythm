"""The bones of a solution, read from its code: loops, what is inside what, and on which condition.

    python3 -m algorhythm.outline        print them for every recipe

Nobody writes this by hand, so it cannot disagree with the code. One row is [depth, kind, key, knobs]:
kind   each = a for loop, while = a while loop, fold = a loop inside sum(), min() or max(),
       if = a condition, self = the function calls itself, twice = the code below runs twice
key    the words for it in lang/*/outline.toml: frame-N for the N-th row of the shared code, or the knobs that wrote it
knobs  who wrote the line, empty for the shared code
A loop inside a helper function stands where the function is called. Lists that only prepare the input are left out.
"""
import ast
from collections import Counter
from functools import cache

from . import kb, knobs

LOOPS = {"each", "while", "fold"}


def rows(code, owners):
    tree = ast.parse(code)
    helpers = {n.name: n for n in ast.walk(tree) if isinstance(n, ast.FunctionDef)}
    calls = lambda node: [c.func.id for c in ast.walk(node) if isinstance(c, ast.Call) and isinstance(c.func, ast.Name) and c.func.id in helpers]
    often, out, done = Counter(calls(tree)), [], set()

    def add(depth, kind, node):
        out.append((depth, kind, node.lineno, tuple(owners[node.lineno - 1])))

    def walk(node, depth, inside):
        for child in ast.iter_child_nodes(node):
            if isinstance(child, ast.FunctionDef):                       # told at the place where it is called
                continue
            if isinstance(child, (ast.For, ast.While, ast.If)):
                if isinstance(child, ast.If):                            # a function that the condition asks works before it
                    walk(ast.Module([ast.Expr(child.test)], []), depth, inside)
                add(depth, {"For": "each", "While": "while", "If": "if"}[type(child).__name__], child)
                walk(ast.Module(child.body + child.orelse, []), depth + 1, inside)
                continue
            if isinstance(child, ast.Call) and isinstance(child.func, ast.Name):
                name = child.func.id
                if name in inside:
                    if ("self", child.lineno) not in done:
                        done.add(("self", child.lineno))
                        add(depth, "self", child)
                elif name in helpers and name not in done:
                    done.add(name)
                    recursive = name in calls(helpers[name])
                    if often[name] > 1 and not recursive:
                        add(depth, "twice", child)
                    walk(helpers[name], depth + (often[name] > 1 and not recursive), {*inside, name} if recursive else inside)
                elif name in ("sum", "min", "max") and child.args and isinstance(child.args[0], ast.GeneratorExp):
                    add(depth, "fold", child)
                    walk(child.args[0], depth + 1, inside)
                    continue
            walk(child, depth, inside)

    walk(helpers[next(n.name for n in reversed(tree.body) if isinstance(n, ast.FunctionDef))], 0, set())
    return out


@cache
def read(lc):
    """Rows of a recipe as they stand in the code: (depth, kind, line, knobs)."""
    r, kit = kb.recipes()[lc], kb.code()["python"]
    engine = kb.engines()[r["engine"]]
    code = knobs.assemble(kit["engines"][r["engine"]], r["knobs"], knobs.names_for(engine, r, kb.tests()[lc], kit))
    # The same order of knobs as in the engine, so that the key does not depend on how the line was glued.
    return rows("\n".join(line for line, *_ in code), [[k for k in engine["knobs"] if k in every] for _, _, every in code])


def lines(lc):
    return [line for _, _, line, _ in read(lc)]


@cache
def build():
    """{lc: [[depth, kind, key, knobs], …]}"""
    out = {}
    for lc, r in kb.recipes().items():
        seen, out[lc] = Counter(), []
        for depth, kind, _, who in read(lc):
            name = "_".join(f"{k}-{r['knobs'][k]}" for k in who) or "frame"
            seen[name] += 1
            out[lc].append([depth, kind, f"{name}-{seen[name]}", list(who)])
    return out


def shape(outline):
    """(loops, how deep they stand in each other, does the function call itself)"""
    best, open_ = 0, []
    for depth, kind, *_ in outline:
        while open_ and open_[-1] >= depth:
            open_.pop()
        if kind in LOOPS:
            open_.append(depth)
            best = max(best, len(open_))
    return sum(kind in LOOPS for _, kind, *_ in outline), best, any(kind == "self" for _, kind, *_ in outline)


def main():
    for lc, outline in build().items():
        print(lc, kb.recipes()[lc]["engine"], shape(outline))
        for depth, kind, key, _ in outline:
            print("   " + "  " * depth, kind, key)


if __name__ == "__main__":
    main()
