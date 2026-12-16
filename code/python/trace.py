"""Run a solution line by line and write down what every line did. Works after run.py: in the tests and on the page.

trace(source, spec, args) -> {"frames": [[line, changed, gone, asked, calls, gave], …], "marks": {…}, "got": answer}
A run that breaks has "error" in place of "got": the last frame is where it broke. Code that does not load gives only {"error": text}.
line     the line that has just run; everything else is how things stand after it
changed  {name: value} for the names that are new or different, gone = the names that are no more
asked    for if and while: [the condition with the values in place of the names, did it hold]; for a loop: ["", is there a next item]
calls    the calls that are open, when there is more than one or the solution is a class
gave     [function, what it has just returned], the line is the one that has called it
marks    what the code says about the names, see marks()
Values: numbers, strings, true, false and null as they are, the rest is {kind: …}, see Writer.show.
"""
import ast
import collections
import copy
import functools
import json
import sys
from math import inf

MOST = 400                                                       # frames; a longer run teaches nobody
SAFE = {"len", "min", "max", "abs", "sum", "int", "str", "sorted", "ceil"}


class Remembers(dict):
    """functools.cache with the answers in sight."""


def open_cache(found):
    def cache(f):
        memory = found.setdefault(f.__name__, Remembers())

        def ask(*args):
            key = args if len(args) > 1 else args[0]
            if key not in memory:
                memory[key] = f(*args)
            return memory[key]
        return ask
    return cache


class Writer:
    def __init__(self):
        self.nodes, self.at = [], {}

    def number(self, node):
        """The first node brings all it leads to: a tree row by row, a list from its head."""
        line = [node]
        for n in line:
            if id(n) not in self.at:
                self.at[id(n)] = len(self.nodes)
                self.nodes.append(n)
                line += [x for x in (getattr(n, "left", None), getattr(n, "right", None), getattr(n, "next", None)) if x is not None and id(x) not in self.at]
        return self.at[id(node)]

    def show(self, v, deep=0):
        if v is None or isinstance(v, (bool, int, str)):
            return v
        if isinstance(v, float):
            return {"num": "∞" if v == inf else "−∞" if v == -inf else f"{v:g}"}
        if hasattr(v, "val"):
            return {"node": self.number(v), "val": v.val}
        if deep > 3:
            return {"num": "…"}
        inner = lambda items: [self.show(x, deep + 1) for x in items]
        if isinstance(v, dict):
            return {"answers" if isinstance(v, Remembers) else "dict": [inner(pair) for pair in list(v.items())]}
        if isinstance(v, (set, frozenset)):
            return {"set": inner(sorted(v, key=repr))}
        if isinstance(v, collections.deque):
            return {"queue": inner(v)}
        if isinstance(v, (list, tuple)):
            return {"tuple" if isinstance(v, tuple) else "list": inner(v)}
        return None

    def chain(self):
        """Every list node: [value, number of the next one, number of the random one]."""
        ask = lambda node, name: None if getattr(node, name, None) is None else self.number(getattr(node, name))
        rows, i = [], 0
        while i < len(self.nodes):
            node = self.nodes[i]
            rows.append([node.val, ask(node, "next"), *([ask(node, "random")] if hasattr(node, "random") else [])])
            i += 1
        return rows


