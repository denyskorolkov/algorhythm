"""The way from the simplest input to the whole problem, found by running the code.

    python3 -m algorhythm.ladder         rebuilds kb/ladder.json and kb/freedom.json

Ladder. Take the working code and drop one line. Go through all tiny inputs, the smallest first, until the answer
breaks: that input is the simplest one that needs the line. The inputs found this way are the steps.

Freedom. Shuffle the items of the input, or drop the repeats. If the answer never changes, the order (or the repeats)
means nothing, and you may bring the input to a form you like. If it changes, the smallest counterexample is kept.
"""
import ast
import importlib.util
import itertools
import json
import random
import tomllib

from . import kb, knobs

CAP, TICKS = 60_000, 3_000          # inputs to look at; turns of a loop before we call it endless


def runner():
    spec = importlib.util.spec_from_file_location("run", kb.ROOT / "code" / "python" / "run.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


RUN = runner()


# ---------- tiny inputs ----------
def trees(size):
    """Level order, null for a missing child: every shape of up to that many nodes, numbered from 1."""
    out = [[]]
    for n in range(1, size + 1):
        for holes in itertools.product((0, 1), repeat=2 * n):
            if sum(holes) != n - 1:
                continue
            line, nodes = [1], 1
            for i, there in enumerate(holes):                 # the child exists only if its parent does
                if i // 2 >= nodes:
                    break
                nodes += there
                line.append(nodes if there else None)
            else:
                while line[-1] is None:
                    line.pop()
                out.append(line)
    return out


def domain(rule):
    if "of" in rule:
        return rule["of"]
    if "tree" in rule:
        return trees(rule["tree"])
    if "grid" in rule:
        return [[list(flat[r * cols:(r + 1) * cols]) for r in range(rows)] for rows in range(1, rule["rows"] + 1)
                for cols in range(1, rule["cols"] + 1) for flat in itertools.product(rule["grid"], repeat=rows * cols)]
    items = rule.get("list") or rule["text"]
    lines = (line for n in range(rule.get("from", 0), rule["upto"] + 1) for line in itertools.product(items, repeat=n))
    return ["".join(line) for line in lines] if "text" in rule else [list(line) for line in lines]


def weight(value):
    """How simple an input is: fewer values first, then smaller ones."""
    if isinstance(value, (list, tuple)):
        parts = [weight(v) for v in value]
        return 1 + sum(p[0] for p in parts), sum(p[1] for p in parts)
    if isinstance(value, str):
        return 1 + len(value), len(set(value))
    return 1, 0 if value is None else abs(value) + (value < 0) / 2


def inputs(rule, spec):
    """Every allowed tiny input, the simplest first."""
    if "calls" in rule:
        every = ([first, *rest] for n in range(1, rule["upto"] + 1) for first in rule["calls"] for rest in itertools.product(rule["then"], repeat=n))
        names = lambda args: {"calls": args}
    else:
        every = map(list, itertools.product(*map(domain, rule["args"])))
        names = lambda args: dict(zip((a.partition(":")[0] for a in spec["args"]), args))
    allowed = compile(rule.get("where", "True"), "where", "eval")
    found = [args for args in itertools.islice(every, CAP) if eval(allowed, names(args))]
    text = json.dumps(found).replace('"none"', "null")        # TOML has no null
    return sorted(json.loads(text), key=lambda args: (*weight(args), json.dumps(args)))


# ---------- running ----------
class Endless(Exception):
    pass


class Ticks(ast.NodeTransformer):
    """A counter at the start of every loop and function: an endless loop must end."""
    def tick(self, node):
        self.generic_visit(node)
        node.body.insert(0, ast.parse("_tick()").body[0])
        return node

    visit_While = visit_For = visit_FunctionDef = tick


def ready(tree, spec):
    """The code as a function of args. It starts fresh every time, the way the page runs it."""
    tree = ast.fix_missing_locations(Ticks().visit(ast.parse(ast.unparse(tree))))
    left = [0]

    def tick():
        left[0] -= 1
        if left[0] < 0:
            raise Endless

    names = {"TreeNode": RUN.TreeNode, "ListNode": RUN.ListNode, "Node": RUN.Node, "_tick": tick}
    exec(RUN.PRELUDE, names)
    exec(compile(tree, "solution.py", "exec"), names)

    def run(args):
        left[0] = TICKS
        try:
            return RUN.call(names, spec, json.loads(json.dumps(args)))
        except Endless:
            return Endless
        except Exception as error:
            return type(error)
    return run


def simpler(node):
    """What an expression could be if it were simpler: one of its own parts, or a border moved by one."""
    if isinstance(node, ast.BinOp):
        yield from (node.left, node.right)
    if isinstance(node, ast.BoolOp) and len(node.values) == 2:
        yield from node.values
    if isinstance(node, ast.IfExp):
        yield from (node.body, node.orelse)
    if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in ("max", "min", "sorted", "set") and node.args:
        yield from node.args[:2]
    if isinstance(node, ast.Dict) and node.keys:
        yield ast.Dict([], [])
    if isinstance(node, ast.Compare) and type(node.ops[0]) in BORDERS:
        yield ast.Compare(node.left, [BORDERS[type(node.ops[0])](), *node.ops[1:]], node.comparators)


BORDERS = {ast.Lt: ast.LtE, ast.LtE: ast.Lt, ast.Gt: ast.GtE, ast.GtE: ast.Gt}


def cuts(tree):
    """Every way to make the code simpler: (line, how to do it). One statement less, or one expression simpler."""
    for node in ast.walk(tree):
        for field, value in ast.iter_fields(node):
            block = value if isinstance(value, list) else None
            for i, child in enumerate(block if block is not None else [value]):
                if isinstance(child, ast.stmt) and not isinstance(node, ast.Module) and not isinstance(child, (ast.FunctionDef, ast.Nonlocal, ast.Pass)):
                    yield child.lineno, block, i, ast.Pass()
                if isinstance(child, ast.expr):
                    for other in simpler(child):
                        yield child.lineno, block if block is not None else node, i if block is not None else field, other


def simplified(source):
    """[(line, the code made simpler in that line)]"""
    for n in range(sum(1 for _ in cuts(ast.parse(source)))):
        tree = ast.parse(source)
        line, home, at, other = next(itertools.islice(cuts(tree), n, None))
        if isinstance(home, list):
            home[at] = other
        else:
            setattr(home, at, other)
        yield line, tree


def own_code(lc):
    """The glued code when there is a recipe, the ready solution otherwise."""
    kit, recipe = kb.code()["python"], kb.recipes().get(lc)
    if not recipe:
        return kit["solutions"][int(lc)]
    engine = kb.engines()[recipe["engine"]]
    names = knobs.names_for(engine, recipe, kb.tests()[lc], kit)
    return "\n".join(line for line, *_ in knobs.assemble(kit["engines"][recipe["engine"]], recipe["knobs"], names))


def climb(source, rule, spec):
    """{steps: [{args, want, lines}], idle: lines that can be simpler and no tiny input notices, tried: how many inputs}"""
    run, order = ready(ast.parse(source), spec), spec.get("order")
    tries = [(args, run(args)) for args in inputs(rule, spec)]
    bad = [(args, want) for args, want in tries if isinstance(want, type)]
    assert not bad, f"the code itself breaks: {bad[:2]}"
    need, idle = {}, set()
    for line, tree in simplified(source):
        try:
            without = ready(tree, spec)
        except SyntaxError:                                    # nonlocal without its variable
            continue
        for i, (args, want) in enumerate(tries):
            got = without(args)
            if isinstance(got, type) or not RUN.same(got, want, order):
                need.setdefault(i, set()).add(line)
                break
        else:
            idle.add(line)
    steps = [{"args": tries[i][0], "want": tries[i][1], "lines": sorted(lines)} for i, lines in sorted(need.items())]
    return {"steps": steps, "idle": sorted(idle), "tried": len(tries)}


# ---------- freedom ----------
def free(source, rule, spec):
    """{order: true | counterexample, copies: ...}. A counterexample is [input, answer, changed input, answer]."""
    run, order, at = ready(ast.parse(source), spec), spec.get("order"), rule.get("shuffle")
    if not at:
        return {}
    allowed = {json.dumps(args): run(args) for args in inputs(rule, spec)}
    joined = lambda items, old: "".join(items) if isinstance(old, str) else list(items)

    def changed(args, kind):
        rows = list(zip(*(args[i] for i in at)))
        if kind == "order":
            return itertools.permutations(rows)
        seen = {json.dumps(row): row for row in rows}
        return [list(seen.values())] if len(seen) < len(rows) else []

    out = {}
    for kind in ("order", "copies"):
        out[kind], tried = True, 0
        for key, want in allowed.items():
            args = json.loads(key)
            for rows in changed(args, kind):
                other = list(args)
                for i, column in zip(at, zip(*rows)):
                    other[i] = joined(column, args[i])
                got = allowed.get(json.dumps(other))
                if got is None:                                # the statement does not allow such an input
                    continue
                tried += 1
                if not RUN.same(got, want, order):
                    out[kind] = [args, want, other, got]
                    break
            if out[kind] is not True:
                break
        if out[kind] is True:                                  # tiny inputs agree, now the real tests
            luck = random.Random(0)
            for case in kb.cases(spec["cases"]):
                rows = list(zip(*(case["args"][i] for i in at)))
                seen = {json.dumps(row): row for row in rows}
                for _ in range(100 if kind == "order" else len(seen) < len(rows)):
                    other = list(case["args"])
                    mixed = luck.sample(rows, len(rows)) if kind == "order" else list(seen.values())
                    for i, column in zip(at, zip(*mixed)):
                        other[i] = joined(column, other[i])
                    got = run(other)
                    tried += 1
                    if out[kind] is True and not RUN.same(got, case["want"], order):
                        out[kind] = [case["args"], case["want"], other, got]
        if not tried:
            del out[kind]                                      # nothing to compare, so nothing to claim
    return out


def main():
    rules = tomllib.loads((kb.KB / "ladder.toml").read_text(encoding="utf-8"))
    ladders, freedom = {}, {}
    for lc, spec in kb.tests().items():
        source = own_code(lc)
        ladders[lc] = climb(source, rules[lc], spec)
        freedom[lc] = free(source, rules[lc], spec)
        print(lc, ladders[lc]["tried"], "inputs,", len(ladders[lc]["steps"]), "steps,", len(ladders[lc]["idle"]), "idle;", freedom[lc], flush=True)
    for name, table in (("ladder", ladders), ("freedom", {lc: f for lc, f in freedom.items() if f})):
        rows = ",\n".join(f' "{lc}": {json.dumps(row, ensure_ascii=False)}' for lc, row in table.items())
        (kb.KB / f"{name}.json").write_text("{\n" + rows + "\n}\n", encoding="utf-8")


if __name__ == "__main__":
    main()
