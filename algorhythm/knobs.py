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
    """[(line, knob it came from, or None for the shared code)].   parts: the engine in code/*/engines.toml"""
    def part(path, owner):
        if path == "body":
            return parts["body"], None
        if "." not in path:
            return names[path], owner
        knob, name = path.split(".")
        return parts[knob][chosen.get(knob, "blank")].get(name, ""), knob

    def lines(text, owner):
        for line in text.strip("\n").split("\n"):
            alone = ALONE.fullmatch(line)
            if alone:
                inner, who = part(alone[2], owner)
                if inner:
                    yield from ((alone[1] + more if more else more, knob) for more, knob in lines(inner, who))
                continue
            mine = owner
            while slot := SLOT.search(line):
                inner, mine = part(slot[1], mine)
                line = line[:slot.start()] + inner + line[slot.end():]
            yield line, mine

    out = list(lines(parts["code"], None))
    return out[next(i for i, (line, _) in enumerate(out) if line):]      # no function above the code: no gap either


def functions(parts, chosen, names):
    """The same recipe as one loop and the functions it calls: [(line, knob, is it the loop)].
    The knob of a function this problem does not need is "idle".   parts: the engine in code/*/functions.toml"""
    write = lambda text: assemble(parts | {"code": text}, chosen, names)
    body = {name: parts[knob][chosen[knob]].get(name) for name, knob in parts["calls"].items()}
    owner = {name: knob if body[name] else "idle" for name, knob in parts["calls"].items()}
    out = []
    for line in parts["loop"].strip("\n").split("\n"):
        called = next((name for name in owner if re.search(rf"\b{name}\(", line)), None)
        out.append((line, owner.get(called), True))
    out.append(("", None, False))
    for line, knob in assemble(parts, chosen, names | {"functions": "@"}):
        if line.strip() != "@":
            out.append((line, knob, False))
            continue
        for i, name in enumerate(owner):
            inner = [parts["indent"] + more for more, _ in write(body[name] or parts["idle"][name])]
            block = [""] * (i > 0) + [write(parts["head"][name])[0][0], *inner] + [parts["tail"]] * bool(parts["tail"])
            out += [(more and line[:-1] + more, owner[name] if more else None, False) for more in block]
    return out


def written(name, args, gives, kit):
    """A call the way the code language writes it: two_sum and int[] may be twoSum and number[]."""
    spell = lambda word: re.sub(r"_(\w)", lambda m: m[1].upper(), word) if kit.get("names") == "camel" else word
    typed = lambda kind: re.sub(r"^\w+", lambda m: kit.get("types", {}).get(m[0], m[0]), kind or "nothing", flags=re.A)
    args = [kit["stub"]["arg"].replace("{name}", spell(arg)).replace("{type}", typed(kind)) for arg, _, kind in (a.partition(": ") for a in args)]
    return {"name": spell(name), "args": ", ".join(args), "gives": typed(gives)}


def names_for(engine, recipe, spec, kit):
    """What the code calls things: the problem's own names over the usual ones."""
    gives = "" if spec.get("gives") == "first" else spec.get("gives")
    names = engine["names"] | recipe["names"]
    kind = next((kind for arg, _, kind in (a.partition(": ") for a in spec["args"]) if arg == names.get("items")), "")
    return names | written(spec["name"], spec["args"], gives, kit) | {"item": kit.get("types", {}).get(kind.removesuffix("[]"), "")}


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
