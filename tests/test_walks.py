"""The runs of solutions line by line, what they keep, concepts and syntax."""
import contextlib
import io
import json
import re
import subprocess
import tempfile
import unittest
from pathlib import Path

from algorhythm import build, concepts, kb, walks
from tests.test_all import NODE
from tests.test_solutions import STRIPS


def wanted(lc):
    return [json.loads(line.rpartition(" -> ")[2]) for line in kb.tests()[lc]["cases"].strip().splitlines()]


class Walks(unittest.TestCase):
    def test_a_traced_run_gives_the_right_answer(self):
        """Watching must not change what the solution does."""
        check = walks.tracer()["check"]
        for lc in map(str, kb.by_lc()):
            spec, rows = kb.tests()[lc], [{"args": args, "want": want} for args, want in zip(walks.cases(lc), wanted(lc))]
            for row in check(walks.code(lc), spec, rows)["rows"]:
                self.assertTrue(row["ok"], (lc, row))
            for args, want in zip(walks.cases(lc), wanted(lc)):
                got = walks.tracer()["trace"](walks.code(lc), spec, json.loads(json.dumps(args)))["got"]
                if spec.get("order"):
                    key = lambda x: json.dumps(sorted(x, key=json.dumps) if isinstance(x, list) else x)
                    got, want = sorted(got, key=key), sorted(want, key=key)
                    got, want = list(map(key, got)), list(map(key, want))
                self.assertEqual(got, want, (lc, args))

    def test_every_problem_has_a_run_to_watch(self):
        for lc, walk in walks.build().items():
            self.assertTrue(walk["runs"], lc)
            lines = len(walk["code"].splitlines())
            for run in walk["runs"]:
                self.assertTrue(all(1 <= frame[0] <= lines for frame in run["frames"]), lc)

    def test_conditions_show_values(self):
        walk = walks.build()["209"]
        asked = [frame[3] for frame in walk["runs"][0]["frames"] if walk["code"].splitlines()[frame[0] - 1].strip().startswith("while")]
        self.assertIn(["13 ≥ 9", True], asked)

    def test_no_python_address_on_the_page(self):
        self.assertNotIn(" object at 0x", json.dumps([walks.build(), concepts.build()]))

    def test_an_endless_loop_stops(self):
        got = walks.tracer()["trace"]("def f(n):\n    while True:\n        n += 1", {"name": "f", "args": ["n: int"]}, [1])
        self.assertTrue("error" in got)

    def test_what_a_solution_keeps(self):
        keeps = {lc: walk["keeps"] for lc, walk in walks.build().items()}
        for lc, want in {"1": ["dict"], "15": ["set"], "739": ["stack"], "102": ["queue"], "295": ["heap"], "104": ["calls"], "322": ["list"], "209": [], "743": ["heap", "dict"]}.items():
            self.assertEqual(keeps[lc], want, lc)

    def test_lines_that_put_and_ask(self):
        walk = walks.build()["1"]
        lines = [None, *walk["code"].splitlines()]
        self.assertEqual([lines[n].strip() for n in walk["uses"]["put"]], ["memory[x] = i"])
        self.assertIn("if target - x in memory:", [lines[n].strip() for n in walk["uses"]["ask"]])


class Concepts(unittest.TestCase):
    def test_every_problem_stands_on_something(self):
        known = {lc for row in concepts.build().values() for lc in row["lcs"]}
        self.assertEqual(set(kb.by_lc()) - known, set())

    def test_a_concept_needs_only_those_above_it(self):
        seen = set()
        for name, row in concepts.build().items():
            self.assertLessEqual(set(row["needs"]), seen, name)
            self.assertTrue(row["lcs"], name)
            seen.add(name)

    def test_small_runs_stay_small(self):
        for name, row in concepts.build().items():
            self.assertLessEqual(len(row["runs"][0]["frames"]), 60, name)


