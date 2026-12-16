"""The skeleton on the card is read from the code. These are the places where counting by eye goes wrong."""
import unittest

from algorhythm import kb, outline


class Outline(unittest.TestCase):
    def shape(self, lc):
        return outline.shape(outline.build()[str(lc)])

    def test_every_recipe_has_one(self):
        self.assertEqual(outline.build().keys(), kb.recipes().keys())
        for lc, rows in outline.build().items():
            self.assertTrue(rows, lc)
            self.assertEqual(rows[0][0], 0, lc)

    def test_loops_and_nesting(self):
        self.assertEqual(self.shape(1), (1, 1, False))
        self.assertEqual(self.shape(209), (2, 2, False))
        self.assertEqual(self.shape(200), (3, 3, False))             # no loop over layers: nobody asks for them
        self.assertEqual(self.shape(207), (3, 2, False))             # the first loop stands apart

    def test_a_loop_inside_a_function_or_a_sum_counts(self):
        self.assertEqual(self.shape(1011), (2, 2, False))
        self.assertEqual(self.shape(875), (2, 2, False))
        self.assertEqual(self.shape(300), (2, 2, False))

    def test_preparing_the_input_does_not_count(self):
        self.assertEqual(self.shape(125), (1, 1, False))
        self.assertEqual(self.shape(1235), (1, 1, False))

    def test_recursion(self):
        self.assertEqual(self.shape(104), (0, 0, True))
        self.assertEqual(self.shape(78), (1, 1, True))

    def test_two_passes_are_one_row(self):
        self.assertEqual([kind for _, kind, *_ in outline.build()["992"]], ["twice", "each", "while", "if"])

    def test_the_family_shares_its_frame(self):
        """The shared rows of one engine are the same kinds in every problem of the family."""
        recipes, seen = kb.recipes(), {}
        for lc, rows in outline.build().items():
            for _, kind, key, _ in rows:
                if key.startswith("frame-"):
                    self.assertEqual(seen.setdefault((recipes[lc]["engine"], key), kind), kind, lc)


if __name__ == "__main__":
    unittest.main()
