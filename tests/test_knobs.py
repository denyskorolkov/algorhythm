"""Recipes: does a problem really come down to an engine and a few knobs?"""
import json
import subprocess
import unittest

from algorhythm import corpus, kb, knobs
from tests.test_all import CACHE, NODE
from tests.test_solutions import RUN, STRIPS, run_typescript

ENGINES, RECIPES, TESTS, CODE = kb.engines(), kb.recipes(), kb.tests(), kb.code()
TEXT = {str(p["lc"]): p["text"] for p in kb.problems()}


def glued(lc, kit="python", **turned):
    """The code of a recipe, with some knobs turned to another value."""
    recipe = RECIPES[lc]
    engine = ENGINES[recipe["engine"]]
    names = knobs.names_for(engine, recipe, TESTS[lc], CODE[kit])
    return knobs.assemble(CODE[kit]["engines"][recipe["engine"]], recipe["knobs"] | turned, names)


def passes(lc, **turned):
    source = "\n".join(line for line, _ in glued(lc, **turned))
    done = RUN.check(source, TESTS[lc], kb.cases(TESTS[lc]["cases"]))
    return bool(done.get("rows")) and all(r["ok"] for r in done["rows"])


class Data(unittest.TestCase):
    def test_every_window_problem_has_a_recipe_or_a_reason(self):
        window = {str(p["lc"]) for p in kb.problems() if p["main"] == "window"}
        self.assertLessEqual(window, set(RECIPES))
        self.assertLessEqual(set(RECIPES) | set(kb.exceptions()), set(TEXT))

    def test_recipes_turn_every_knob_to_a_known_value(self):
        for lc, r in RECIPES.items():
            engine = ENGINES[r["engine"]]
            self.assertEqual(list(r["knobs"]), list(engine["knobs"]), lc)
            for knob, value in r["knobs"].items():
                rule = engine["knobs"][knob][value]
                self.assertLessEqual(rule.get("needs", {}).items(), r["knobs"].items(), f"{lc} {knob}")
            self.assertLessEqual(set(r["names"]), set(engine["names"]), lc)

    def test_a_value_needs_only_earlier_knobs(self):
        for engine in ENGINES.values():
            order = list(engine["knobs"])
            for i, knob in enumerate(order):
                for rule in engine["knobs"][knob].values():
                    for other, value in rule.get("needs", {}).items():
                        self.assertIn(other, order[:i])
                        self.assertIn(value, engine["knobs"][other])

    def test_labels_use_the_same_values(self):
        for name, rows in kb.labels().items():
            for lc, line in rows.items():
                for value, values in zip(line.split(), ENGINES[name]["knobs"].values(), strict=True):
                    self.assertIn(value, {*values, "-"}, lc)
        for lc, r in RECIPES.items():
            self.assertEqual(kb.labels()[r["engine"]][lc].split(), list(r["knobs"].values()), lc)


class Code(unittest.TestCase):
    def test_glued_code_passes_the_tests(self):
        for lc in RECIPES:
            with self.subTest(lc=lc):
                self.assertTrue(passes(lc))

    @unittest.skipUnless(STRIPS, "Node 22.13 or newer is not installed")
    def test_glued_typescript_passes_the_tests(self):
        jobs = [("\n".join(line for line, _ in glued(lc, "typescript")), TESTS[lc], kb.cases(TESTS[lc]["cases"]), "") for lc in RECIPES]
        for lc, done in zip(RECIPES, run_typescript(jobs), strict=True):
            self.assertTrue(done.get("rows") and all(r["ok"] for r in done["rows"]), f"{lc} {done}")

    def test_a_wrong_knob_is_caught(self):
        self.assertFalse(passes("3", record="shortest"))
        self.assertFalse(passes("904", shrink="repeat"))
        self.assertFalse(passes("992", passes="one"))
        self.assertFalse(passes("209", record="longest"))

    def test_every_code_language_can_glue_every_recipe(self):
        for kit in CODE:
            for lc in RECIPES:
                for line, _ in glued(lc, kit):
                    self.assertNotIn("<<", line, f"{kit} {lc}")

    def test_lines_know_their_knob(self):
        owner = {line.strip(): knob for line, knob in glued("209")}
        self.assertEqual(owner["while total >= target:"], "shrink")
        self.assertEqual(owner["best = min(best, r - l + 1)"], "record")
        self.assertEqual(owner["total += x"], "remember")
        self.assertIsNone(owner["l += 1"])


