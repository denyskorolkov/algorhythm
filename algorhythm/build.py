"""Glue the base, the recorded runs and the pictures into one offline page: dist/algorhythm.html."""
import base64
import inspect
import json

from . import detect, kb, traces

WEB, OUT = kb.ROOT / "web", kb.ROOT / "dist" / "algorhythm.html"


def data():
    load = lambda name: json.loads((kb.KB / f"{name}.json").read_text(encoding="utf-8"))
    return {
        "patterns": kb.patterns(), "families": kb.families(), "markers": kb.markers(),
        "anti": kb.antimarkers(), "problems": kb.problems(), "pairs": kb.pairs(),
        "votes": kb.votes(), "evidence": load("evidence"), "branches": load("branches"), "links": load("links"),
        "runs": traces.build(), "algo": inspect.getsource(detect.detect).rstrip(),
        "img": {p.stem: "data:image/webp;base64," + base64.b64encode(p.read_bytes()).decode()
                for p in sorted((WEB / "img").glob("*.webp"))},
    }


def build():
    page = (WEB / "index.html").read_text(encoding="utf-8")
    parts = {"/*{{style}}*/": (WEB / "style.css").read_text(encoding="utf-8"),
             "/*{{detect}}*/": (WEB / "detect.js").read_text(encoding="utf-8"),
             "/*{{app}}*/": (WEB / "app.js").read_text(encoding="utf-8"),
             "/*{{data}}*/null": json.dumps(data(), ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")}
    for hole, text in parts.items():
        assert page.count(hole) == 1, hole
        page = page.replace(hole, text)
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(page, encoding="utf-8")
    return OUT


if __name__ == "__main__":
    out = build()
    print(out, out.stat().st_size // 1024, "KB")
