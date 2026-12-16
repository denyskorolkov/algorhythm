"""Every ready solution against every test case, and the runner against broken code."""
import importlib.util
import json
import unittest

from algorhythm import kb

KIT = kb.code()["python"]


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


if __name__ == "__main__":
    unittest.main()