def marks(tree):
    """What the code says about its names.
    at     {array: [names that are places in it]}
    cell   {grid: [[row name, column name], …]}
    holds  {list of places: the array they are places of}
    span   [[left, right], …]: two places with a stretch between them
    stack, heap   lists used this way"""
    at, cell, holds, span, stack, heap, popped = {}, {}, {}, [], set(), set(), set()
    name = lambda n: n.id if isinstance(n, ast.Name) else f"self.{n.attr}" if isinstance(n, ast.Attribute) and isinstance(n.value, ast.Name) and n.value.id == "self" else None
    put = lambda box, key, value: key and value and value not in box.setdefault(key, []) and box[key].append(value)
    for n in ast.walk(tree):
        if isinstance(n, ast.Subscript):
            if isinstance(n.value, ast.Subscript):
                r, c = name(n.value.slice), name(n.slice)
                if r and c and name(n.value.value):
                    put(cell, name(n.value.value), [r, c])
            elif isinstance(n.slice, ast.Subscript) and name(n.slice.value) and name(n.value) and not isinstance(n.slice.slice, ast.Name):
                holds[name(n.slice.value)] = name(n.value)
            else:
                put(at, name(n.value), name(n.slice))
        if isinstance(n, ast.For) and isinstance(n.iter, ast.Call) and name(n.iter.func) == "enumerate":
            whole = n.iter.args[0].left if isinstance(n.iter.args[0], ast.BinOp) else n.iter.args[0]
            if isinstance(n.target, ast.Tuple):
                put(at, name(whole), name(n.target.elts[0]))
        pair = None
        if isinstance(n, ast.While):
            for test in n.test.values if isinstance(n.test, ast.BoolOp) else [n.test]:
                if isinstance(test, ast.Compare) and isinstance(test.ops[0], (ast.Lt, ast.LtE)):
                    pair = [name(test.left), name(test.comparators[0])]
        if isinstance(n, ast.BinOp) and isinstance(n.op, ast.Sub):
            pair = [name(n.right), name(n.left)]
        if pair and all(pair) and pair not in span:
            span.append(pair)
        if isinstance(n, ast.Call):
            if isinstance(n.func, ast.Attribute) and n.func.attr == "pop" and not n.args:
                popped.add(name(n.func.value))
            if name(n.func) in ("heappush", "heappop", "heapify") and n.args:
                heap.add(name(n.args[0]))
    places = {x for names in at.values() for x in names}
    return {"at": at, "cell": cell, "holds": holds, "span": [p for p in span if set(p) <= places], "stack": sorted(popped - {None} - heap), "heap": sorted(heap - {None})}


def safe(node):
    """Reading this changes nothing."""
    for n in ast.walk(node):
        if isinstance(n, ast.Call) and not (isinstance(n.func, ast.Name) and n.func.id in SAFE or isinstance(n.func, ast.Attribute) and n.func.attr in ("get", "isalnum", "lower", "values")):
            return False
        if isinstance(n, (ast.GeneratorExp, ast.ListComp, ast.NamedExpr, ast.Lambda)):
            return False
    return True


class Put(ast.NodeTransformer):
    """A call that has already answered becomes its answer: it must not run twice."""
    def __init__(self, known):
        self.known = known

    def visit_Call(self, n):
        name = n.func.id if isinstance(n.func, ast.Name) else ""
        return ast.copy_location(ast.Constant(self.known[name]), n) if name in self.known else self.generic_visit(n)


def ask(test, names, known):
    """The condition with values in place of the names, as far as Python itself would read it."""
    test = Put(known).visit(copy.deepcopy(test))

    def value(n):
        if not safe(n) or any(isinstance(x, ast.Subscript) and isinstance(eval(compile(ast.Expression(x.value), "c", "eval"), names), collections.defaultdict) for x in ast.walk(n)):
            raise ValueError
        return eval(compile(ast.Expression(n), "c", "eval"), names)

    def text(v):
        if isinstance(v, dict):
            return "{" + ", ".join(f"{text(k)}: {text(x)}" for k, x in v.items()) + "}"
        if isinstance(v, (list, collections.deque, set, tuple)):
            return ("(%s)" if isinstance(v, tuple) else "[%s]") % ", ".join(map(text, v))
        return repr(v) if isinstance(v, str) else "∞" if v == inf else "−∞" if v == -inf else text(v.val) if hasattr(v, "val") else str(v)

    signs = {ast.Lt: "<", ast.LtE: "≤", ast.Gt: ">", ast.GtE: "≥", ast.Eq: "=", ast.NotEq: "≠", ast.In: "in", ast.NotIn: "not in", ast.Is: "is", ast.IsNot: "is not"}

    def read(n):
        if isinstance(n, ast.BoolOp):
            parts, both = [], isinstance(n.op, ast.And)
            for part in n.values:
                parts.append(read(part))
                if bool(value(part)) != both:
                    break
            return (" and " if both else " or ").join(parts)
        if isinstance(n, ast.UnaryOp) and isinstance(n.op, ast.Not):
            return "not " + read(n.operand)
        if isinstance(n, ast.Compare):
            out = text(value(n.left))
            for op, right in zip(n.ops, n.comparators):
                out += f" {signs[type(op)]} {text(value(right))}"
            return out
        return text(value(n))

    try:
        said = read(test)
        return said if len(said) < 80 else ""
    except Exception:
        return ""


