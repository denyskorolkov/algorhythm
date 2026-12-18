"""Glue everything into dist/index.html.

The page is one file that works offline. All languages are inside, and so is the main picture set.
Other picture sets are copied to dist/img/ and loaded only when a reader picks one, so the page does not grow.
"""
import base64
import functools
import html
import inspect
import json
import re
import shutil

from . import axes, concepts, detect, kb, moves, outline, pages, path, shapes, terms, traces, walks

WEB, OUT = kb.ROOT / "web", kb.ROOT / "dist"


def webp_size(path):
    """[width, height] of a WebP picture, read from its header: the build needs no image library."""
    head = path.read_bytes()[:30]
    kind = head[12:16]
    if kind == b"VP8 ":
        return [int.from_bytes(head[26:28], "little") & 0x3FFF, int.from_bytes(head[28:30], "little") & 0x3FFF]
    if kind == b"VP8L":
        bits = int.from_bytes(head[21:25], "little")
        return [(bits & 0x3FFF) + 1, ((bits >> 14) & 0x3FFF) + 1]
    if kind == b"VP8X":
        return [int.from_bytes(head[24:27], "little") + 1, int.from_bytes(head[27:30], "little") + 1]
    raise ValueError(f"{path} is not a WebP picture")


def termpics(root=kb.ROOT):
    """{term: [width, height]}: the pictures of the terms. They stay files next to the page and load when a term is shown."""
    return {p.stem: webp_size(p) for p in sorted((root / "web" / "img" / kb.MAIN_SET / "terms").glob("*.webp"))}


def data(root=kb.ROOT):
    load = lambda name: json.loads((kb.KB / f"{name}.json").read_text(encoding="utf-8"))
    sets = kb.sets(root)
    return {
        "patterns": kb.patterns(), "families": kb.families(), "markers": kb.markers(),
        "anti": kb.antimarkers(), "problems": kb.problems(), "pairs": kb.pairs(), "tests": kb.tests(),
        "engines": kb.engines(), "recipes": kb.recipes(), "exceptions": kb.exceptions(),
        "shapes": kb.shapes(), "views": shapes.views(), "ladder": {lc: {k: row[k] for k in ("steps", "tried")} for lc, row in kb.ladder().items()}, "freedom": kb.freedom(), "blanks": kb.blanks(),
        "outline": {lc: {"rows": rows, "shape": outline.shape(rows)} for lc, rows in outline.build().items()}, "axes": axes.build(), "path": path.build(), "moves": moves.build(), "concepts": concepts.build(), "terms": terms.build(), "walks": {lc: {k: walk[k] for k in ("code", "marks", "climb", "runs", "uses")} for lc, walk in walks.build().items()},
        "swaps": [swap | kb.swapped()[swap["id"]] for swap in kb.swaps()],
        "votes": kb.votes(), "evidence": load("evidence"), "branches": load("branches"), "links": load("links"), "sites": kb.sites(),
        "runs": traces.build(), "algo": inspect.getsource(detect.detect).rstrip(),
        "lang": kb.languages(root), "site": pages.HOME, "sync": pages.SITE.get("sync", ""), "routine": pages.SITE.get("routine", {}), "reminders": pages.SITE.get("reminders", False), "termpics": termpics(root), "code": kb.code(root), "sets": list(sets),
        "img": {name: "data:image/webp;base64," + base64.b64encode(file.read_bytes()).decode()
                for name, file in sets[kb.MAIN_SET].items()},
    }


def say(page, words):
    """Write the main language into the markup, for readers and search engines that do not run scripts."""
    text = lambda key: html.escape(functools.reduce(dict.__getitem__, key.split("."), words))

    page = re.sub(r'data-t-([a-z-]+)="([\w.-]+)"', lambda m: f'{m[0]} {m[1]}="{text(m[2])}"', page)
    return re.sub(r'(<[^>]*\bdata-t="([\w.-]+)"[^>]*>)',
                  lambda m: m[1] + re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", text(m[2])), page)


def build(root=kb.ROOT, out=OUT):
    everything = data(root)
    page = say((WEB / "index.html").read_text(encoding="utf-8"), everything["lang"][kb.MAIN_LANG]["page"])
    parts = {"/*{{style}}*/": (WEB / "style.css").read_text(encoding="utf-8"),
             "/*{{detect}}*/": (WEB / "detect.js").read_text(encoding="utf-8"),
             "/*{{knobs}}*/": (WEB / "knobs.js").read_text(encoding="utf-8"),
             "/*{{memory}}*/": (WEB / "memory.js").read_text(encoding="utf-8"),
             "/*{{qr}}*/": (WEB / "qr.js").read_text(encoding="utf-8"),
             "/*{{run}}*/": (WEB / "run.js").read_text(encoding="utf-8"),
             "/*{{app}}*/": (WEB / "app.js").read_text(encoding="utf-8"),
             "/*{{walk}}*/": (WEB / "walk.js").read_text(encoding="utf-8"),
             "/*{{learn}}*/": (WEB / "learn.js").read_text(encoding="utf-8"),
             "/*{{remind}}*/": (WEB / "remind.js").read_text(encoding="utf-8"),
             "<!--{{head}}-->": pages.head(everything["lang"]),
             "/*{{data}}*/null": json.dumps(everything, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")}
    for hole, text in parts.items():
        assert page.count(hole) == 1, hole
        page = page.replace(hole, text)
    out.mkdir(parents=True, exist_ok=True)
    (out / "index.html").write_text(page, encoding="utf-8")
    shutil.copy(WEB / "sw.js", out / "sw.js")                    # the service worker of the reminders: at the root, so its scope is the section
    shutil.rmtree(out / "img", ignore_errors=True)
    shutil.copytree(root / "web" / "img" / kb.MAIN_SET / "terms", out / "img" / "terms")
    for name, pictures in kb.sets(root).items():
        if name != kb.MAIN_SET:
            (out / "img" / name).mkdir(parents=True)
            for file in pictures.values():
                shutil.copy(file, out / "img" / name)
    for lang in everything["lang"]:
        if lang != kb.MAIN_LANG:
            shutil.rmtree(out / lang, ignore_errors=True)
    for folder in ("problems", "patterns"):
        shutil.rmtree(out / folder, ignore_errors=True)
    pages.build(out)
    return out / "index.html"


if __name__ == "__main__":
    page = build()
    print(page, page.stat().st_size // 1024, "KB")
