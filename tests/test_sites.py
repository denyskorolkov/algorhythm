"""Links to the same problem on other sites."""
import re
import unittest

from algorhythm import kb


class Sites(unittest.TestCase):
    def test_addresses(self):
        for name, site in kb.sites().items():
            self.assertTrue(site["url"].startswith("https://"), name)
            self.assertLessEqual(set(site.get("without", [])), set(kb.by_lc()), name)
            for lc, problem in kb.by_lc().items():
                self.assertFalse(re.search(r"[{}\s]", site["url"].replace("{lc}", str(lc)).replace("{slug}", problem["slug"])), name)


if __name__ == "__main__":
    unittest.main()