def trace(source, spec, args):
    memories, frames, writer = {}, [], Writer()
    try:
        tree = ast.parse(source)
    except SyntaxError as error:
        return {"error": explain(error)}
    tests, bodies, quiet = {}, {}, set()
    for n in ast.walk(tree):
        if isinstance(n, (ast.If, ast.While, ast.For)):
            tests[n.lineno] = None if isinstance(n, ast.For) else n.test
            bodies[n.lineno] = (n.body[0].lineno, n.body[-1].end_lineno)
        if isinstance(n, (ast.FunctionDef, ast.Nonlocal, ast.Import, ast.ImportFrom)):
            quiet |= {n.lineno, *(d.lineno for d in getattr(n, "decorator_list", []))}
    starts = {line: n.lineno for n in ast.walk(tree) if isinstance(n, ast.stmt) and not hasattr(n, "body") for line in range(n.lineno, n.end_lineno + 1)}
    real, functools.cache = functools.cache, open_cache(memories)
    stack, last, shown, broken = [], None, {}, False

    def now():
        seen = {}
        for frame, _ in stack:
            for name, v in frame.f_locals.items():
                if name == "self":
                    if isinstance(v, dict):
                        seen["self"] = writer.show(v)
                    seen |= {f"self.{k}": writer.show(x) for k, x in vars(v).items()}
                elif not callable(v) and not name.startswith("."):
                    seen[name] = writer.show(v)
        seen |= {name: writer.show(m) for name, m in memories.items()}
        if any(hasattr(n, "next") for n in writer.nodes):
            seen["@nodes"] = writer.chain()
        return seen

    def close(line=None, inside=False):
        """The state after the last line, when the next one is about to run. inside = it has only called a function."""
        nonlocal last, shown
        if last is None:
            return
        after = now()
        row = last
        row[1] = {k: v for k, v in after.items() if k not in shown or shown[k] != v}
        row[2] = [k for k in shown if k not in after]
        shown, last = after, None
        if row[0] in bodies:
            first, end = bodies[row[0]]
            row[3] = None if inside else [row[3] or "", line is not None and first <= line <= end]
        row[4] = [label for _, label in stack] if len(stack) > 1 or "class" in spec else []

    def begin(line, frame, known={}):
        nonlocal last
        if len(frames) >= MOST:
            raise OverflowError("too long to show")
        test = tests.get(line)
        names = {**frame.f_globals, **{k: v for f, _ in stack for k, v in f.f_locals.items()}}
        last = [line, {}, [], ask(test, names, known) if test is not None else None, [], None]
        frames.append(last)

    def watch(frame, event, arg):
        nonlocal broken
        code = frame.f_code
        if code.co_filename != "solution.py" or code.co_name.startswith("<"):
            return None
        if event == "call":
            given = [frame.f_locals[k] for k in code.co_varnames[:code.co_argcount] if k != "self"]
            label = lambda v: str(v.val) if hasattr(v, "val") else "…" if isinstance(v, (list, dict)) and len(str(v)) > 12 else repr(v)
            close(inside=True)
            stack.append((frame, f"{code.co_name}({', '.join(map(label, given))})"))
            return watch
        broken = event == "exception" or broken and event == "return"
        line = starts.get(frame.f_lineno, frame.f_lineno)
        if event == "line" and line not in quiet:
            close(line)
            begin(line, frame)
        if event == "return":
            close()
            stack.pop()
            if stack and code.co_name != "__init__" and not broken:              # back on the line that has called
                begin(starts.get(stack[-1][0].f_lineno, stack[-1][0].f_lineno), stack[-1][0], {code.co_name: arg})
                last[5] = [code.co_name, writer.show(arg)]
        return watch

    try:
        names = load(source, spec)
        functools.cache = real
        sys.settrace(watch)
        try:
            end = {"got": call(names, spec, args)}
        finally:
            sys.settrace(None)
    except Exception as error:
        end = {"error": explain(error)}
    finally:
        functools.cache = real
    return {"frames": frames, "marks": marks(tree), **end}


def trace_json(source, spec, args):
    return json.dumps(trace(source, json.loads(spec), json.loads(args)), ensure_ascii=False)
