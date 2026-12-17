"""Wrong twins for the lines of the solutions: the check hides a line and asks which of these belongs there.

    python3 -m algorhythm.blanks         rebuilds kb/blanks.json, needs node

A twin is the same line with one thing changed: a sign, a border, a name. It is kept only if the code with it gives
a wrong answer on our inputs, so a twin is never a second right answer. Both code languages are done the same way.
"""
import ast
import json
import re
import subprocess

from . import kb, knobs, ladder

FILE, NODE = kb.KB / "blanks.json", kb.ROOT / "algorhythm" / "blanks.js"
MOST = 3                                # twins of one line
# One change: what to find and what to put there. The first rows make the twins that people really mix up.
RULES = [(r" <= ", " < "), (r" < ", " <= "), (r" >= ", " > "), (r" > ", " >= "),
         (r"\bmax\(", "min("), (r"\bmin\(", "max("), (r"Math\.max\(", "Math.min("), (r"Math\.min\(", "Math.max("),
         (r" \+ 1\b", ""), (r" - 1\b", ""), (r" \+ 1\b", " - 1"), (r" - 1\b", " + 1"),
         (r" == ", " != "), (r" != ", " == "), (r" === ", " !== "), (r" !== ", " === "), (r" not in ", " in "), (r"(?<!for )(?<!not) in (?=\w+(?:\[|:| and| or|$))", " not in "),
         (r"^if not ", "if "), (r"^while ", "if "), (r"^while \(", "if ("), (r"\(!", "("), (r" and ", " or "), (r" or ", " and "), (r" && ", " || "), (r" \|\| ", " && "),
         (r" \+= ", " -= "), (r" -= ", " += "), (r" \+= ", " = "), (r" \+ ", " - "), (r"(?<=\w|\)|\]) - ", " + "),
         (r"\.popleft\(\)", ".pop()"), (r"\.pop\(\)", ".popleft()"), (r"\.shift\(\)", ".pop()"), (r"\.pop\(\)", ".shift()"), (r"\[-1\]", "[0]"), (r"\[0\]", "[-1]"),
         (r"= 0\b", "= 1"), (r"= 1\b", "= 0"), (r"\b0\b", "1"), (r"\b1\b", "0"), (r"= -inf\b", "= 0"), (r"= inf\b", "= 0"), (r"Infinity\b", "0"), (r"\bTrue\b", "False"), (r"\bFalse\b", "True"),
         (r"\btrue\b", "false"), (r"\bfalse\b", "true"), (r"\bleft\b", "right"), (r"\bright\b", "left")]
WORDS = set("def class return if elif else while for in not and or is None True False break continue pass nonlocal lambda len range enumerate max min sum sorted set list dict self "
            "const let var function new of null undefined true false this typeof number string boolean Map Set Math Array Infinity inf constructor private".split())

TARGET = re.compile(r"[\w, ]+ [-+*/]?= ")                          # what a line writes into: another name there is nobody's mistake
SILLY = re.compile(r"[-+] 0\b|[-+]= 0\b|-0\b|// 0\b|/ 0\b|% 0\b|\b(\w+) (?:<|<=|>|>=|==|!=|===|!==|-) \1\b(?![.\[(])|\b(\w+), \2\b|\((\w+)\[\3\]")


def names(source):
    """The variables of the solution: names that stand alone somewhere and are not words of the language."""
    made = re.findall(r"(?:^|[(,;]|let |const |for )\s*(\w+)(?=\s*(?:=[^=]|,|:| in | of |\)))", source, re.M)
    return [n for n in dict.fromkeys(made) if n not in WORDS and not n.isdigit()]


def twins(line, around):
    """Every line with one change, the usual mistakes first."""
    out = []
    for rule, new in RULES:
        for hit in re.finditer(rule, line):
            out.append(line[:hit.start()] + new + line[hit.end():])
    for hit in re.finditer(r"(?<![\w.'\"])[a-z]\w*\b(?!\()", line):
        if hit[0] in around and not TARGET.match(line[hit.start():]) and not re.match(r"(?:const |let )?$|for \(?(?:const |let )?[\w, \[\]]*$", line[:hit.start()]):
            near = [n for n in around if n != hit[0] and re.search(rf"\b{n}\b", line)] + [n for n in around if not re.search(rf"\b{n}\b", line)]
            out += [line[:hit.start()] + n + line[hit.end():] for n in near[:3]]
    return [x for x in dict.fromkeys(out) if x != line and not (SILLY.search(x) and not SILLY.search(line))]


