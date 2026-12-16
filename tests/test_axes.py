"""The axes of the analyzer: every problem has an answer on every axis, and the words that give it are really in the statement."""
import json
import re
import subprocess
import unittest

from algorhythm import axes, kb, outline
from tests.test_all import NODE


class Axes(unittest.TestCase):
    def setUp(self):
        self.raw, self.built = kb.axes(), axes.build()
        self.texts = {str(p["lc"]): p["text"] for p in kb.problems()}

    def test_every_problem_has_facts_and_every_row_exists(self):
        self.assertEqual(set(map(str, self.built["facts"])), set(self.texts))
        for lc, f in self.built["facts"].items():
            self.assertIn(f["fast"], self.raw["time"], lc)
            self.assertIn(f["sub"], self.raw["sub"], lc)
            self.assertIn(f["cache"], self.raw["cache"], lc)
            self.assertTrue(f["data"], lc)
            for _, kind, _ in f["data"]:
                self.assertIn(kind, self.raw["data"], lc)

    def test_the_words_of_the_data_are_in_the_statement(self):
        for lc, f in self.built["facts"].items():
            for name, _, words in f["data"]:
                self.assertIn(words, self.texts[str(lc)], (lc, name))

    def test_loops_agree_with_the_code(self):
        rows = outline.build()
        for lc, f in self.built["facts"].items():
            if str(lc) in rows:
                self.assertEqual(tuple(f["loops"]), tuple(outline.shape(rows[str(lc)])), lc)

    def test_our_solution_fits_the_limit(self):
        """What the limit allows is never faster than what our solution needs."""
        order = list(self.raw["time"])
        for lc, f in self.built["facts"].items():
            n = [int(re.sub(r"[ ,]", "", m[1])) for m in re.finditer(self.raw["size"]["re"], self.texts[str(lc)], re.I | re.A) if re.search(self.raw["size"]["main"], m[0], re.I)]
            if n and f["fast"] != "exp":                             # listing every answer takes as long as there are answers
                allowed = next(k for k in order if max(n) <= self.raw["time"][k].get("most", float("inf")))
                self.assertLessEqual(order.index(allowed), order.index(f["fast"]), (lc, allowed, f["fast"]))

    def test_limits_as_people_paste_them(self):
        for text, number in {"1 <= nums.length <= 2 * 10^4": "2 * 10^4", "n <= 100,000": "100,000", "s.length <= 105": "105", "1 <= n <= 50": "50", "The number of nodes in the tree is in the range [0, 104].": "104"}.items():
            self.assertEqual(re.search(self.raw["size"]["re"], text, re.I | re.A)[1], number)

    @unittest.skipUnless(NODE, "node is not installed")
    def test_the_page_reads_the_same_places(self):
        res = [*self.raw["size"].values(), *self.raw["data"].values(), *(r["re"] for a in ("sub", "cache") for r in self.raw[a].values() if r.get("re"))]
        res = [r if isinstance(r, str) else r["re"] for r in res]
        here = [[[m.start(), m.end()] for m in re.finditer(r, t, re.I | re.A)] for r in res for t in self.texts.values()]
        js = "const [R,T]=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(JSON.stringify(R.flatMap(r=>T.map(t=>[...t.matchAll(new RegExp(r,'gi'))].map(m=>[m.index,m.index+m[0].length])))))"
        out = subprocess.run([NODE, "-e", js], input=json.dumps([res, list(self.texts.values())]), capture_output=True, text=True, check=True)
        self.assertEqual(json.loads(out.stdout), here)


if __name__ == "__main__":
    unittest.main()
