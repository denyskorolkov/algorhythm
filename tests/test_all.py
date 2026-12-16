"""The base, the recorded runs and the detector.   python3 -m unittest discover tests"""
import json
import shutil
import subprocess
import unittest
from pathlib import Path

from algorhythm import corpus, kb, traces
from algorhythm.detect import detect


def node():
    """A Node that can strip types (22.13+), or else any Node: without it the TypeScript tests are skipped."""
    nvm = sorted(Path.home().glob(".nvm/versions/node/*/bin/node"), key=lambda p: [int(n) for n in p.parts[-3].strip("v").split(".")])
    found = [p for p in (shutil.which("node"), "/opt/homebrew/bin/node", "/usr/local/bin/node", *map(str, reversed(nvm))) if p and Path(p).exists()]
    can = "process.exit(require('module').stripTypeScriptTypes ? 0 : 1)"
    return next((p for p in found if subprocess.run([p, "-e", can], capture_output=True).returncode == 0), found[0] if found else None)


NODE = node()
CACHE = kb.ROOT / ".cache" / "corpus.json"


class Base(unittest.TestCase):
    """Every name one file uses must exist in the file that owns it."""

    def setUp(self):
        self.patterns, self.markers, self.anti = kb.patterns(), kb.markers(), kb.antimarkers()

    def test_markers(self):
        for key, m in self.markers.items():
            self.assertIn(m["look"], {"given", "asked", "limits"}, key)
            self.assertTrue(m["for"], key)
            self.assertLessEqual(set(m["for"]), set(self.patterns), key)

    def test_antimarkers(self):
        self.assertEqual(len({a["id"] for a in self.anti}), len(self.anti))
        for a in self.anti:
            self.assertLessEqual({a["from"], a["to"]}, set(self.patterns), a["id"])
            self.assertLessEqual(set(a["need"]), set(self.markers), a["id"])

    def test_patterns(self):
        for key, p in self.patterns.items():
            self.assertIn(p["family"], kb.families(), key)
            self.assertTrue(p["lc"], key)

    def test_problems(self):
        numbers = [p["lc"] for p in kb.problems()]
        self.assertEqual(len(numbers), len(set(numbers)))
        for p in kb.problems():
            self.assertLessEqual({p["main"], *p["also"]}, set(self.patterns), p["lc"])
        for pair in kb.pairs():
            self.assertLessEqual(set(pair), set(numbers))

    def test_votes_match_the_base(self):
        """Fails when markers.toml changed and learn.py was not run again."""
        votes = kb.votes()
        self.assertEqual(set(votes["prior"]), set(self.patterns))
        self.assertLessEqual(set(votes["votes"]), set(self.markers))
        self.assertEqual({a["id"] for a in self.anti if a["from"] != a["to"]} - set(votes["anti"]), set())
        for key, given in votes["votes"].items():
            self.assertLessEqual(set(given), set(self.markers[key]["for"]), key)


class Runs(unittest.TestCase):
    def test_good_runs_are_right(self):
        self.assertEqual(set(traces.GOOD), set(kb.patterns()))
        for key, make in traces.GOOD.items():
            run = make()
            self.assertEqual(run["got"], run["want"], key)
            self.assertTrue(all(f["ok"] for f in run["frames"]), key)

    def test_broken_runs_are_wrong(self):
        ids = {a["id"]: a for a in kb.antimarkers()}
        for key, makes in traces.BROKEN.items():
            for make in makes:
                run = make()
                self.assertNotEqual(run["got"], run["want"], make.__name__)
                self.assertFalse(run["frames"][-1]["ok"], make.__name__)
                self.assertEqual(ids[run["anti"]]["from"], key, make.__name__)


class Detector(unittest.TestCase):
    def first(self, lc):
        return detect(next(p["text"] for p in kb.problems() if p["lc"] == lc))["order"][0]

    def test_a_minus_moves_the_answer(self):
        self.assertEqual(self.first(209), "window")
        self.assertEqual(self.first(560), "prefix")

    def test_empty_text_is_only_habit(self):
        got = detect("")
        self.assertEqual((got["found"], got["anti"]), ([], []))
        self.assertEqual(got["score"], kb.votes()["prior"])

    @unittest.skipUnless(NODE, "node is not installed")
    def test_page_gives_the_same_answer(self):
        texts = ["", *(p["text"] for p in kb.problems())]
        if CACHE.exists():
            texts += [p["text"] for p in corpus.load()]
        js = """
            const { makeDetector } = require(process.argv[1]);
            const { base, texts } = JSON.parse(require("fs").readFileSync(0, "utf8"));
            const detect = makeDetector(base);
            console.log(JSON.stringify(texts.map((t) => { const r = detect(t);
              return [r.order, r.score, Object.keys(r.found), Object.keys(r.fired)]; })));"""
        base = {"markers": kb.markers(), "anti": kb.antimarkers(), "votes": kb.votes()}
        out = subprocess.run([NODE, "-e", js, str(kb.ROOT / "web" / "detect.js")],
                             input=json.dumps({"base": base, "texts": texts}), capture_output=True, text=True, check=True)
        for text, (order, score, found, fired) in zip(texts, json.loads(out.stdout), strict=True):
            mine = detect(text)
            self.assertEqual((mine["order"], mine["score"], mine["found"], mine["anti"]), (order, score, found, fired), text[:80])


if __name__ == "__main__":
    unittest.main()
