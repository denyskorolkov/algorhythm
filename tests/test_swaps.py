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
ENGINES = kb.engines()


def engine_of(swap):
    return ENGINES[RECIPES[str(swap["lc"])]["engine"]]


def held(swap, kit):
    """The lines the screen marks as broken. A knob in its usual position is the common code."""
    recipe, spec = RECIPES[str(swap["lc"])], TESTS[str(swap["lc"])]
    engine = ENGINES[recipe["engine"]]
    for line, _, every in knobs.assemble(kit["engines"][recipe["engine"]], recipe["knobs"], knobs.names_for(engine, recipe, spec, kit)):
        own = [knob for knob in every if not engine["knobs"][knob][recipe["knobs"][knob]].get("usual")] or ["shared"]
        if line and swap["holds"] in own:
            yield line


class Swaps(unittest.TestCase):
    def test_brute_force_agrees_with_the_code_before_any_swap(self):
        """Otherwise the two could be wrong together after it."""
        truths = tomllib.loads((kb.KB / "swaps.toml").read_text(encoding="utf-8"))["truth"]
        self.assertEqual({int(lc) for lc in truths}, {s["lc"] for s in SWAPS})
        for lc, expression in truths.items():
            spec = TESTS[lc]
            right, run = swaps.truth(expression, spec), ready(ast.parse(swaps.glued(RECIPES[lc], spec, kb.code()["python"])), spec)
            for args in [*inputs(swaps.rules()[lc], spec), *(c["args"] for c in kb.cases(spec["cases"]))]:
                self.assertTrue(RUN.same(run(args), right(args), spec.get("order")), f"{lc} {args}")

    def test_the_stored_answers_are_the_counted_ones(self):
        """count() also runs the turned code against brute force on every tiny input."""
        self.assertEqual({s["id"] for s in SWAPS}, set(COUNTED))
        for swap in SWAPS:
            with self.subTest(swap["id"]):
                self.assertEqual(json.loads(json.dumps(swaps.count(swap))), COUNTED[swap["id"]])

    def test_every_swap_turns_the_code_or_breaks_it(self):
        for swap in SWAPS:
            self.assertTrue(swaps.turns(swap) or "holds" in swap, swap["id"])
            self.assertIn(swap.get("holds", "shared"), ["shared", *engine_of(swap)["knobs"]])
            self.assertNotEqual(COUNTED[swap["id"]]["was"], COUNTED[swap["id"]]["want"])

    def test_every_family_is_on_the_screen(self):
        """Every problem that is an engine with knobs. The exceptions have no lines to link the words to."""
        self.assertEqual({str(s["lc"]) for s in SWAPS}, set(RECIPES))

    def test_a_break_points_at_some_lines_but_not_at_all(self):
        for swap in SWAPS:
            for name, kit in kb.code().items():
                if not swaps.turns(swap):
                    whole = swaps.glued(RECIPES[str(swap["lc"])], TESTS[str(swap["lc"])], kit).split("\n")
                    self.assertTrue(0 < len(list(held(swap, kit))) < len(whole), f"{swap['id']} {name}")

    def test_a_word_linked_by_hand_has_its_line(self):
        for swap in SWAPS:
            self.assertTrue("holds" in swap or ("knobs" in swap and "word" not in swap), swap["id"])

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
            for knob, got in knobs.tune(swaps.edited(TEXT[swap["lc"]], swap), engine_of(swap)).items():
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
