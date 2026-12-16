"""Every ready solution against every test case, and the runners against broken code."""
import importlib.util
import json
import subprocess
import unittest

from algorhythm import kb
from tests.test_all import NODE

KIT, TS = kb.code()["python"], kb.code()["typescript"]


def runner():
    """code/python/run.py, the same file the page gives to Pyodide."""
    spec = importlib.util.spec_from_file_location("run", kb.ROOT / "code" / "python" / "run.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


RUN, TESTS = runner(), kb.tests()


class Solutions(unittest.TestCase):
    def test_every_problem_has_tests(self):
        self.assertEqual({int(lc) for lc in TESTS}, {p["lc"] for p in kb.problems()})
        for lc, spec in TESTS.items():
            self.assertGreaterEqual(len(kb.cases(spec["cases"])), 2, lc)

    def test_every_solution_passes(self):
        for lc, spec in TESTS.items():
            with self.subTest(lc=lc):
                done = RUN.check(KIT["solutions"][int(lc)], spec, kb.cases(spec["cases"]))
                self.assertNotIn("error", done)
                self.assertEqual([r for r in done["rows"] if not r["ok"]], [])


class Runner(unittest.TestCase):
    def check(self, lc, source, cases=None):
        spec = TESTS[str(lc)]
        return RUN.check(source, spec, cases or kb.cases(spec["cases"]), KIT["solutions"][lc])

    def test_the_wrong_pattern_fails(self):
        """560 is the lesson of the page: a window looks right and breaks on a minus."""
        window = ("def subarray_sum(nums, k):\n    l = total = count = 0\n    for r, x in enumerate(nums):\n        total += x\n"
                  "        while total > k and l <= r:\n            total -= nums[l]\n            l += 1\n"
                  "        count += total == k\n    return count\n")
        self.assertEqual([r["ok"] for r in self.check(560, window)["rows"]], [False, False, True, True])

    def test_steps_instead_of_weights_fail(self):
        """743 with a plain queue: the first arrival is not the cheapest."""
        bfs = ("def network_delay_time(times, n, k):\n    queue, done = deque([(k, 0)]), {k: 0}\n    while queue:\n"
               "        node, t = queue.popleft()\n        for a, b, more in times:\n            if a == node and b not in done:\n"
               "                done[b] = t + more\n                queue.append((b, t + more))\n"
               "    return max(done.values()) if len(done) == n else -1\n")
        self.assertEqual([r["ok"] for r in self.check(743, bfs)["rows"]], [False, True, True])

    def test_an_empty_stub_runs_and_fails(self):
        for lc, spec in TESTS.items():
            stub = KIT["stub"]
            if "class" in spec:
                continue
            args = ", ".join(a.partition(":")[0] for a in spec["args"])
            done = self.check(int(lc), stub["function"].replace("{name}", spec["name"]).replace("{args}", args))
            self.assertFalse(all(r["ok"] for r in done["rows"]), lc)

    def test_errors_name_the_line(self):
        self.assertEqual(self.check(560, "def subarray_sum(nums, k):\n    return nums[99]")["rows"][0]["error"],
                         "IndexError: list index out of range (line 2)")
        self.assertIn("(line 2)", self.check(560, "def subarray_sum(nums, k):\n    return nums[")["error"])
        self.assertEqual(self.check(560, "x = 1")["error"], "NameError: the code does not define subarray_sum")

    def test_a_case_without_an_answer_asks_the_ready_solution(self):
        done = self.check(560, "def subarray_sum(nums, k):\n    print('hi')\n    return 2", [{"args": [[1, 2, 3], 3]}])
        self.assertEqual(done["rows"], [{"ok": True, "want": 2, "got": 2, "printed": "hi"}])

    def test_order_matters_only_where_it_should(self):
        self.assertTrue(RUN.same([1, 0], [0, 1], "any"))
        self.assertFalse(RUN.same([1, 0], [0, 1], None))
        self.assertFalse(RUN.same([[2, 1]], [[1, 2]], "any"))
        self.assertTrue(RUN.same([[2, 1], []], [[], [1, 2]], "deep"))

    def test_a_shallow_copy_is_not_a_copy(self):
        self.assertIn("original list", self.check(138, "def copy_random_list(head):\n    return head")["rows"][0]["error"])

    def test_the_page_gets_plain_json(self):
        spec = TESTS["1"]
        out = RUN.check_json("def two_sum(nums, target):\n    return (2, 3), {1}, inf", json.dumps(spec),
                             json.dumps(kb.cases(spec["cases"])), KIT["solutions"][1])
        self.assertIn("not JSON compliant", json.loads(out)["rows"][0]["error"])


def strips_types():
    js = "process.exit(require('module').stripTypeScriptTypes ? 0 : 1)"
    return bool(NODE) and subprocess.run([NODE, "-e", js], capture_output=True).returncode == 0


STRIPS = strips_types()


def run_typescript(jobs):
    """[[source, spec, cases, reference], …] -> the answers of code/typescript/run.js."""
    out = subprocess.run([NODE, str(kb.ROOT / "tests" / "typescript.js")], input=json.dumps({"checker": TS["run"], "jobs": jobs}),
                         capture_output=True, text=True, encoding="utf-8", check=True)
    return json.loads(out.stdout)


@unittest.skipUnless(STRIPS, "needs Node 22.13 or newer")
class TypeScript(unittest.TestCase):
    """code/typescript/run.js, the same file the page gives to its worker. It must answer the way run.py does."""

    def check(self, lc, source, cases=None):
        spec = TESTS[str(lc)]
        return run_typescript([[source, spec, cases or kb.cases(spec["cases"]), TS["solutions"][lc]]])[0]

    def test_every_solution_passes(self):
        done = run_typescript([[TS["solutions"][int(lc)], spec, kb.cases(spec["cases"]), ""] for lc, spec in TESTS.items()])
        for (lc, spec), one in zip(TESTS.items(), done, strict=True):
            with self.subTest(lc=lc):
                self.assertNotIn("error", one)
                self.assertEqual(len(one["rows"]), len(kb.cases(spec["cases"])))
                self.assertEqual([r for r in one["rows"] if not r["ok"]], [])

    def test_the_wrong_pattern_fails(self):
        window = ("function subarraySum(nums: number[], k: number): number {\n  let l = 0, total = 0, count = 0;\n"
                  "  for (const [r, x] of nums.entries()) {\n    total += x;\n    while (total > k && l <= r) total -= nums[l++];\n"
                  "    if (total === k) count++;\n  }\n  return count;\n}\n")
        self.assertEqual([r["ok"] for r in self.check(560, window)["rows"]], [False, False, True, True])

    def test_an_empty_function_runs_and_fails(self):
        camel = lambda name: "".join(p if not i else p.capitalize() for i, p in enumerate(name.split("_")))
        specs = {lc: spec for lc, spec in TESTS.items() if "name" in spec}
        done = run_typescript([[f"function {camel(s['name'])}() {{}}", s, kb.cases(s["cases"]), ""] for s in specs.values()])
        for lc, one in zip(specs, done, strict=True):
            self.assertFalse(all(r["ok"] for r in one["rows"]), lc)

    def test_errors_name_the_line(self):
        broken = "type Sum = number;\nfunction subarraySum(nums: any): Sum {\n  return nums.no.way;\n}"
        self.assertEqual(self.check(560, broken)["rows"][0]["error"], "TypeError: Cannot read properties of undefined (reading 'way') (line 3)")
        self.assertIn("SyntaxError", self.check(560, "function subarraySum() {\n  return nums[")["error"])
        self.assertEqual(self.check(560, "const x: number = 1;")["error"], "ReferenceError: the code does not define subarraySum")
        self.assertEqual(self.check(303, "class NumArray {}")["rows"][0]["error"], "TypeError: NumArray has no method sumRange")

    def test_a_case_without_an_answer_asks_the_ready_solution(self):
        done = self.check(560, "function subarraySum() {\n  console.log('hi', [1, 2], undefined);\n  return 2;\n}", [{"args": [[1, 2, 3], 3]}])
        self.assertEqual(done["rows"], [{"ok": True, "want": 2, "got": 2, "printed": "hi [1,2] undefined"}])

    def test_order_matters_only_where_it_should(self):
        ok = lambda lc, name, got, want: self.check(lc, f"const {name} = () => {got};", [{"args": [], "want": want}])["rows"][0]["ok"]
        self.assertTrue(ok(1, "twoSum", "[1, 0]", [0, 1]))
        self.assertFalse(ok(167, "twoSumSorted", "[1, 0]", [0, 1]))
        self.assertFalse(ok(56, "merge", "[[2, 1]]", [[1, 2]]))
        self.assertTrue(ok(78, "subsets", "[[2, 1], []]", [[], [1, 2]]))

    def test_a_shallow_copy_is_not_a_copy(self):
        self.assertIn("original list", self.check(138, "const copyRandomList = (head: Node) => head;")["rows"][0]["error"])

    def test_the_page_gets_plain_json(self):
        got = lambda answer: self.check(1, f"const twoSum = () => {answer};")["rows"][0]
        self.assertEqual(got("new Set([2, 3])")["got"], [2, 3])
        self.assertIn("not JSON compliant", got("[2, Infinity]")["error"])


if __name__ == "__main__":
    unittest.main()