class Syntax(unittest.TestCase):
    def test_an_example_is_an_example_of_itself(self):
        for language, kit in kb.code().items():
            for name, piece in kit["syntax"].items():
                self.assertTrue(any(re.search(piece["re"], line) for line in piece["code"].splitlines()), (language, name))

    def test_python_examples_print_what_the_card_says(self):
        prelude = walks.tracer()["PRELUDE"]
        for name, piece in kb.code()["python"]["syntax"].items():
            names, printed = {}, io.StringIO()
            exec(prelude, names)
            with contextlib.redirect_stdout(printed):
                exec(piece["code"], names)
            self.assertEqual(printed.getvalue().rstrip(), piece["gives"].rstrip(), name)

    @unittest.skipUnless(STRIPS, "this Node cannot strip types")
    def test_typescript_examples_print_what_the_card_says(self):
        pieces = kb.code()["typescript"]["syntax"]
        script = """
            const { stripTypeScriptTypes: strip } = require("module"), { format } = require("util");
            const run = require("fs").readFileSync("code/typescript/run.js", "utf8"), out = {};
            for (const [name, code] of Object.entries(JSON.parse(process.argv[1]))) {
              const said = [];
              new Function("console", `${run}\n;{${strip(code)}\n}`)({ log: (...a) => said.push(format(...a)) });
              out[name] = said.join("\\n");
            }
            console.log(JSON.stringify(out));"""
        done = subprocess.run([NODE, "--no-warnings", "-e", script, json.dumps({name: piece["code"] for name, piece in pieces.items()})], capture_output=True, text=True, cwd=kb.ROOT)
        self.assertEqual(done.returncode, 0, done.stderr[-400:])
        self.assertEqual(json.loads(done.stdout), {name: piece["gives"].rstrip() for name, piece in pieces.items()})


class Edited(unittest.TestCase):
    """The reader changes the code and runs it."""
    def trace(self, code, args=([1, 2], 3)):
        return walks.tracer()["trace"](code, {"fn": "two_sum", **{k: v for k, v in kb.tests()["1"].items() if k != "cases"}}, list(args))

    def test_a_broken_run_is_shown_up_to_the_line_that_broke(self):
        done = self.trace(walks.code("1").replace("memory[x] = i", "memory[x] = missing"))
        self.assertIn("NameError", done["error"])
        self.assertEqual(walks.code("1").splitlines()[done["frames"][-1][0] - 1].strip(), "memory[x] = i")

    def test_code_that_does_not_load_gives_only_the_error(self):
        done = self.trace("def two_sum(nums, target)\n    return 1")
        self.assertIn("SyntaxError", done["error"])
        self.assertNotIn("frames", done)

    def test_an_endless_loop_is_stopped(self):
        done = self.trace("def two_sum(nums, target):\n    while True:\n        target += 1")
        self.assertIn("error", done)

    def test_every_problem_climbs_from_its_smallest_input(self):
        for lc, walk in walks.build().items():
            self.assertEqual([r["args"] for r in walk["climb"]], [s["args"] for s in kb.ladder()[lc]["steps"]], lc)
            self.assertTrue(all("got" in r and r["frames"] for r in walk["climb"]), lc)


@unittest.skipUnless(NODE, "node is not installed")
class Script(unittest.TestCase):
    def test_the_built_page_can_be_read_by_a_browser(self):
        """All the files in web/ become one script, so a name declared twice stops the whole page."""
        with tempfile.TemporaryDirectory() as out:
            page = build.build(out=Path(out)).read_text(encoding="utf-8")
            scripts = re.findall(r"<script>(.*?)</script>", page, re.S)
            self.assertTrue(scripts)
            for n, script in enumerate(scripts):
                (Path(out) / f"{n}.js").write_text(script, encoding="utf-8")
                got = subprocess.run([NODE, "--check", f"{out}/{n}.js"], capture_output=True, text=True)
                self.assertEqual(got.returncode, 0, got.stderr[-400:])
