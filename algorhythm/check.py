"""Is every word, skeleton, solution and picture in its place?

    python3 -m algorhythm.check          prints what is missing, language by language

A new page language, code language or picture set is a folder of data. This is the list of what must be
in it. tests/test_data.py runs the same check, so a missing string fails the build.
"""
import re
import sys

from . import axes, kb, knobs, outline, traces

WEB = kb.ROOT / "web"
HOLE, COMMENT = re.compile(r"\{(\w+)\}"), re.compile(r"\{\{([\w-]+)\}\}")


def flat(table, path=""):
    """{"file.section.key": text}. A phrase with plural forms, {one = …, other = …}, stays one entry."""
    if isinstance(table, str) or (isinstance(table, dict) and "other" in table):
        return {path: table}
    items = table.items() if isinstance(table, dict) else enumerate(table)
    return {k: v for key, value in items for k, v in flat(value, f"{path}.{key}" if path else str(key)).items()}


def holes(text):
    """The {names} a text needs. Plural forms are looked at together."""
    return {name for form in (text.values() if isinstance(text, dict) else [text]) for name in HOLE.findall(form)}


def messages(value):
    """Every (key, args) inside a recorded run, nested ones too."""
    if isinstance(value, tuple) and value and isinstance(value[0], str):
        yield value[0], value[1] if len(value) > 1 else {}
        value = list(value[1].values()) if len(value) > 1 else []
    if isinstance(value, dict):
        value = list(value.values())
    if isinstance(value, (list, tuple)):
        for v in value:
            yield from messages(v)


def needed():
    """{key: names the code fills in, or None when nobody but the translators decides}."""
    out = {}
    page = "".join((WEB / name).read_text(encoding="utf-8") for name in ("index.html", "app.js", "walk.js", "learn.js", "remind.js"))
    for key in ["name", *re.findall(r'data-t(?:-[a-z-]+)?="([\w.-]+)"', page), *re.findall(r'\btxt\("([\w.-]+)"', page)]:
        out[f"page.{key}"] = None
    plain = (kb.ROOT / "algorhythm" / "pages.py").read_text(encoding="utf-8")   # the plain pages for search engines
    out |= {f"page.site.{key}": None for key in re.findall(r'(?:\bs|\[.site.\])\[.(\w+).\]', plain)}
    words = {"patterns": (kb.patterns(), ("name", "alias", "gist", "how.0", "how.1", "how.2", "why", "invariant", "check")), "families": (kb.families(), ("name", "idea", "differ")),
             "markers": (kb.markers(), ("name", "why")), "antimarkers": ([a["id"] for a in kb.antimarkers()], ("name", "broken", "fix")),
             "sets": (kb.sets(), ("name", "credit")), "shapes": (["as-is", *kb.shapes()], ("name", "when", "gives")), "moves": (kb.moves(), ("name", "idea", "when")), "concepts": (kb.concepts(), ("name", "idea")), "terms": (kb.terms(), ("name", "what", "example")), "sites": (kb.sites(), ("what",))}
    for file, (keys, fields) in words.items():
        out |= {f"{file}.{key}.{field}": None for key in keys for field in fields}
    out |= {f"terms.{name}.wiki": None for name, rule in kb.terms().items() if "page" not in rule}     # where to read more, unless a pattern page of the site
    out |= {f"swaps.{s['id']}": None for s in kb.swaps()}
    out |= {f"problems.{p['lc']}": None for p in kb.problems()}
    out |= {f"recipes.{lc}": None for lc in kb.recipes() | kb.exceptions()}
    out |= {f"syntax.pieces.{id}.{word}": None for kit in kb.code().values() for id in kit["syntax"] for word in ("name", "what")}
    out |= {f"syntax.groups.{piece['group']}": None for kit in kb.code().values() for piece in kit["syntax"].values()}
    out |= {f"questions.{a['breaks']}": None for a in kb.antimarkers() if "breaks" in a}
    out |= {f"engines.{name}.{knob}.{word}": None for name, engine in kb.engines().items()
            for knob, values in engine["knobs"].items() for word in ("name", *values)}
    table = kb.axes()
    out |= {f"axes.{axis}.{word}": None for axis in ["pattern", *axes.AXES] for word in ("name", "ask", "how") if (axis, word) not in (("code", "how"), ("syntax", "how"), ("terms", "how"), ("talk", "how"))}
    out |= {f"axes.speeds.{row}.{word}": None for row in table["time"] for word in ("name", "when")}
    out |= {f"axes.{home}.{row}.{word}": None for home, part in (("subs", "sub"), ("caches", "cache")) for row in table[part] for word in ("name", "short", "when")}
    out |= {f"axes.kinds.{kind}": {"n"} for kind in table["data"]} | {f"axes.means.{kind}": None for kind in table["data"]}
    out |= {f"axes.structs.{kind}.{word}": None for kind in axes.STRUCTS for word in ("name", "short", "when")}
    out |= {f"axes.letters.{letter}": None for f in table["facts"].values() for letter in axes.letters(f["time"])}
    out |= {f"axes.keeps.{lc}": None for lc in table["facts"]}
    out |= {f"axes.smaller.{lc}": None for lc, f in table["facts"].items() if f["sub"] != "whole"}
    bones, recipes = outline.build(), kb.recipes()
    out |= {f"outline.{name}.cost": set() for name in kb.engines()}
    out |= {f"outline.{recipes[lc]['engine']}.{key}": None for lc, rows in bones.items() for _, _, key, _ in rows}
    for kit in kb.code().values():
        out |= {f"code.{key}.{name}": None for key, text in kit["skeletons"].items() for name in COMMENT.findall(text)}
    for run in (r for runs in traces.build().values() for r in runs):
        home = f"runs.{run['text']}"
        for key, args in messages([run["title"], run["got"], run["want"], [f["say"] for f in run["frames"]]]):
            out[f"{home}.{key}"] = out.get(f"{home}.{key}") or set(args)
        if any("mem" in f for f in run["frames"]):
            out[f"{home}.mem"] = None
        out |= {f"{home}.names.{n}": None for n in run.get("nodes", {}) if re.fullmatch("[a-z]{4,}", n)}
    return out


