"""The order of learning, the days between reviews, and the moves that patterns share."""
import json
import shutil
import subprocess
import unittest

from algorhythm import kb, moves, path

NODE = shutil.which("node")


def ask(js, given):
    """Run web/memory.js: `js` is an expression that sees its functions and `x`."""
    script = ("const { remember, sitting, recall, nextIn, readCopy, joinCopy } = require(process.argv[1]), x = JSON.parse(require('fs').readFileSync(0, 'utf8'));"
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
    def test_gaps_grow_and_a_mistake_takes_the_progress_back(self):
        js = "(() => { let row, day = 0; return x.map((good) => { row = remember(row, good, day); const wait = row.due - day; day = row.due; return wait; }); })()"
        self.assertEqual(ask(js, [True, True, True, False, True, True, True, True, True, True]), [3, 7, 16, 0, 3, 7, 16, 35, 90, 90])
        self.assertEqual(ask(js, [False, True, True]), [0, 3, 7])
        self.assertEqual(ask("remember(undefined, null, 10)", None), {"box": 0, "due": 11})
        self.assertEqual(ask("remember(x, null, 10)", {"box": -1, "due": 4, "steps": ["pattern"]}), {"box": 0, "due": 11})          # learned again: the check is tomorrow

    def test_an_answer_ahead_of_its_day_proves_nothing(self):
        row = {"box": 2, "due": 20}
        self.assertEqual(ask("[remember(x, true, 15), remember(x, null, 25), remember(x, false, 15)]", row),
                         [row, row, {"box": -1, "due": 15}])

    def test_a_year_of_checks(self):
        """Three problems are learned a day and every answer is right: all of them get checked, no check is too long, one pattern does not follow itself when there is a choice."""
        given = {"path": path.build(), "main": {lc: p["main"] for lc, p in kb.by_lc().items()}}
        js = """(() => { const plan = {}; return Array.from({ length: 365 }, (_, day) => {
            const { list } = sitting(x.path, plan, x.main, day);
            for (const lc of list) plan[lc] = remember(plan[lc], true, day);
            for (const lc of x.path.filter((n) => !plan[n]).slice(0, 3)) plan[lc] = remember(undefined, null, day);
            return list; }); })()"""
        days = ask(js, given)
        self.assertEqual(days[0], [])                              # nothing is asked before it was shown
        self.assertEqual({lc for day in days for lc in day}, set(given["path"]))
        self.assertLessEqual(max(map(len, days)), 7)
        for day in days:
            self.assertEqual(len(day), len(set(day)))
            names = [given["main"][lc] for lc in day]
            runs = sum(a == b for a, b in zip(names, names[1:]))
            self.assertLessEqual(runs, max([0, *(2 * names.count(p) - len(names) for p in names)]), names)

    def test_a_card_stays_until_it_is_known(self):
        """A miss keeps the card here today, the answer that follows it moves it to tomorrow. Three different days make it known."""
        js = "(() => { let row = { box: -1, due: 0 }, day = 0; return x.map((good) => { day = Math.max(day, row.due); row = recall(row, good, day); return [row.box, row.due - day]; }); })()"
        self.assertEqual(ask(js, [True, True, True, False, False, True, True]), [[0, 1], [1, 3], [2, 7], [-1, 0], [-1, 0], [0, 1], [1, 3]])
        self.assertEqual(ask("recall({ box: 1, due: 9 }, true, 5)", None), {"box": 1, "due": 9})          # ahead of its day nothing is proved
        self.assertEqual(ask("recall({ box: 5, due: 5 }, true, 5)", None), {"box": 5, "due": 95})

    def test_learning_goes_on_from_the_first_unknown(self):
        """A failed problem (box -1) is not passed: learning returns to it, however far the reader has gone, and no check asks it."""
        js = "x.map(([boxes, but]) => nextIn([1, 2, 3, 4], Object.fromEntries(boxes.map((box, i) => [i + 1, box === null ? undefined : { box, due: 0 }])), but))"
        self.assertEqual(ask(js, [[[], None], [[0, None, 2], None], [[3, 0, -1, 1], None], [[0, None, 2], 2], [[0, 0, 0, 0], None]]), [1, 2, 3, 4, None])
        self.assertEqual(ask("sitting([1, 2, 3], x, {}, 5)", {"1": {"box": -1, "due": 1}, "2": {"box": 0, "due": 5}, "3": {"box": 1, "due": 6}}), {"list": [2], "due": 1})


@unittest.skipUnless(NODE, "needs node")
class Copy(unittest.TestCase):
    EMPTY = {"plan": {}, "cards": {}, "train": {"done": {}, "right": 0, "total": 0, "streak": 0, "best": 0, "mix": {}}, "code": {}}

    def read(self, text):
        return ask("readCopy(x, [1, 3, 209], ['hash', 'window'])", text)

    def test_it_reads_its_own_text_whatever_stands_around(self):
        state = {"plan": {"1": {"box": 2, "due": 20000, "miss": ["loops"]}}, "cards": {"1-cond-ask": {"box": -1, "due": 20000}, "syntax-enumerate": {"box": 2, "due": 20007}}, "code": {"draft.python.1": "def f():\n    return {}", "tests.1": "[1] => 1"},
                 "train": {"done": {"1": 2}, "right": 1, "total": 2, "streak": 0, "best": 1, "mix": {"hash>window": 1}}}
        line = json.dumps({"algorhythm": 1, "saved": "2026-12-16"} | state)
        for text in (line, f"# My progress {{really}}\n\n{line}\n", f"```json\n{line}\n```\nHere is {{your}} data }}", json.dumps(json.loads(line), indent=2)):
            self.assertEqual(self.read(text), state)

    def test_what_is_not_a_copy(self):
        for text in ("", "hello", "{}", '{"plan": {}}', '{"algorhythm": 1, "plan": {"1": {"box"'):
            self.assertIsNone(self.read(text), text)

    def test_only_known_things_get_in(self):
        bad = {"algorhythm": 1, "extra": 1, "plan": {"1": {"box": 9, "due": 1}, "3": {"box": 1, "due": "x"}, "7": {"box": 1, "due": 1}, "209": {"box": -1, "due": 5, "evil": "<b>", "steps": ["pattern", "<b>", 5]}, "x": None},
               "cards": {"1-code": {"box": -2, "due": 1}, "<b>-x": {"box": 1, "due": 1}, "m-x": {"box": 1, "due": 2, "evil": 1}, "3-cond": None},
               "code": {"lang": "zz", "draft.python.7": "a", "draft.python.1": 5, "tests.3": "ok"}, "train": {"right": -1}}
        self.assertEqual(self.read(json.dumps(bad)), {"plan": {"209": {"box": -1, "due": 5, "steps": ["pattern"]}}, "cards": {"m-x": {"box": 1, "due": 2}}, "train": None, "code": {"tests.3": "ok"}})
        for odd in ([], 5, "x", None):
            self.assertEqual(self.read(json.dumps({"algorhythm": 1, "plan": odd, "code": odd, "train": odd, "cards": odd})), {"plan": {}, "cards": {}, "train": None, "code": {}})

    def test_the_later_answer_stays(self):
        mine = self.EMPTY | {"plan": {"1": {"box": 3, "due": 116}, "3": {"box": 0, "due": 121}}, "code": {"draft.python.1": "mine"}}
        # 1 was answered on day 100 here and on day 110 there. 3 was missed here on day 120, after day 100 there.
        theirs = self.EMPTY | {"plan": {"1": {"box": 0, "due": 111}, "3": {"box": 4, "due": 135}, "209": {"box": 1, "due": 50}}, "code": {"draft.python.1": "theirs", "tests.3": "new"}}
        mine["cards"], theirs["cards"] = {"1-cond": {"box": 2, "due": 117}}, {"1-cond": {"box": -1, "due": 112}}          # known since day 110, missed there on day 112
        both = ask("joinCopy(x[0], x[1])", [mine, theirs])
        self.assertEqual(both["cards"], {"1-cond": {"box": -1, "due": 112}})
        self.assertEqual(both["plan"], {"1": {"box": 0, "due": 111}, "3": {"box": 0, "due": 121}, "209": {"box": 1, "due": 50}})
        # An older copy does not bring back what a check has taken away.
        lost = {"209": {"box": -1, "due": 90, "miss": ["cond"]}}
        self.assertEqual(ask("joinCopy(x[0], x[1])", [mine | {"plan": lost}, theirs])["plan"]["209"], lost["209"])
        self.assertEqual((both["code"], both["took"], both["kept"]), ({"draft.python.1": "mine", "tests.3": "new"}, 4, 1))
        again = ask("joinCopy(x[0], x[1])", [{k: both[k] for k in ("plan", "cards", "train", "code")}, theirs])
        self.assertEqual((again["took"], again["plan"]), (0, both["plan"]))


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
