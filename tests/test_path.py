"""The order of learning, the days between reviews, and the moves that patterns share."""
import json
import shutil
import subprocess
import unittest

from algorhythm import kb, moves, path

NODE = shutil.which("node")


def ask(js, given):
    """Run web/memory.js: `js` is an expression that sees its functions and `x`."""
    script = ("const { recall, sitting, exam, longAway, spread, fromPlan, knows, readCopy, joinCopy } = require(process.argv[1]), x = JSON.parse(require('fs').readFileSync(0, 'utf8'));"
              f"console.log(JSON.stringify({js}))")
    out = subprocess.run([NODE, "-e", script, str(kb.ROOT / "web" / "memory.js")], input=json.dumps(given),
                         capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


class Path(unittest.TestCase):
    def setUp(self):
        self.order, self.by = path.build(), kb.by_lc()
        self.main = [self.by[lc]["main"] for lc in self.order]

    def test_every_problem_stands_in_it_once(self):
        self.assertEqual(sorted(self.order), sorted(self.by))

    def test_a_pattern_has_time_to_be_forgotten(self):
        for p in set(self.main):
            at = [i for i, x in enumerate(self.main) if x == p]
            self.assertTrue(all(b - a >= path.GAPS[0] for a, b in zip(at, at[1:])), (p, at))

    def test_from_simple_to_complex(self):
        level = [path.LEVELS.index(self.by[lc]["level"]) for lc in self.order]
        self.assertEqual(set(level[:9]), {0})
        self.assertEqual(level[-1], 2)
        thirds = [sum(part) / len(part) for part in (level[:18], level[18:36], level[36:])]
        self.assertEqual(thirds, sorted(thirds))

    def test_inside_a_pattern_the_simple_one_comes_first(self):
        for p in set(self.main):
            own = [path.weight(lc) for lc, x in zip(self.order, self.main) if x == p]
            self.assertEqual(own, sorted(own), p)


@unittest.skipUnless(NODE, "needs node")
class Memory(unittest.TestCase):
    GROUP = "(id) => id.slice(0, id.indexOf('-'))"

    def test_gaps_grow_and_a_mistake_takes_the_progress_back(self):
        """A miss means: not known from today on. Saying "I know it" again starts from the first gap."""
        js = "(() => { let row, day = 0; return x.map((good) => { row = recall(row, good, day); const wait = row.due - day; day = row.due; return [row.box, wait]; }); })()"
        self.assertEqual(ask(js, [True, True, True, False, True, True, True, True, True, True, True]),
                         [[0, 1], [1, 3], [2, 7], [-1, 0], [0, 1], [1, 3], [2, 7], [3, 16], [4, 35], [5, 90], [5, 90]])
        self.assertEqual(ask("recall(undefined, false, 5)", None), {"box": -1, "due": 5})

    def test_an_answer_ahead_of_its_day_proves_nothing(self):
        row = {"box": 2, "due": 20}
        self.assertEqual(ask("[recall(x, true, 15), recall(x, false, 15)]", row), [row, {"box": -1, "due": 15}])

    def test_the_time_of_an_answer_sets_the_gap(self):
        js = "['fast', 'even', 'slow'].map((pace) => recall({ box: 2, due: 10 }, true, 10, pace))"
        self.assertEqual(ask(js, None), [{"box": 4, "due": 45}, {"box": 3, "due": 26}, {"box": 2, "due": 17}])
        self.assertEqual(ask("recall({ box: 1, due: 10 }, true, 45, 'slow')", None), {"box": 1, "due": 48})          # slow: a long break proves nothing
        self.assertEqual(ask("recall({ box: 5, due: 10 }, true, 10, 'fast')", None), {"box": 5, "due": 100})
        self.assertEqual(ask("recall({ box: 3, due: 10 }, false, 10, 'fast')", None), {"box": -1, "due": 10})

    def test_what_is_recalled_after_a_long_break_waits_longer(self):
        self.assertEqual(ask("recall({ box: 1, due: 10 }, true, 45)", None), {"box": 4, "due": 80})          # 38 days without a question
        self.assertEqual(ask("recall({ box: 1, due: 10 }, true, 11)", None), {"box": 2, "due": 18})

    def test_a_check_asks_only_what_is_known(self):
        rows = {"1-a": {"box": -1, "due": 1}, "2-a": {"box": 0, "due": 5}, "3-a": {"box": 1, "due": 6}}
        js = f"[4, 5, 6].map((day) => sitting(x, {self.GROUP}, day))"
        self.assertEqual(ask(js, rows), [["2-a", "3-a"], ["2-a"], ["2-a", "3-a"]])          # on day 4 nothing is due: it was asked for ahead of time
        self.assertEqual(ask(f"sitting(x, {self.GROUP}, 5)", {}), [])

    def test_a_check_can_be_taken_again_at_once(self):
        """Nothing is due, and the reader wants more: first what was not asked yet, then everything from the start."""
        rows = {f"{n}-a": {"box": 0, "due": 9 + n} for n in range(1, 21)}
        first = ask(f"sitting(x, {self.GROUP}, 5)", rows)
        again = ask(f"sitting(x.rows, {self.GROUP}, 5, x.first)", {"rows": rows, "first": first})
        self.assertEqual(len(first), 15)
        self.assertEqual(set(rows) - set(first) - set(again), set())
        rows["7-a"]["due"] = 5
        self.assertEqual(ask(f"sitting(x.rows, {self.GROUP}, 5, ['7-a'])", {"rows": rows}), ["7-a"])          # what is due comes before everything

    def test_a_long_queue_asks_both_the_fresh_and_the_old(self):
        """30 things known well and long overdue, 10 learned yesterday: a check takes about half of each, the best known wait."""
        rows = {f"{n}-a": {"box": 4, "due": n} for n in range(1, 31)} | {f"{n}-a": {"box": 0, "due": 40} for n in range(31, 41)}
        rows["1-a"]["box"] = 5
        got = ask(f"sitting(x, {self.GROUP}, 40)", rows)
        fresh = [i for i in got if rows[i]["box"] == 0]
        self.assertEqual(len(got), 15)
        self.assertIn(len(fresh), (7, 8))
        self.assertIn("2-a", got)                                                # the oldest one is asked
        self.assertNotIn("30-a", got)                                            # the one that waits the least is not

    def test_a_year_of_learning(self):
        """Five things a day and every answer is right: all get checked, no check is too long, the queue does not grow without end."""
        js = f"""(() => {{ const known = {{}}, left = x.flatMap((n) => ["pattern", "struct", "loops", "cond", "code"].map((s) => n + "-" + s)); return Array.from({{ length: 365 }}, (_, day) => {{
            const list = Object.values(known).some((r) => r.due <= day) ? sitting(known, {self.GROUP}, day) : [];
            for (const id of list) known[id] = recall(known[id], true, day);
            for (const id of left.splice(0, 5)) known[id] = recall(undefined, true, day);
            return [list, Object.values(known).filter((r) => r.due <= day).length]; }}); }})()"""
        days = ask(js, path.build())
        self.assertEqual(days[0][0], [])
        self.assertEqual(len({i for day, _ in days for i in day}), 5 * len(path.build()))
        self.assertLessEqual(max(len(day) for day, _ in days), 15)
        self.assertEqual(days[-1][1], 0)
        for day, _ in days:
            names = [i.split("-")[0] for i in day]
            runs = sum(a == b for a, b in zip(names, names[1:]))
            self.assertLessEqual(runs, max([0, *(2 * names.count(p) - len(names) for p in names)]), names)

    def test_the_exam_comes_after_a_long_break(self):
        many = {f"{n}-{s}": {"box": 1, "due": 10} for n in range(1, 13) for s in "abcd"}
        js = "[[0, 90], [80, 90], [70, 90]].map(([seen, day]) => longAway(x, seen, day))"
        self.assertEqual(ask(js, many), [False, False, True])
        self.assertFalse(ask("longAway(x, 70, 90)", {"1-a": {"box": 1, "due": 10}}))          # one thing to recall is not an exam
        asked = ask(f"exam(x, {self.GROUP}, 90)", many)
        self.assertEqual((len(asked), len(set(asked))), (30, 30))
        self.assertEqual({i.split("-")[0] for i in asked}, {str(n) for n in range(1, 13)})          # a little of everything

    def test_the_rest_of_the_exam_is_spread_over_the_next_days(self):
        rows = {f"{n}-{s}": {"box": 2, "due": 10} for n in range(1, 11) for s in "abcd"} | {"9-x": {"box": -1, "due": 90}, "9-y": {"box": 3, "due": 99}}
        out = ask(f"spread(x, ['7'], {self.GROUP}, 90)", rows)
        self.assertEqual({k: v["box"] for k, v in out.items()}, {k: v["box"] for k, v in rows.items()})
        self.assertEqual([out[f"7-{s}"]["due"] for s in "abcd"], [91] * 4)          # where the mistake was, it is asked first
        days = [v["due"] for k, v in out.items() if k.split("-")[1] in "abcd"]
        self.assertEqual([days.count(d) for d in (91, 92, 93)], [15, 15, 10])
        self.assertEqual((out["9-x"], out["9-y"]), (rows["9-x"], rows["9-y"]))

    def test_the_progress_of_earlier_versions_stays(self):
        """Syntax had no step before, so it is learned now. Everything else that was passed is known."""
        js = "fromPlan(x.plan, x.cards, () => ['syntax', 'pattern', 'code'], (lc, step) => (step === 'syntax' ? ['syntax-a'] : ['how-' + step, lc + '-' + step]))"
        plan = {"1": {"box": 3, "due": 50}, "3": {"box": 0, "due": 41}, "209": {"box": -1, "due": 40, "steps": ["pattern"]}, "7": {"box": -1, "due": 40}}
        got = ask(js, {"plan": plan, "cards": {"1-code": {"box": 1, "due": 45}, "syntax-a": {"box": 2, "due": 44}, "m-x": {"box": -1, "due": 3}}})
        self.assertEqual(got, {"how-pattern": {"box": 3, "due": 50}, "1-pattern": {"box": 3, "due": 50}, "how-code": {"box": 3, "due": 50}, "1-code": {"box": 3, "due": 50},
                               "3-pattern": {"box": 0, "due": 41}, "3-code": {"box": 0, "due": 41}, "209-pattern": {"box": 0, "due": 41}, "syntax-a": {"box": 2, "due": 44}})


@unittest.skipUnless(NODE, "needs node")
class Copy(unittest.TestCase):
    EMPTY = {"known": {}, "seen": 0, "train": {"done": {}, "right": 0, "total": 0, "streak": 0, "best": 0, "mix": {}}, "code": {}}
    OLD = "(plan, cards) => fromPlan(plan, cards, () => ['pattern'], (lc, step) => [lc + '-' + step])"

    def read(self, text):
        return ask(f"readCopy(x, [1, 3, 209], ['hash', 'window'], {self.OLD})", text)

    def test_it_reads_its_own_text_whatever_stands_around(self):
        state = {"known": {"1-cond-ask": {"box": -1, "due": 20000}, "syntax-enumerate": {"box": 2, "due": 20007}}, "seen": 20001, "code": {"draft.python.1": "def f():\n    return {}", "tests.1": "[1] => 1"},
                 "train": {"done": {"1": 2}, "right": 1, "total": 2, "streak": 0, "best": 1, "mix": {"hash>window": 1}}}
        line = json.dumps({"algorhythm": 2, "saved": "2026-12-16"} | state)
        for text in (line, f"# My progress {{really}}\n\n{line}\n", f"```json\n{line}\n```\nHere is {{your}} data }}", json.dumps(json.loads(line), indent=2)):
            self.assertEqual(self.read(text), state)

    def test_a_copy_of_an_earlier_version(self):
        old = {"algorhythm": 1, "plan": {"1": {"box": 2, "due": 20000, "miss": ["loops"]}, "3": {"box": -1, "due": 7, "steps": ["pattern"]}}, "cards": {"m-x": {"box": 1, "due": 9}}}
        self.assertEqual(self.read(json.dumps(old))["known"], {"1-pattern": {"box": 2, "due": 20000}, "3-pattern": {"box": 0, "due": 8}, "m-x": {"box": 1, "due": 9}})

    def test_what_is_not_a_copy(self):
        for text in ("", "hello", "{}", '{"plan": {}}', '{"algorhythm": 1, "plan": {"1": {"box"'):
            self.assertIsNone(self.read(text), text)

    def test_only_known_things_get_in(self):
        rows = {"1-code": {"box": -2, "due": 1}, "<b>-x": {"box": 1, "due": 1}, "m-x": {"box": 1, "due": 2, "evil": 1}, "3-cond": None, "3-code": {"box": 9, "due": 1}}
        bad = {"algorhythm": 2, "extra": 1, "known": rows, "seen": "x", "code": {"lang": "zz", "draft.python.7": "a", "draft.python.1": 5, "tests.3": "ok"}, "train": {"right": -1}}
        self.assertEqual(self.read(json.dumps(bad)), {"known": {"m-x": {"box": 1, "due": 2}}, "seen": 0, "train": None, "code": {"tests.3": "ok"}})
        plan = {"1": {"box": 9, "due": 1}, "3": {"box": 1, "due": "x"}, "7": {"box": 1, "due": 1}, "209": {"box": -1, "due": 5, "steps": ["pattern", "<b>", 5]}, "x": None}
        self.assertEqual(self.read(json.dumps({"algorhythm": 1, "plan": plan, "cards": rows}))["known"], {"209-pattern": {"box": 0, "due": 6}, "m-x": {"box": 1, "due": 2}})
        for odd in ([], 5, "x", None):
            self.assertEqual(self.read(json.dumps({"algorhythm": 1, "plan": odd, "code": odd, "train": odd, "cards": odd, "known": odd})), {"known": {}, "seen": 0, "train": None, "code": {}})

    def test_the_later_answer_stays(self):
        # 1 was answered on day 100 here and on day 110 there. 3 was missed here on day 120, after day 100 there.
        mine = self.EMPTY | {"seen": 120, "known": {"1-a": {"box": 3, "due": 116}, "3-a": {"box": -1, "due": 120}, "5-a": {"box": 2, "due": 117}}, "code": {"draft.python.1": "mine"}}
        theirs = self.EMPTY | {"seen": 111, "known": {"1-a": {"box": 0, "due": 111}, "3-a": {"box": 4, "due": 135}, "5-a": {"box": -1, "due": 112}, "209-a": {"box": 1, "due": 50}},
                               "code": {"draft.python.1": "theirs", "tests.3": "new"}}
        both = ask("joinCopy(x[0], x[1])", [mine, theirs])
        self.assertEqual(both["known"], {"1-a": {"box": 0, "due": 111}, "3-a": {"box": -1, "due": 120}, "5-a": {"box": -1, "due": 112}, "209-a": {"box": 1, "due": 50}})
        self.assertEqual((both["seen"], both["code"], both["took"], both["kept"]), (120, {"draft.python.1": "mine", "tests.3": "new"}, 4, 1))
        again = ask("joinCopy(x[0], x[1])", [{k: both[k] for k in self.EMPTY}, theirs])
        self.assertEqual((again["took"], again["known"]), (0, both["known"]))


class Moves(unittest.TestCase):
    def test_a_move_is_wider_than_a_pattern(self):
        for name, found in moves.build().items():
            self.assertGreaterEqual(len({kb.by_lc()[lc]["main"] for lc, _ in found}), moves.LEAST, name)

    def test_the_line_is_in_the_code(self):
        code = kb.code()["python"]["solutions"]
        for name, found in moves.build().items():
            for lc, line in found:
                self.assertIn(line, [x.strip() for x in code[lc].splitlines()], (name, lc))

    def test_only_these_have_none(self):
        """When this fails, a new problem has no move: look whether a rule should know its names."""
        some = {lc for found in moves.build().values() for lc, _ in found}
        self.assertEqual(set(kb.by_lc()) - some, {48, 141, 146, 289, 295, 300})


if __name__ == "__main__":
    unittest.main()
