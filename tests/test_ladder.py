"""The two roads to a solution: bring the input to a form, and climb from the simplest input."""
import ast
import json
import tomllib
import unittest

from algorhythm import kb, ladder, shapes
from tests.test_solutions import KIT, RUN

TESTS, LADDER, FREEDOM = kb.tests(), kb.ladder(), kb.freedom()
RULES = tomllib.loads((kb.KB / "ladder.toml").read_text(encoding="utf-8"))
FORMS = {lc: r["shape"] for lc, r in (kb.recipes() | kb.exceptions()).items() if "shape" in r}


def solve(lc, *args):
    return ladder.ready(ast.parse(KIT["solutions"][lc]), TESTS[str(lc)])(list(args))


class Ladder(unittest.TestCase):
    def test_the_stored_steps_are_the_counted_ones(self):
        self.assertEqual(set(LADDER), set(TESTS))
        for lc, spec in TESTS.items():
            with self.subTest(lc=lc):
                counted = ladder.climb(ladder.own_code(lc), RULES[lc], spec)
                self.assertEqual(json.loads(json.dumps(counted)), LADDER[lc])
                self.assertEqual(json.loads(json.dumps(ladder.free(ladder.own_code(lc), RULES[lc], spec))), FREEDOM.get(lc, {}))

    def test_the_ready_solution_climbs_every_step(self):
        """The steps come from the glued code. The solutions are written apart from it, and the answers must agree."""
        for lc, spec in TESTS.items():
            done = RUN.check(KIT["solutions"][int(lc)], spec, LADDER[lc]["steps"])
            self.assertEqual([r for r in done["rows"] if not r["ok"]], [], lc)

    def test_every_step_brings_something_and_the_steps_grow(self):
        for lc, row in LADDER.items():
            sizes = [ladder.weight(s["args"]) for s in row["steps"]]
            self.assertEqual(sizes, sorted(sizes), lc)
            self.assertTrue(sizes and all(s["lines"] for s in row["steps"]), lc)

    def test_a_lost_line_breaks_exactly_at_its_step(self):
        """435 without sorting passes every step until the one that needs sorting."""
        source = ladder.own_code("435").replace("    intervals.sort()\n", "")
        rows = RUN.check(source, TESTS["435"], LADDER["435"]["steps"])["rows"]
        broken = next(i for i, r in enumerate(rows) if not r["ok"])
        self.assertIn(2, LADDER["435"]["steps"][broken]["lines"])
        self.assertTrue(all(r["ok"] for r in rows[:broken]))

    def test_an_endless_loop_is_noticed(self):
        run = ladder.ready(ast.parse("def climb_stairs(n):\n    while True:\n        pass"), TESTS["70"])
        self.assertIs(run([1]), ladder.Endless)

    def test_trees_have_every_shape_once(self):
        found = ladder.trees(4)
        self.assertEqual(len(found), 1 + 1 + 2 + 5 + 14)
        self.assertEqual(len({json.dumps(t) for t in found}), len(found))


class Form(unittest.TestCase):
    def test_a_form_is_allowed_only_where_the_input_is_free(self):
        """Sorting may not spoil the answer, so shuffling may not change it. The same for repeats and a set."""
        for lc, name in FORMS.items():
            need = kb.shapes()[name].get("free")
            if need and lc in FREEDOM:
                self.assertIs(FREEDOM[lc][need], True, f"{lc} {name}")

    def test_two_sum_may_not_be_sorted(self):
        args, want, other, got = FREEDOM["1"]["order"]
        self.assertEqual(sorted(args[0]), sorted(other[0]))
        self.assertNotEqual(sorted(want), sorted(got))

    def test_every_form_has_a_tiny_example(self):
        self.assertEqual(set(kb.samples()), set(FORMS))
        for before, after in shapes.views().values():
            self.assertNotIn(after, before)

    def test_parts_really_make_the_whole(self):
        """What the page says a solution is made of, tried on the smaller solutions themselves."""
        for nums in ([0, 1, -1], [2, -1, -1, 0, 1], [1, 2, 3]):              # 15 = sort + 167 for every number
            row = sorted(nums)
            found = any(solve(167, row[i + 1:], -x) for i, x in enumerate(row))
            self.assertEqual(found, bool(solve(15, nums)))
        for nums in ([2, 7, 9, 3, 1], [5, 1, 1, 5]):                          # 1235 with jobs as long as two houses = 198
            start = list(range(len(nums)))
            self.assertEqual(solve(1235, start, [i + 2 for i in start], nums), solve(198, nums))
        nums = [4, 4, 4, 2, 2, 9]                                             # 347 = count + 215
        counts = {x: nums.count(x) for x in nums}
        edge = solve(215, list(counts.values()), 2)
        self.assertEqual(sorted(x for x, n in counts.items() if n >= edge), sorted(solve(347, nums, 2)))
        sums = [sum([3, 4, -2, 5, 2][:i]) for i in range(6)]                  # 560 = sums from the start + pairs
        self.assertEqual(sum(b - a == 7 for i, b in enumerate(sums) for a in sums[:i]), solve(560, [3, 4, -2, 5, 2], 7))

    def test_parts_name_known_things(self):
        numbers = {p["lc"] for p in kb.problems()}
        for lc, r in (kb.recipes() | kb.exceptions()).items():
            for part in r.get("parts", []):
                self.assertTrue(part in numbers or part in kb.shapes(), f"{lc} {part}")


if __name__ == "__main__":
    unittest.main()
