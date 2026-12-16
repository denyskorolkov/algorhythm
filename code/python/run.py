"""Run a solution against test cases. The same file works in the tests (CPython) and on the page (Pyodide).

check(source, spec, cases, reference) -> {"rows": [{ok, got, want, error, printed}, …]}, one row per case,
or {"error": text} when the code does not even load.
spec and cases come from kb/tests.toml, the kinds of values are explained there.
"""
import contextlib
import io
import json
import traceback

# What a solution may use without importing it.
PRELUDE = """
import bisect, collections, functools, heapq, itertools, math
from bisect import bisect_left, bisect_right
from collections import Counter, OrderedDict, defaultdict, deque
from functools import cache
from heapq import heapify, heappop, heappush
from itertools import accumulate
from math import ceil, inf
"""


class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val, self.left, self.right = val, left, right


class ListNode:
    def __init__(self, val=0, next=None):
        self.val, self.next = val, next


class Node:
    def __init__(self, val=0, next=None, random=None):
        self.val, self.next, self.random = val, next, random


def chain(nodes):
    for a, b in zip(nodes, nodes[1:]):
        a.next = b
    return nodes[0] if nodes else None


def build(kind, value):
    """JSON -> what the solution receives."""
    if kind == "tree":
        nodes = [None if v is None else TreeNode(v) for v in value]
        children = iter(nodes[1:])
        for node in filter(None, nodes):
            node.left, node.right = next(children, None), next(children, None)
        return nodes[0] if nodes else None
    if kind == "list":
        return chain([ListNode(v) for v in value])
    if kind == "cycle":
        values, back = value
        nodes = [ListNode(v) for v in values]
        head = chain(nodes)
        if back >= 0:
            nodes[-1].next = nodes[back]
        return head
    if kind == "random":
        nodes = [Node(v) for v, _ in value]
        for node, (_, to) in zip(nodes, value):
            node.random = None if to is None else nodes[to]
        return chain(nodes)
    return value


def walk(head, limit=10_000):
    nodes = []
    while head is not None:
        nodes.append(head)
        head = head.next
        if len(nodes) > limit:
            raise ValueError("the returned list never ends")
    return nodes


def show(kind, value, given):
    """What the solution returned -> JSON."""
    if kind == "list":
        return [node.val for node in walk(value)]
    if kind == "random":
        nodes, old = walk(value), {id(n) for n in walk(given)}
        if any(id(n) in old for n in nodes):
            raise ValueError("the copy reuses nodes of the original list")
        at = {id(n): i for i, n in enumerate(nodes)}
        if any(n.random is not None and id(n.random) not in at for n in nodes):
            raise ValueError("random points outside the copy")
        return [[n.val, None if n.random is None else at[id(n.random)]] for n in nodes]
    return json.loads(json.dumps(value, allow_nan=False, default=lambda v: list(v) if hasattr(v, "__iter__") else repr(v)))


def same(got, want, order):
    if order and isinstance(got, list) and isinstance(want, list):
        inner = (lambda v: sorted(v, key=repr) if isinstance(v, list) else v) if order == "deep" else (lambda v: v)
        got, want = (sorted(map(inner, v), key=repr) for v in (got, want))
    return got == want


def call(names, spec, args):
    if "class" in spec:
        (_, *first), *calls = args
        thing = names[spec["class"]](*first)
        return [None] + [show("", getattr(thing, name)(*rest), None) for name, *rest in calls]
    kinds = [a.partition(":")[2].strip() for a in spec["args"]]
    values = [build(kind, v) for kind, v in zip(kinds + [""] * len(args), args)]
    got = names[spec["name"]](*values)
    if spec.get("gives") == "first":
        return show("", values[0], None)
    return show(spec.get("gives", ""), got, values[0] if values else None)


def load(source, spec):
    names = {"__name__": "solution", "TreeNode": TreeNode, "ListNode": ListNode, "Node": Node}
    exec(PRELUDE, names)
    exec(compile(source, "solution.py", "exec"), names)
    wanted = spec.get("class") or spec["name"]
    if wanted not in names:
        raise NameError(f"the code does not define {wanted}")
    return names


def explain(error):
    """KeyError: 3 (line 4), where the line is a line of the solution."""
    lines = [f.lineno for f in traceback.extract_tb(error.__traceback__) if f.filename == "solution.py"]
    line = error.lineno if isinstance(error, SyntaxError) else lines[-1] if lines else None
    said = error.msg if isinstance(error, SyntaxError) else str(error)
    return f"{type(error).__name__}: {said}" + (f" (line {line})" if line else "")


def check(source, spec, cases, reference=""):
    try:
        load(source, spec)
    except Exception as error:
        return {"error": explain(error)}
    rows = []
    for case in cases:
        row, printed = {"ok": False}, io.StringIO()
        fresh = lambda: json.loads(json.dumps(case["args"]))        # a solution may change its input
        try:
            row["want"] = case["want"] if "want" in case else call(load(reference, spec), spec, fresh())
            with contextlib.redirect_stdout(printed):
                row["got"] = call(load(source, spec), spec, fresh())
            row["ok"] = same(row["got"], row["want"], spec.get("order"))
        except Exception as error:
            row["error"] = explain(error)
        row["printed"] = printed.getvalue().rstrip()[:2000]
        rows.append(row)
    return {"rows": rows}


def check_json(source, spec, cases, reference):
    return json.dumps(check(source, json.loads(spec), json.loads(cases), reference))
