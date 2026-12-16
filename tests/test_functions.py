"""The same recipe written as one loop and small functions. The loop never changes, and the answers are the same."""
import ast
import json
import subprocess
import unittest

from algorhythm import kb, knobs, swaps
from algorhythm.ladder import inputs, ready
from tests.test_all import NODE
from tests.test_solutions import STRIPS, run_typescript

TESTS, RECIPES, SWAPS, CODE = kb.tests(), kb.recipes(), kb.swaps(), kb.code()
WINDOW = kb.engines()["window"]
OURS = {lc: r for lc, r in RECIPES.items() if r["engine"] == "window"}
# Every recipe of the family, and what it becomes after every swap.
ALL = [(lc, r, None) for lc, r in OURS.items()] + [(str(s["lc"]), swaps.after(OURS[str(s["lc"])], s), s) for s in SWAPS]


def lines(lc, recipe, kit):
    return knobs.functions(CODE[kit]["functions"]["window"], recipe["knobs"], knobs.names_for(WINDOW, recipe, TESTS[lc], CODE[kit]))


class Functions(unittest.TestCase):
    def test_the_loop_is_the_same_letter_for_letter(self):
        for kit in CODE:
            self.assertNotIn("<<", CODE[kit]["functions"]["window"]["loop"])
            self.assertEqual(len({"\n".join(line for line, _, loop in lines(lc, r, kit) if loop) for lc, r, _ in ALL}), 1, kit)

    def test_both_ways_give_the_same_answers(self):
        """Right or wrong: after a swap that breaks the code both must break the same way."""
        rules = swaps.rules()
        for lc, recipe, swap in ALL:
            spec, rule = TESTS[lc], rules[lc] | ({"args": swap["args"]} if swap and "args" in swap else {})
            split, plain = (ready(ast.parse(swaps.glued(recipe, spec, CODE["python"], way)), spec) for way in (True, False))
            for args in [*inputs(rule, spec), *(c["args"] for c in kb.cases(spec["cases"]))]:
                self.assertEqual(split(args), plain(args), f"{lc} {swap and swap['id']} {args}")

    @unittest.skipUnless(STRIPS, "this Node cannot strip types")
    def test_typescript_passes_the_tests(self):
        jobs = [[swaps.glued(r, TESTS[lc], CODE["typescript"], True), TESTS[lc],
                 kb.swapped()[s["id"]]["cases"] if s else kb.cases(TESTS[lc]["cases"])] for lc, r, s in ALL]
        for (lc, _, swap), done in zip(ALL, run_typescript(jobs), strict=True):
            self.assertIn("rows", done, f"{lc} {done}")
            self.assertEqual(all(r["ok"] for r in done["rows"]), swap is None or swaps.turns(swap), f"{lc} {swap and swap['id']}")

    def test_a_function_knows_its_knob_and_so_does_its_call(self):
        owner = {line.strip(): (knob, loop) for line, knob, loop in lines("209", OURS["209"], "python")}
        self.assertEqual(owner["while must_shrink(x, r - l + 1):"], ("shrink", True))
        self.assertEqual(owner["return total >= target"], ("shrink", False))
        self.assertEqual(owner["res = update_inside(res, r - l + 1)"], ("record", True))
        self.assertEqual(owner["def update(res, size):"], ("idle", False))
        self.assertEqual(owner["l += 1"], (None, True))

    def test_a_swap_changes_functions_and_never_the_loop(self):
        for swap in filter(swaps.turns, SWAPS):
            lc = str(swap["lc"])
            was, now = lines(lc, OURS[lc], "python"), lines(lc, swaps.after(OURS[lc], swap), "python")
            self.assertNotEqual(was, now, swap["id"])

    @unittest.skipUnless(NODE, "node is not installed")
    def test_the_page_writes_the_same(self):
        jobs = [[CODE[kit]["functions"]["window"], r["knobs"], WINDOW, r, TESTS[lc], {k: CODE[kit].get(k) for k in ("names", "types", "stub")}]
                for kit in CODE for lc, r, _ in ALL]
        script = ("const k=require('./web/knobs.js');const jobs=JSON.parse(require('fs').readFileSync(0,'utf8'));"
                  "console.log(JSON.stringify(jobs.map(([p,c,e,r,s,t])=>k.functions(p,c,k.namesFor(e,r,s,t)))))")
        done = subprocess.run([NODE, "-e", script], input=json.dumps(jobs), capture_output=True, text=True, cwd=kb.ROOT, check=True)
        want = [lines(lc, r, kit) for kit in CODE for lc, r, _ in ALL]
        self.assertEqual(json.loads(done.stdout), json.loads(json.dumps(want)))


if __name__ == "__main__":
    unittest.main()
