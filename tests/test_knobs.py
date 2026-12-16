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
    source = "\n".join(line for line, *_ in glued(lc, **turned))
    done = RUN.check(source, TESTS[lc], kb.cases(TESTS[lc]["cases"]))
    return bool(done.get("rows")) and all(r["ok"] for r in done["rows"])


class Data(unittest.TestCase):
    def test_every_problem_has_a_recipe_or_a_reason(self):
        self.assertEqual(set(RECIPES) | set(kb.exceptions()), set(TEXT))
        self.assertFalse(set(RECIPES) & set(kb.exceptions()))

    def test_every_value_of_every_knob_is_used(self):
        """A value without a problem is a guess nobody has run."""
        for name, engine in ENGINES.items():
            for i, (knob, values) in enumerate(engine["knobs"].items()):
                self.assertEqual({r["knobs"][knob] for r in RECIPES.values() if r["engine"] == name}, set(values), f"{name} {knob}")

    def test_a_form_is_named_the_same_in_both_places(self):
        for lc, r in RECIPES.items():
            if "shape" in r["knobs"]:
                self.assertEqual(r["knobs"]["shape"], r.get("shape") if r.get("shape") in ENGINES[r["engine"]]["knobs"]["shape"] else "as-is", lc)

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
            if r["engine"] == "window":                        # the other engines are labelled on unseen problems only
                self.assertEqual(kb.labels()["window"][lc].split(), list(r["knobs"].values()), lc)


class Code(unittest.TestCase):
    def test_glued_code_passes_the_tests(self):
        for lc in RECIPES:
            with self.subTest(lc=lc):
                self.assertTrue(passes(lc))

    @unittest.skipUnless(STRIPS, "Node 22.13 or newer is not installed")
    def test_glued_typescript_passes_the_tests(self):
        jobs = [("\n".join(line for line, *_ in glued(lc, "typescript")), TESTS[lc], kb.cases(TESTS[lc]["cases"]), "") for lc in RECIPES]
        for lc, done in zip(RECIPES, run_typescript(jobs), strict=True):
            self.assertTrue(done.get("rows") and all(r["ok"] for r in done["rows"]), f"{lc} {done}")

    def test_a_wrong_knob_is_caught(self):
        self.assertFalse(passes("3", record="shortest"))
        self.assertFalse(passes("904", shrink="repeat"))
        self.assertFalse(passes("992", passes="one"))
        self.assertFalse(passes("209", record="longest"))
        self.assertFalse(passes("560", shape="as-is"))
        self.assertFalse(passes("84", wait="greater"))
        self.assertFalse(passes("435", touch="together"))
        self.assertFalse(passes("11", move="both"))
        self.assertFalse(passes("1011", range="rates"))
        self.assertFalse(passes("207", enter="unseen"))
        self.assertFalse(passes("543", record="root"))
        self.assertFalse(passes("39", choices="later"))
        self.assertFalse(passes("322", combine="ways"))
        self.assertFalse(passes("347", record="kth"))

    def test_every_code_language_can_glue_every_recipe(self):
        for kit in CODE:
            for lc in RECIPES:
                for line, *_ in glued(lc, kit):
                    self.assertNotIn("<<", line, f"{kit} {lc}")

    def test_lines_know_their_knob(self):
        owner = {line.strip(): knob for line, knob, _ in glued("209")}
        self.assertEqual(owner["while total >= target:"], "shrink")
        self.assertEqual(owner["best = min(best, r - l + 1)"], "record")
        self.assertEqual(owner["total += x"], "remember")
        self.assertIsNone(owner["l += 1"])


    def test_only_an_unclear_piece_is_a_function(self):
        """Adding the size of the window does not show that it counts subarrays, so it has a name. The word lights it too."""
        for kit, name in (("python", "count_ending_at_r("), ("typescript", "countEndingAtR(")):
            for lc in ("3", "209", "567", "904", "992"):
                owners = [knob for line, knob, _ in glued(lc, kit) if name in line]
                self.assertEqual(owners, ["record"] * 2 if lc == "992" else [], f"{kit} {lc}")


class Reading(unittest.TestCase):
    def read(self, text, engine="window"):
        return {knob: (got["value"], got["how"]) for knob, got in knobs.tune(text, ENGINES[engine]).items()}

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
            for knob, (value, _) in self.read(TEXT[lc], r["engine"]).items():
                self.assertEqual(value, r["knobs"][knob], f"{lc} {knob}")


def family(lc):
    return {n: r for n, r in RECIPES.items() if r["engine"] == RECIPES[lc]["engine"]}


class Neighbours(unittest.TestCase):
    def near(self, lc):
        return knobs.neighbours(ENGINES[RECIPES[lc]["engine"]], RECIPES[lc]["knobs"], family(lc), lc)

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
            const own = (name) => Object.fromEntries(Object.entries(D.recipes).filter(([, r]) => r.engine === name));
            const glue = (r, lc, kit) => K.assemble(kit.engines[r.engine], r.knobs, K.namesFor(D.engines[r.engine], r, D.tests[lc], kit));
            const each = (f) => Object.fromEntries(Object.entries(D.engines).map(([name, engine]) => [name, f(name, engine)]));
            console.log(JSON.stringify({
              read: each((name, engine) => D.texts.map((t) => K.tune(t, engine))),
              code: Object.values(D.code).map((kit) => Object.entries(D.recipes).map(([lc, r]) => glue(r, lc, kit))),
              blank: Object.values(D.code).map((kit) => each((name, engine) => K.assemble(kit.engines[name], {}, engine.names))),
              near: Object.entries(D.recipes).map(([lc, r]) => K.neighbours(D.engines[r.engine], r.knobs, own(r.engine), lc)),
              far: each((name, engine) => K.neighbours(engine, {}, own(name)))}));"""
        given = {"engines": ENGINES, "code": CODE, "recipes": RECIPES, "tests": TESTS, "texts": texts}
        out = subprocess.run([NODE, "-e", js, str(kb.ROOT / "web" / "knobs.js")], input=json.dumps(given),
                             capture_output=True, text=True, check=True)
        plain, order = lambda v: json.loads(json.dumps(v)), sorted(RECIPES, key=int)
        want, got = plain({
            "read": {name: [knobs.tune(t, engine) for t in texts] for name, engine in ENGINES.items()},
            "code": [[glued(lc, kit) for lc in order] for kit in CODE],
            "blank": [{name: knobs.assemble(kit["engines"][name], {}, engine["names"]) for name, engine in ENGINES.items()} for kit in CODE.values()],
            "near": [self.near(lc) for lc in order],
            "far": {name: knobs.neighbours(engine, {}, {lc: r for lc, r in RECIPES.items() if r["engine"] == name}) for name, engine in ENGINES.items()}}), json.loads(out.stdout)
        for part in want:
            self.assertTrue(got[part] == want[part], part)

    near = Neighbours.near


if __name__ == "__main__":
    unittest.main()
