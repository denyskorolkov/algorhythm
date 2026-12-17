"""The wrong lines that the check offers next to the right one. Each must be wrong for sure."""
import ast
import unittest

from algorhythm import blanks, kb, ladder
from tests.test_solutions import STRIPS

TESTS, BLANKS = kb.tests(), kb.blanks()


def rows(lang):
    """(problem, its lines, number of the line, the twin, the whole code with it)"""
    for lc, gaps in BLANKS[lang].items():
        lines = blanks.glued(lang, lc).split("\n")
        for n, twins in gaps.items():
            line = lines[int(n) - 1]
            for twin in twins:
                yield lc, lines, int(n), twin, "\n".join([*lines[:int(n) - 1], line[:len(line) - len(line.lstrip())] + twin, *lines[int(n):]])


class Blanks(unittest.TestCase):
    def test_every_problem_has_lines_to_ask(self):
        self.assertEqual(set(BLANKS), set(kb.code()))
        for lang, table in BLANKS.items():
            self.assertEqual(set(table), set(TESTS))
            for lc, gaps in table.items():
                self.assertTrue(gaps, (lang, lc))
                self.assertTrue(all(2 <= len(set(t)) == len(t) <= blanks.MOST for t in gaps.values()), (lang, lc))

    def test_a_twin_still_belongs_to_its_line(self):
        """The code was changed and the twins were not counted again: python3 -m algorhythm.blanks"""
        for lang in BLANKS:
            for lc, lines, n, twin, _ in rows(lang):
                self.assertIn(twin, blanks.twins(lines[n - 1].strip(), blanks.names("\n".join(lines))), (lang, lc, n))

    def test_every_python_twin_gives_a_wrong_answer(self):
        right = {}
        for lc, lines, n, twin, code in rows("python"):
            spec, args = TESTS[lc], blanks.inputs(lc)
            if lc not in right:
                right[lc] = [ladder.ready(ast.parse("\n".join(lines)), spec)(a) for a in args]
                self.assertFalse([x for x in right[lc] if isinstance(x, type)], lc)
            run = ladder.ready(ast.parse(code), spec)
            self.assertTrue(any(isinstance(got := run(a), type) or not ladder.RUN.same(got, want, spec.get("order")) for a, want in zip(args, right[lc])), (lc, n, twin))

    @unittest.skipUnless(STRIPS, "needs Node 22.13 or newer")
    def test_every_typescript_twin_gives_a_wrong_answer(self):
        stored = {}
        for lc, _, n, twin, code in rows("typescript"):
            stored.setdefault(lc, []).append((n, twin, code))
        for lc, bad in blanks.fail({lc: blanks.glued("typescript", lc) for lc in stored}, stored).items():
            self.assertEqual([row[:2] for row, wrong in zip(stored[lc], bad) if not wrong], [], lc)


if __name__ == "__main__":
    unittest.main()
