import re
import tempfile
import unittest
from pathlib import Path

from algorhythm import kb, pages


class PlainPages(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.out = Path(cls.tmp.name)
        cls.urls = pages.build(cls.out)

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def file(self, url):
        """The file a link of the site leads to, or None for the page itself."""
        rest = url.removeprefix(pages.HOME).split("#")[0]
        if rest in ("/", "") or rest.startswith("/?"):
            return None
        return self.out / rest.strip("/") / "index.html"

    def test_every_problem_has_a_page_in_every_language(self):
        for lang in kb.languages():
            for p in kb.problems():
                self.assertIn(f"{pages.HOME}{pages.home(lang)}/problems/{p['slug']}/", self.urls)

    def test_every_link_between_the_pages_leads_somewhere(self):
        for page in self.out.rglob("index.html"):
            for url in re.findall(r'href="(https://[^"]+)"', page.read_text(encoding="utf-8")):
                if url.startswith(pages.HOME) and not url.endswith(".xml"):
                    target = self.file(url)
                    self.assertTrue(target is None or target.exists(), f"{page}: {url}")

    def test_the_sitemap_lists_every_page_once(self):
        listed = re.findall(r"<loc>([^<]+)</loc>", (self.out / "sitemap.xml").read_text(encoding="utf-8"))
        self.assertEqual(len(listed), len(set(listed)))
        self.assertEqual(sorted(listed), sorted(self.urls))
        for url in listed:
            target = self.file(url)
            self.assertTrue(target is None or target.exists(), url)

    def test_a_page_says_which_language_it_is_and_where_the_others_are(self):
        text = (self.out / "ru" / "problems" / "two-sum" / "index.html").read_text(encoding="utf-8")
        self.assertIn('<html lang="ru">', text)
        self.assertIn(f'<link rel="canonical" href="{pages.HOME}/ru/problems/two-sum/">', text)
        self.assertIn(f'hreflang="en" href="{pages.HOME}/problems/two-sum/"', text)

    def test_no_counter_without_a_token(self):
        if not pages.SITE.get("analytics"):
            self.assertNotIn("cloudflareinsights", (self.out / "problems" / "two-sum" / "index.html").read_text(encoding="utf-8"))
