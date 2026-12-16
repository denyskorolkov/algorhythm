"""One word of the statement changes: the code follows it, or it breaks, and the page says which."""
import ast
import json
import tomllib
import unittest

from algorhythm import kb, knobs, swaps
from algorhythm.detect import detect
from algorhythm.ladder import inputs, ready
from tests.test_solutions import RUN, STRIPS, run_typescript

TESTS, RECIPES, SWAPS, COUNTED = kb.tests(), kb.recipes(), kb.swaps(), kb.swapped()
TEXT = {p["lc"]: p["text"] for p in kb.problems()}
ENGINE = kb.engines()["window"]


class Swaps(unittest.TestCase):
    def test_brute_force_agrees_with_the_code_before_any_swap(self):
        """Otherwise the two could be wrong together after it."""
        truths = tomllib.loads((kb.KB / "swaps.toml").read_text(encoding="utf-8"))["truth"]
        self.assertEqual({int(lc) for lc in truths}, {s["lc"] for s in SWAPS})
        for lc, expression in truths.items():
            spec = TESTS[lc]
            right, run = swaps.truth(expression, spec), ready(ast.parse(swaps.glued(RECIPES[lc], spec, kb.code()["python"])), spec)
            for args in [*inputs(swaps.rules()[lc], spec), *(c["args"] for c in kb.cases(spec["cases"]))]:
                self.assertEqual(run(args), right(args), f"{lc} {args}")

    def test_the_stored_answers_are_the_counted_ones(self):
        """count() also runs the turned code against brute force on every tiny input."""
        self.assertEqual({s["id"] for s in SWAPS}, set(COUNTED))
        for swap in SWAPS:
            with self.subTest(swap["id"]):
                self.assertEqual(json.loads(json.dumps(swaps.count(swap))), COUNTED[swap["id"]])

    def test_every_swap_turns_the_code_or_breaks_it(self):
        for swap in SWAPS:
            self.assertTrue(swaps.turns(swap) or "holds" in swap, swap["id"])
            self.assertIn(swap.get("holds", "shared"), ["shared", *ENGINE["knobs"]])
            self.assertNotEqual(COUNTED[swap["id"]]["was"], COUNTED[swap["id"]]["want"])

    def test_one_swap_is_one_fact(self):
        """Two words changed at once hide which of them moved the code. Only the limits may repeat the word."""
        for swap in SWAPS:
            limits = TEXT[swap["lc"]].partition("Limits:")[2]
            self.assertTrue(all(old in limits for old, _ in swap["edits"][1:]), swap["id"])
            self.assertLessEqual(len(swap.get("knobs", {}) | swap.get("names", {})), 1, swap["id"])

    def test_every_problem_can_start_with_a_break(self):
        self.assertEqual({s["lc"] for s in SWAPS if not swaps.turns(s)}, {s["lc"] for s in SWAPS})

    def test_the_words_stand_in_the_statement_once(self):
        for swap in SWAPS:
            self.assertNotEqual(swaps.edited(TEXT[swap["lc"]], swap), TEXT[swap["lc"]])
            if "word" in swap:
                self.assertEqual(TEXT[swap["lc"]].count(swap["word"]), 1, swap["id"])
                self.assertIn(swap["word"], " ".join(old for old, _ in swap["edits"]))

    def test_no_phrase_contradicts_a_swap(self):
        """After a swap a phrase may be silent, the screen says so. It may not turn a knob the wrong way."""
        for swap in SWAPS:
            want = swaps.after(RECIPES[str(swap["lc"])], swap)["knobs"]
            for knob, got in knobs.tune(swaps.edited(TEXT[swap["lc"]], swap), ENGINE).items():
                if swaps.turns(swap):
                    self.assertEqual(got["value"], want[knob], f"{swap['id']} {knob}")

    def test_negative_numbers_break_209(self):
        row = COUNTED["209-negative"]
        self.assertEqual((row["args"], row["was"], row["want"]), ([[-1, 1], 1], 0, 1))
        swap = next(s for s in SWAPS if s["id"] == "209-negative")
        self.assertIn("window-negative", detect(swaps.edited(TEXT[209], swap))["anti"])

    @unittest.skipUnless(STRIPS, "this Node cannot strip types")
    def test_typescript_turns_and_breaks_the_same_way(self):
        jobs, kit = [], kb.code()["typescript"]
        for swap in SWAPS:
            spec, recipe = TESTS[str(swap["lc"])], RECIPES[str(swap["lc"])]
            jobs.append([swaps.glued(swaps.after(recipe, swap), spec, kit), spec, COUNTED[swap["id"]]["cases"]])
        for swap, done in zip(SWAPS, run_typescript(jobs), strict=True):
            self.assertIn("rows", done, swap["id"])
            self.assertEqual(done["rows"][0]["ok"], swaps.turns(swap), swap["id"])
            if swaps.turns(swap):
                self.assertTrue(all(r["ok"] for r in done["rows"]), swap["id"])


if __name__ == "__main__":
    unittest.main()
