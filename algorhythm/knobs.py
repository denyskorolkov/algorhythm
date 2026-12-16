"""A problem = a shared engine + a value for every knob. Three moves: read the knobs, glue the code, find the neighbours.

    python3 -m algorhythm.knobs          how well phrases turn the knobs, on the training problems

web/knobs.js makes the same three moves on the page. tests/test_knobs.py checks that both give equal answers.
"""
import re
from collections import Counter

from . import kb

SLOT = re.compile(r"<<([\w.-]+)>>")
ALONE = re.compile(r"(\s*)<<([\w.-]+)>>")


def tune(text, engine):
    """{knob: {value, how}}. how = phrase (with the places, at), needs (with the knob that asked, by) or usual.
    A knob that nothing turned is not in the answer."""
    knobs, out = engine["knobs"], {}
    for knob, values in knobs.items():                               # 1. phrases turn knobs
        for value, rule in values.items():
            at = [m.span() for m in re.finditer(rule["re"], text, re.I | re.A)] if "re" in rule else []
            if at:
                out[knob] = {"value": value, "how": "phrase", "at": at}
                break
    for knob in reversed(knobs):                                     # 2. some values cannot live without others
        needs = knobs[knob][out[knob]["value"]].get("needs", {}) if knob in out else {}
        for other, value in needs.items():
            if out.get(other, {}).get("value") != value:
                out[other] = {"value": value, "how": "needs", "by": knob}
    for knob, values in knobs.items():                               # 3. the rest stay as usual, if there is a usual
        usual = next((value for value, rule in values.items() if rule.get("usual")), None)
        if knob not in out and usual:
            out[knob] = {"value": usual, "how": "usual"}
    return {knob: out[knob] for knob in knobs if knob in out}


def assemble(parts, chosen, names):
    """[(line, knob it came from, or None for the shared code, every knob that wrote a part of it)].
    parts: the engine in code/*/engines.toml"""
    def part(path, owner):
        if isinstance(parts.get(path), str):                                 # body, visit: the shared code in pieces
            return parts[path], None
        if "." not in path:
            return names[path], owner
        knob, name = path.split(".")
        return parts[knob][chosen.get(knob, "blank")].get(name, ""), knob

    def lines(text, owner, every):
        for line in text.strip("\n").split("\n"):
            alone = ALONE.fullmatch(line)
            if alone:
                inner, who = part(alone[2], owner)
                if inner:
                    yield from ((alone[1] + more if more else more, *knobs) for more, *knobs in lines(inner, who, [who] if who else []))
                continue
            mine, all_ = owner, every
            while slot := SLOT.search(line):
                inner, who = part(slot[1], mine)
                if inner:                                                # an empty part writes nothing
                    mine, all_ = who, all_ if who in all_ or not who else [*all_, who]
                line = line[:slot.start()] + inner + line[slot.end():]
            yield line, mine, all_

    out = list(lines(parts["code"], None, []))
    return [row for i, row in enumerate(out) if row[0] or (i and out[i - 1][0])]      # a function that is not there leaves no gap


def written(name, args, gives, kit):
    """A call the way the code language writes it: two_sum and int[] may be twoSum and number[]."""
    spell = lambda word: re.sub(r"_(\w)", lambda m: m[1].upper(), word) if kit.get("names") == "camel" else word
    typed = lambda kind: re.sub(r"^\w+", lambda m: kit.get("types", {}).get(m[0], m[0]), kind or "nothing", flags=re.A)
    args = [kit["stub"]["arg"].replace("{name}", spell(arg)).replace("{type}", typed(kind)) for arg, _, kind in (a.partition(": ") for a in args)]
    return {"name": spell(name), "args": ", ".join(args), "gives": typed(gives)}


def names_for(engine, recipe, spec, kit):
    """What the code calls things: the problem's own names over the usual ones."""
    gives = "" if spec.get("gives") == "first" else spec.get("gives")
    return engine["names"] | recipe["names"] | written(spec["name"], spec["args"], gives, kit)


def neighbours(engine, chosen, recipes, me=None):
    """[(lc, knobs that differ)], the closest first. A knob that is not turned yet differs from everything."""
    out = [(lc, [k for k in engine["knobs"] if chosen.get(k) != r["knobs"][k]]) for lc, r in recipes.items() if lc != me]
    return sorted(out, key=lambda pair: (len(pair[1]), int(pair[0])))


def score(rows, name="window", usual=True):
    """Phrases against labels set by hand. For every knob:
    right, wrong, silent   problems where one of our values is the answer
    hush, false            problems where none of them is: the phrases kept quiet, or turned the knob anyway
    usual=False leaves out the values nobody asked for: only what a phrase said counts."""
    engine, labels = kb.engines()[name], kb.labels()[name]
    out = {knob: Counter() for knob in engine["knobs"]}
    for row in rows:
        if str(row["id"]) not in labels:
            continue
        got = {knob: g for knob, g in tune(row["text"], engine).items() if usual or g["how"] != "usual"}
        for knob, want in zip(engine["knobs"], labels[str(row["id"])].split(), strict=True):
            have = got.get(knob, {}).get("value")
            out[knob][("false" if have else "hush") if want == "-" else "silent" if not have else "right" if have == want else "wrong"] += 1
    return {knob: {k: c[k] for k in ("right", "wrong", "silent", "hush", "false")} for knob, c in out.items()}


def whole(name):
    """[problems whose every knob has a right value in our code, all labelled problems] of an engine"""
    lines = [line.split() for line in kb.labels()[name].values()]
    return [sum("-" not in line for line in lines), len(lines)]


def main():
    from . import corpus
    from .mine import is_dev
    rows = [r for r in corpus.load() if is_dev(r)]
    for knob, cells in score(rows).items():
        print(f"{knob:10}", cells)


if __name__ == "__main__":
    main()