def free(key):
    """Translators decide how many of these there are, but all languages must agree."""
    return ".knobs." in key or key.startswith("inputs.") or re.match(r"syntax\.pieces\.\w+\.(?!name$|what$)", key) is not None


def language_problems(languages=None):
    """["ru: no page.read.title", …]"""
    languages = {name: flat(files) for name, files in (languages or kb.languages()).items()}
    need, out = needed(), []
    everywhere = need.keys() | {key for texts in languages.values() for key in texts if free(key)}
    for name, texts in languages.items():
        out += [f"{name}: no {key}" for key in sorted(everywhere - texts.keys())]
        out += [f"{name}: nobody uses {key}" for key in sorted(texts.keys() - everywhere)]
        taken = {".".join(key.split(".")[:4]) for key in texts if key.startswith("syntax.pieces.")}
        have = {f"syntax.pieces.{id}.{kit}" for kit, code in kb.code().items() for id in code["syntax"]}
        out += [f"{name}: {key} is not taken apart" for key in sorted(have - taken)]
        out += [f"{name}: no such syntax {key}" for key in sorted(taken - have) if key.split(".")[3] not in ("name", "what")]
        out += [f"{name}: {key} is empty" for key, text in texts.items() if not text or isinstance(text, dict) and not all(text.values())]
        for key, text in texts.items():
            allowed = need.get(key)
            if allowed is not None and not holes(text) <= allowed:
                out.append(f"{name}: {key} asks for {sorted(holes(text) - allowed)}, the code gives {sorted(allowed)}")
    for key in sorted(everywhere):
        asks = {name: holes(texts[key]) for name, texts in languages.items() if key in texts}
        if len({frozenset(a) for a in asks.values()}) > 1:
            out.append(f"{key}: different names in braces: " + ", ".join(f"{n} {sorted(a)}" for n, a in asks.items()))
    return out


def signatures():
    """(where, type without []) of every argument and answer in kb/tests.toml. A call that returns nothing has the type nothing."""
    typed = lambda lc, args: [(f"{lc} {arg}", arg.partition(": ")[2]) for arg in args if arg]
    found = []
    for lc, spec in kb.tests().items():
        found += typed(lc, spec["args"])
        if "name" in spec:
            found.append((f"{lc} gives", "nothing" if spec.get("gives") == "first" else spec.get("gives", "")))
        for method in spec.get("methods", []):
            args, gives = re.fullmatch(r"\w+\((.*)\)(?: -> (.+))?", method).groups()
            found += [*typed(lc, args.split(", ")), (f"{lc} {method}", gives or "nothing")]
    return [(where, kind.replace("[]", "")) for where, kind in found]


