"""Words, skeletons and pictures: is everything there, and can a new one be added as data alone?"""
import copy
import json
import re
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

from algorhythm import build, check, kb
from tests.test_all import NODE


class InPlace(unittest.TestCase):
    def test_every_language_has_every_string(self):
        self.assertEqual(check.language_problems(), [])

    def test_every_code_language_has_every_skeleton_and_solution(self):
        self.assertEqual(check.code_problems(), [])

    def test_every_set_has_every_picture(self):
        self.assertEqual(check.set_problems(), [])

    def test_no_words_are_left_in_the_code(self):
        """Words belong to lang/. A key that is glued together at run time would escape the check."""
        for path in [*(kb.ROOT / "web").glob("*.*"), *(kb.ROOT / "algorhythm").glob("*.py"), *(kb.ROOT / "code").rglob("*.*")]:
            if path.suffix == ".pyc":
                continue
            self.assertIsNone(re.search("[а-яё]", path.read_text(encoding="utf-8"), re.I), path)
        app = (kb.ROOT / "web" / "app.js").read_text(encoding="utf-8")
        self.assertEqual(re.findall(r'\btxt\((?!"|el\.)[^)]*\)', app), [])

    @unittest.skipUnless(NODE, "node is not installed")
    def test_plural_forms_fit_the_language(self):
        """Russian needs one, few, many and other; English needs one and other."""
        for name, files in kb.languages().items():
            js = f"console.log(JSON.stringify(new Intl.PluralRules('{name}').resolvedOptions().pluralCategories))"
            forms = set(json.loads(subprocess.run([NODE, "-e", js], capture_output=True, text=True, check=True).stdout))
            for key, text in check.flat(files).items():
                if isinstance(text, dict):
                    self.assertEqual(set(text), forms, f"{name}: {key}")


class Missing(unittest.TestCase):
    """The checks above are worth something only if they notice a hole."""

    def setUp(self):
        self.languages = copy.deepcopy(kb.languages())

    def test_a_lost_string_is_noticed(self):
        del self.languages["ru"]["page"]["read"]["title"]
        del self.languages["en"]["patterns"]["prefix"]["knobs"][1]
        del self.languages["en"]["runs"]["hash"]["hit"]
        del self.languages["ru"]["inputs"]["200"]
        self.assertEqual(check.language_problems(self.languages),
                         ["en: no patterns.prefix.knobs.1", "en: no runs.hash.hit", "ru: no inputs.200", "ru: no page.read.title"])

    def test_an_extra_string_and_a_wrong_hole_are_noticed(self):
        self.languages["ru"]["page"]["read"]["old"] = "лишняя"
        self.languages["ru"]["runs"]["hash"]["hit"] = "{x} {oops}"
        found = "\n".join(check.language_problems(self.languages))
        self.assertIn("ru: nobody uses page.read.old", found)
        self.assertIn("runs.hash.hit asks for ['oops']", found)

    def test_a_lost_picture_and_skeleton_are_noticed(self):
        sets, code = kb.sets(), kb.code()
        del sets["ink"]["pens"], code["python"]["skeletons"]["fold"], code["python"]["solutions"][1]
        self.assertEqual(check.set_problems(sets), ["ink: no pens.webp"])
        self.assertEqual(check.code_problems(code), ["python: no skeleton fold", "python: no solution for 1"])

    def test_a_lost_type_is_noticed(self):
        code = kb.code()
        del code["typescript"]["types"]["float"]
        self.assertEqual(check.code_problems(code), ["typescript: no type 'float' for 295 find_median() -> float"])


class AddedAsData(unittest.TestCase):
    """Copy a folder, change nothing in the code, and the page has one more language, code language and set."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root, self.out = Path(self.tmp.name) / "repo", Path(self.tmp.name) / "dist"
        for part in ("lang", "code", "web/img"):
            shutil.copytree(kb.ROOT / part, self.root / part, ignore=shutil.ignore_patterns("__pycache__"))
        shutil.copytree(self.root / "lang" / "en", self.root / "lang" / "de")
        shutil.copytree(self.root / "code" / "python", self.root / "code" / "java")
        shutil.copytree(self.root / "web" / "img" / "ink", self.root / "web" / "img" / "second")

    def tearDown(self):
        self.tmp.cleanup()

    def test_the_page_gets_all_three(self):
        page = build.build(self.root, self.out).read_text(encoding="utf-8")
        data = json.loads(re.search(r"<script>const D=(.*?);</script>", page, re.S)[1])
        self.assertEqual(list(data["lang"]), ["en", "de", "ru"])
        self.assertEqual(list(data["code"]), ["python", "java", "typescript"])
        self.assertEqual(data["sets"], ["ink", "second"])

    def test_a_second_set_stays_out_of_the_page(self):
        alone = build.build(out=self.out).stat().st_size
        shutil.rmtree(self.root / "lang" / "de")
        shutil.rmtree(self.root / "code" / "java")
        both = build.build(self.root, self.out).stat().st_size
        self.assertLess(both - alone, 100)
        self.assertEqual(len(list((self.out / "img" / "second").glob("*.webp"))), len(list((kb.ROOT / "web" / "img" / "ink").glob("*.webp"))))
        self.assertFalse((self.out / "img" / "ink").exists())


if __name__ == "__main__":
    unittest.main()
