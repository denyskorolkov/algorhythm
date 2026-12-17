"""Everything the project knows, loaded from data files.

kb/*.toml        facts with no words: phrases, arrows, problems, test cases
kb/*.json        numbers counted by learn, evaluate, branches and links
lang/<code>/     all the words, one folder per page language
code/<name>/     skeletons, solutions and a runner, one folder per code language
web/img/<set>/   pictures, one folder per set
"""
import json
import re
import tomllib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
KB = ROOT / "kb"
MAIN_LANG, MAIN_SET = "en", "ink"          # shown when the reader's language is unknown, and built into the page


def _toml(path):
    return tomllib.loads(path.read_text(encoding="utf-8"))


def _json(name):
    path = KB / f"{name}.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}


def _folders(path, main):
    """Folder names, the main one first."""
    return sorted((p.name for p in path.iterdir() if p.is_dir() and p.name[0] not in "._"), key=lambda n: (n != main, n))


# ---------- facts ----------
def markers():
    return _toml(KB / "markers.toml")


def patterns():
    return _toml(KB / "patterns.toml")


def families():
    """The families in the order the patterns mention them."""
    return list(dict.fromkeys(p["family"] for p in patterns().values()))


def antimarkers():
    return _toml(KB / "antimarkers.toml")["anti"]


def problems():
    return _toml(KB / "problems.toml")["problem"]


def by_lc():
    return {p["lc"]: p for p in problems()}


def pairs():
    return _toml(KB / "problems.toml")["pairs"]


def tests():
    return _toml(KB / "tests.toml")


def cases(text):
    """`[args] -> answer` lines, both sides in JSON."""
    return [dict(zip(("args", "want"), map(json.loads, line.split(" -> ")), strict=True))
            for line in text.strip().splitlines()]


def shapes():
    """{"sorted": {re, tag, free}}: the forms an input can take."""
    return {name: rule for name, rule in _toml(KB / "shapes.toml").items() if name != "samples"}


def samples():
    return _toml(KB / "shapes.toml")["samples"]


def axes():
    """Speed, data, parts and memory: the rules and one row of facts per problem."""
    return _toml(KB / "axes.toml")


def engines():
    """The knob `shape` takes its phrases from kb/shapes.toml."""
    found, forms = _toml(KB / "engines.toml"), shapes()
    for engine in found.values():
        for value, rule in engine["knobs"].get("shape", {}).items():
            if value in forms:
                rule["re"] = forms[value]["re"]
    return found


def recipes():
    """{"3": {engine, knobs, names}}, only the problems that come down to an engine."""
    return {lc: r for lc, r in _toml(KB / "recipes.toml").items() if not r.get("exception")}


def moves():
    return _toml(KB / "moves.toml")


def concepts():
    return {name: {"needs": [], **row} for name, row in _toml(KB / "concepts.toml").items()}


def terms():
    return _toml(KB / "terms.toml")


def sites():
    """{id: {name, url, without}}: where else a problem lives"""
    return _toml(KB / "sites.toml")


def exceptions():
    """{"239": {engine}}: problems that look like an engine and do not come down to it."""
    return {lc: r for lc, r in _toml(KB / "recipes.toml").items() if r.get("exception")}


def ladder():
    """{"3": {steps, idle, tried}}, counted by algorhythm/ladder.py"""
    return _json("ladder")


def freedom():
    """{"3": {order, copies}}, counted by algorhythm/ladder.py"""
    return _json("freedom")


def blanks():
    """{"python": {"3": {line: [wrong twins]}}}, counted by algorhythm/blanks.py"""
    return _json("blanks")


def swaps():
    """[{id, lc, edits, ...}]: words of a statement that can be replaced."""
    return _toml(KB / "swaps.toml")["swap"]


def swapped():
    """{id: {args, was, want, cases}}, counted by algorhythm/swaps.py"""
    return _json("swaps")


def labels():
    return _toml(KB / "labels.toml")


def votes():
    return _json("votes")


def compiled(table):
    return {key: re.compile(m["re"], re.I | re.A) for key, m in table.items()}


# ---------- words, code, pictures ----------
def languages(root=ROOT):
    """{code: {file: table}}: every page language with all its words."""
    return {name: {f.stem: _toml(f) for f in sorted((root / "lang" / name).glob("*.toml"))}
            for name in _folders(root / "lang", MAIN_LANG)}


def code(root=ROOT):
    """{name: {name, engine, stub, run, trace, skeletons, engines, shapes, solutions, keys}}: every code language."""
    out = {}
    for name in _folders(root / "code", "python"):
        home = root / "code" / name
        run, trace = next(home.glob("run.*"), None), next(home.glob("trace.*"), None)
        out[name] = _toml(home / "language.toml") | {
            "skeletons": {k: v.strip("\n") for k, v in _toml(home / "skeletons.toml").items()},
            "engines": _toml(home / "engines.toml") if (home / "engines.toml").exists() else {},
            "shapes": {k: v.strip("\n") for k, v in _toml(home / "shapes.toml").items()} if (home / "shapes.toml").exists() else {},
            "solutions": {int(f.name[:4]): f.read_text(encoding="utf-8") for f in sorted((home / "solutions").glob("[0-9]*"))},
            "keys": _toml(home / "keys.toml") if (home / "keys.toml").exists() else {},
            "syntax": _toml(home / "syntax.toml") if (home / "syntax.toml").exists() else {},
            "concepts": _toml(home / "concepts.toml") if (home / "concepts.toml").exists() else {},
            "run": run.read_text(encoding="utf-8") if run else "",
            "trace": trace.read_text(encoding="utf-8") if trace else ""}
    return out


def sets(root=ROOT):
    """{name: {picture: path}}: every picture set."""
    home = root / "web" / "img"
    return {name: {p.stem: p for p in sorted((home / name).glob("*.webp"))} for name in _folders(home, MAIN_SET)}
