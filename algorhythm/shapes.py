"""The form the input takes before the solution: a tiny example before and after, and how well phrases ask for it.

    python3 -m algorhythm.shapes         phrases against LeetCode tags, on the training problems
"""
import ast
import json
import re

from . import kb
from .ladder import RUN


def view(lc):
    """[input, the same input in the new form], both as text. The code is code/python/shapes.toml."""
    args = json.loads(kb.samples()[lc])
    names = dict(zip((a.partition(":")[0] for a in kb.tests()[lc]["args"]), args))
    before = ", ".join(f"{name} = {value!r}" for name, value in names.items())
    scope = {}
    exec(RUN.PRELUDE, scope)
    scope |= names
    tree = ast.parse(kb.code()["python"]["shapes"][lc].strip())
    last = tree.body.pop()
    exec(compile(tree, "shape", "exec"), scope)
    return [before, repr(eval(compile(ast.Expression(last.value), "shape", "eval"), scope))]


def views():
    return {lc: view(lc) for lc in kb.samples()}


def score(rows):
    """{shape: [problems with the phrase, of them with the tag, problems with the tag, all problems]}"""
    out = {}
    for name, rule in kb.shapes().items():
        if "tag" in rule:
            found = [bool(re.search(rule["re"], r["text"], re.I | re.A)) for r in rows]
            tagged = [rule["tag"] in r["tags"] for r in rows]
            out[name] = [sum(found), sum(f and t for f, t in zip(found, tagged)), sum(tagged), len(rows)]
    return out


def main():
    from . import corpus
    from .mine import is_dev
    for name, (found, right, tagged, n) in score([r for r in corpus.load() if is_dev(r)]).items():
        print(f"{name:8} {right}/{found} phrases are right, {right}/{tagged} tags are found, the tag is on {tagged / n:.0%} of all")


if __name__ == "__main__":
    main()