def code_problems(code=None):
    skeletons = {*kb.patterns(), *kb.families(), "fold"}
    numbers = {p["lc"] for p in kb.problems()}
    parts = {f"{name}.{part}" for name, engine in kb.engines().items()
             for part in ("code", "body", *(["visit"] if name == "bfs" else []), *(f"{knob}.{value}" for knob, values in engine["knobs"].items() for value in (*values, "blank")))}
    typed = signatures()
    out = []
    for name, kit in (code or kb.code()).items():
        out += [f"{name}: no skeleton {key}" for key in sorted(skeletons - kit["skeletons"].keys())]
        out += [f"{name}: nobody uses skeleton {key}" for key in sorted(kit["skeletons"].keys() - skeletons)]
        have = {f"{e}.{part}" for e, engine in kit["engines"].items() for part, v in engine.items() if isinstance(v, str)}
        have |= {f"{e}.{knob}.{value}" for e, engine in kit["engines"].items() for knob, vs in engine.items() if isinstance(vs, dict) for value in vs}
        out += [f"{name}: no engine part {part}" for part in sorted(parts - have)]
        out += [f"{name}: nobody uses engine part {part}" for part in sorted(have - parts)]
        out += [f"{name}: no shape for {lc}" for lc in sorted(kb.samples().keys() - kit["shapes"].keys(), key=int)]
        out += [f"{name}: nobody uses shape {lc}" for lc in sorted(kit["shapes"].keys() - kb.samples().keys(), key=int)]
        out += [f"{name}: no solution for {lc}" for lc in sorted(numbers - kit["solutions"].keys())]
        out += [f"{name}: the key line of {lc} must stand in its solution once: {part}" for lc, parts in kit["keys"].items() if lc.isdigit() for part in parts if kit["solutions"][int(lc)].count(part) != 1]
        glued = {e: "\n".join(line for lc, r in kb.recipes().items() if r["engine"] == e for line, *_ in knobs.assemble(kit["engines"][e], r["knobs"], knobs.names_for(engine, r, kb.tests()[lc], kit))) for e, engine in kb.engines().items()}
        out += [f"{name}: no solution of {e} has the key line {part}" for e in glued for part in kit["keys"].get(e, [""]) if part not in glued[e] or not part]
        shown = [line for code in [*glued.values(), *(text for lc, text in kit["solutions"].items() if str(lc) not in kb.recipes())] for line in code.splitlines()]
        out += [f"{name}: no solution has the syntax {id}" for id, piece in kit["syntax"].items() if not any(re.search(piece["re"], line) for line in shown)]
        own = {str(lc) for lc in numbers} - kb.recipes().keys() | glued.keys()
        out += [f"{name}: no key line for {lc}" for lc in sorted(own - kit["keys"].keys())] + [f"{name}: a key line for {lc}, which is not an engine and not a problem without one" for lc in sorted(kit["keys"].keys() - own)]
        out += [f"{name}: nobody uses solution {lc}" for lc in sorted(kit["solutions"].keys() - numbers)]
        out += [f"{name}: language.toml has no {field}" for field in ("name", "indent", "stub") if not kit.get(field)]
        if "types" in kit:
            out += [f"{name}: no type '{kind}' for {where}" for where, kind in typed if kind not in kit["types"]]
            out += [f"{name}: nobody uses type {kind}" for kind in sorted(kit["types"].keys() - {kind for _, kind in typed})]
        if kit.get("engine") and not kit["run"]:
            out.append(f"{name}: has an engine but no run.* file")
    return out


def set_problems(sets=None):
    pictures = {*kb.patterns(), *kb.families(), *axes.AXES, *(f"struct-{kind}" for kind in axes.STRUCTS), "learn", "pens"}
    out = []
    for name, files in (sets or kb.sets()).items():
        out += [f"{name}: no {picture}.webp" for picture in sorted(pictures - files.keys())]
        out += [f"{name}: nobody uses {picture}.webp" for picture in sorted(files.keys() - pictures)]
    return out


def main():
    found = [*(f"lang/{p}" for p in language_problems()), *(f"code/{p}" for p in code_problems()), *(f"web/img/{p}" for p in set_problems())]
    print("\n".join(found) or "Everything is in place.")
    sys.exit(bool(found))


if __name__ == "__main__":
    main()