def glued(lang, lc):
    kit, recipe = kb.code()[lang], kb.recipes().get(lc)
    if not recipe:
        return kit["solutions"][int(lc)].strip()
    engine = kb.engines()[recipe["engine"]]
    return "\n".join(line for line, *_ in knobs.assemble(kit["engines"][recipe["engine"]], recipe["knobs"], knobs.names_for(engine, recipe, kb.tests()[lc], kit)))


def candidates(source):
    """[(number of the line, the twin, the whole code with it)]"""
    lines, around = source.split("\n"), names(source)
    for i, line in enumerate(lines):
        text = line.strip()
        if not text or re.match(r"(?:def|class|function|constructor|nonlocal|import|from|@|#|//|\}|\{)", text) or re.match(r"\w+\(.*\).*\{$", text) and not re.match(r"(?:if|while|for)\b", text):
            continue
        pad = line[:len(line) - len(line.lstrip())]
        for twin in twins(text, around):
            yield i + 1, twin, "\n".join([*lines[:i], pad + twin, *lines[i + 1:]])


def inputs(lc):
    """The steps of the ladder and the tests of the page: few, and they cover every line."""
    return [s["args"] for s in kb.ladder()[lc]["steps"]] + [c["args"] for c in kb.cases(kb.tests()[lc]["cases"])]


def wrong_python(source, lc):
    spec, args = kb.tests()[lc], inputs(lc)
    right = [ladder.ready(ast.parse(source), spec)(a) for a in args]
    for n, twin, code in candidates(source):
        try:
            run = ladder.ready(ast.parse(code), spec)
        except SyntaxError:
            continue
        if any(isinstance(got := run(a), type) or not ladder.RUN.same(got, want, spec.get("order")) for a, want in zip(args, right)):
            yield n, twin


def fail(sources, found):
    """{lc: [does this code give a wrong answer]} for {lc: [(line, twin, code)]}. All problems at once: node starts one time."""
    jobs = [{"spec": kb.tests()[lc], "source": sources[lc], "cases": [{"args": a} for a in inputs(lc)], "codes": [code for *_, code in rows]} for lc, rows in found.items()]
    out = subprocess.run(["node", str(NODE)], input=json.dumps({"checker": kb.code()["typescript"]["run"], "jobs": jobs}), capture_output=True, text=True, encoding="utf-8", check=True)
    return dict(zip(found, json.loads(out.stdout)))


def wrong_typescript(sources):
    found = {lc: list(candidates(source)) for lc, source in sources.items()}
    return {lc: [(n, twin) for (n, twin, _), bad in zip(found[lc], marks) if bad] for lc, marks in fail(sources, found).items()}


def few(rows):
    """{line: its twins}. A line with one twin is not a question."""
    out = {}
    for n, twin in rows:
        if len(out.setdefault(n, [])) < MOST:
            out[n].append(twin)
    return {str(n): found for n, found in out.items() if len(found) > 1}


def build():
    lcs = list(kb.tests())
    ts = wrong_typescript({lc: glued("typescript", lc) for lc in lcs})
    return {"python": {lc: few(wrong_python(glued("python", lc), lc)) for lc in lcs}, "typescript": {lc: few(ts[lc]) for lc in lcs}}


if __name__ == "__main__":
    made = build()
    rows = [f' "{lang}": {{\n' + ",\n".join(f'  "{lc}": {json.dumps(lines, ensure_ascii=False)}' for lc, lines in table.items()) + "\n }" for lang, table in made.items()]
    FILE.write_text("{\n" + ",\n".join(rows) + "\n}\n", encoding="utf-8")
    print(FILE, FILE.stat().st_size // 1024, "KB", {lang: sum(map(len, table.values())) for lang, table in made.items()})