class Reading(unittest.TestCase):
    def read(self, text):
        return {knob: (got["value"], got["how"]) for knob, got in knobs.tune(text, ENGINES["window"]).items()}

    def test_longest_and_shortest_turn_the_same_knob_differently(self):
        self.assertEqual(self.read("the longest substring")["record"], ("longest", "phrase"))
        self.assertEqual(self.read("the shortest substring")["record"], ("shortest", "phrase"))

    def test_a_silent_knob_stays_out(self):
        """904 hides its limit in a story about baskets."""
        self.assertEqual(self.read(TEXT["904"]), {"record": ("longest", "phrase"), "passes": ("one", "usual")})

    def test_a_value_pulls_what_it_needs(self):
        got = self.read(TEXT["567"])
        self.assertEqual((got["record"], got["shrink"]), (("match", "phrase"), ("size", "needs")))

    def test_phrases_never_contradict_our_recipes(self):
        for lc, r in RECIPES.items():
            for knob, (value, _) in self.read(TEXT[lc]).items():
                self.assertEqual(value, r["knobs"][knob], f"{lc} {knob}")


class Neighbours(unittest.TestCase):
    def near(self, lc):
        return knobs.neighbours(ENGINES["window"], RECIPES[lc]["knobs"], RECIPES, lc)

    def test_the_closest_comes_first(self):
        self.assertEqual(self.near("3")[0], ("904", ["shrink"]))
        self.assertEqual(self.near("992")[0], ("904", ["record", "passes"]))

    def test_distance_is_the_same_both_ways(self):
        for a in RECIPES:
            for b, differ in self.near(a):
                self.assertEqual(dict(self.near(b))[a], differ)


@unittest.skipUnless(NODE, "node is not installed")
class Page(unittest.TestCase):
    def test_the_page_makes_the_same_moves(self):
        texts = ["", *TEXT.values()] + ([r["text"] for r in corpus.load()] if CACHE.exists() else [])
        js = """
            const K = require(process.argv[1]), D = JSON.parse(require("fs").readFileSync(0, "utf8"));
            const engine = D.engines.window, parts = D.kit.engines.window;
            const glue = (r, lc, kit) => K.assemble(kit.engines[r.engine], r.knobs, K.namesFor(D.engines[r.engine], r, D.tests[lc], kit));
            console.log(JSON.stringify({
              read: D.texts.map((t) => K.tune(t, engine)),
              code: Object.values(D.code).map((kit) => Object.entries(D.recipes).map(([lc, r]) => glue(r, lc, kit))),
              blank: K.assemble(parts, {}, engine.names),
              near: Object.entries(D.recipes).map(([lc, r]) => K.neighbours(engine, r.knobs, D.recipes, lc)),
              far: K.neighbours(engine, {}, D.recipes)}));"""
        parts = CODE["python"]["engines"]["window"]
        given = {"engines": ENGINES, "code": CODE, "kit": CODE["python"], "recipes": RECIPES, "tests": TESTS, "texts": texts}
        out = subprocess.run([NODE, "-e", js, str(kb.ROOT / "web" / "knobs.js")], input=json.dumps(given),
                             capture_output=True, text=True, check=True)
        plain, engine = lambda v: json.loads(json.dumps(v)), ENGINES["window"]
        self.assertEqual(json.loads(out.stdout), plain({
            "read": [knobs.tune(t, engine) for t in texts],
            "code": [[glued(lc, kit) for lc in sorted(RECIPES, key=int)] for kit in CODE],
            "blank": knobs.assemble(parts, {}, engine["names"]),
            "near": [self.near(lc) for lc in sorted(RECIPES, key=int)],
            "far": knobs.neighbours(engine, {}, RECIPES)}))

    near = Neighbours.near


if __name__ == "__main__":
    unittest.main()
