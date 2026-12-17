"""Sync by a code: two devices meet through a server that keeps versions, and nothing learned is lost."""
import json
import shutil
import subprocess
import unittest

from algorhythm import kb

NODE = shutil.which("node")

# A server the way sync.routinerun.com answers, in memory, and devices that meet through it.
SCRIPT = r"""
const { readCopy, joinCopy, readCode, newCode, showCode, meet } = require(process.argv[1]);
const { qrGrid } = require(process.argv[2]);
const server = () => { const s = { row: null, puts: 0, before: null };
  s.ask = async (method, data, version) => {
    if (method === "GET") return s.row ? { status: 200, data: structuredClone(s.row.data), version: s.row.version } : { status: 404 };
    if (s.before) { const f = s.before; s.before = null; await f(); }       // another device writes in between
    s.puts++;
    if ((s.row?.version ?? 0) !== version) return { status: 409, data: s.row?.data, version: s.row?.version };
    s.row = { data: structuredClone(data), version: version + 1 };
    return { status: 200, version: s.row.version };
  };
  return s; };
const read = (data) => readCopy(JSON.stringify({ algorhythm: 2, ...data }), [1, 2], [], () => ({}));
const train = (total) => ({ right: total, total, streak: 0, best: 0, done: {}, mix: {} });
const device = (known, code = {}) => ({ known, seen: 0, train: train(0), code });
const card = (box, due) => ({ box, due });
const out = {};
(async () => {
  { // two devices learn apart and end up with the same progress
    const s = server(), a = device({ "how-a": card(1, 10) }), b = device({ "how-b": card(2, 20) }, { "draft.py.1": "x = 1" });
    const first = await meet(a, s.ask, read), second = await meet(b, s.ask, read), third = await meet(first.all, s.ask, read);
    out.two = { first: first.status, second: Object.keys(second.all.known).sort(), took: second.all.took, third: Object.keys(third.all.known).sort(), code: third.all.code, version: s.row.version };
  }
  { // somebody writes between the read and the write: the second round keeps both
    const s = server();
    await meet(device({ "how-a": card(1, 10) }), s.ask, read);
    s.before = () => meet(device({ "how-c": card(1, 30) }), s.ask, read);
    const got = await meet(device({ "how-b": card(1, 20) }), s.ask, read);
    out.race = { status: got.status, server: Object.keys(s.row.data.known).sort(), version: s.row.version };
  }
  { // a typed code that nobody saved writes nothing
    const s = server(), got = await meet(device({ "how-a": card(1, 10) }), s.ask, read, true);
    out.typo = { status: got.status, row: s.row, puts: s.puts };
  }
  { // nothing new on either side: no write
    const s = server(), a = device({ "how-a": card(1, 10) });
    const first = await meet(a, s.ask, read);
    const puts = s.puts, again = await meet(first.all, s.ask, read);
    out.quiet = { puts: s.puts - puts, took: again.all.took };
  }
  { // the later answer wins on both sides
    const s = server();
    await meet(device({ "how-a": card(1, 10) }), s.ask, read);
    const got = await meet(device({ "how-a": card(3, 90) }), s.ask, read);
    out.later = { server: s.row.data.known["how-a"], here: got.all.known["how-a"] };
  }
  { // the server is down
    const got = await meet(device({}), async () => ({ status: 503 }), read);
    out.down = got.status;
  }
  const code = newCode();
  out.codes = { typed: readCode(" k7qm-2xra 9dfe "), ol: readCode("O1IL-0000-0000"), short: readCode("K7QM"), u: readCode("UUUU-UUUU-UUUU"), shown: showCode("K7QM2XRA9DFE"), fresh: readCode(code) === code && code.length === 12 };
  out.qr = ["A", "https://learn.routinerun.com/algorithms/#sync-K7QM2XRA9DFE", "y".repeat(106)].map((t) => { const g = qrGrid(t); return { size: g.length, corner: g[0].slice(0, 7).map(Number).join(""), same: JSON.stringify(qrGrid(t)) === JSON.stringify(g) }; });
  try { qrGrid("z".repeat(107)); out.long = "drawn"; } catch { out.long = "refused"; }
  console.log(JSON.stringify(out));
})();
"""


@unittest.skipUnless(NODE, "node is needed to run the page code")
class Sync(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        run = subprocess.run([NODE, "-e", SCRIPT, str(kb.ROOT / "web" / "memory.js"), str(kb.ROOT / "web" / "qr.js")], capture_output=True, text=True, check=True)
        cls.out = json.loads(run.stdout)

    def test_two_devices_end_with_the_same_progress(self):
        two = self.out["two"]
        self.assertEqual(two["first"], 200)
        self.assertEqual(two["second"], ["how-a", "how-b"])
        self.assertEqual(two["third"], ["how-a", "how-b"])
        self.assertEqual(two["code"], {"draft.py.1": "x = 1"})
        self.assertEqual(two["version"], 2)

    def test_a_write_in_between_loses_nothing(self):
        race = self.out["race"]
        self.assertEqual(race["status"], 200)
        self.assertEqual(race["server"], ["how-a", "how-b", "how-c"])
        self.assertEqual(race["version"], 3)

    def test_a_typo_in_the_code_writes_nothing(self):
        self.assertEqual(self.out["typo"], {"status": 404, "row": None, "puts": 0})

    def test_nothing_new_means_no_write(self):
        self.assertEqual(self.out["quiet"], {"puts": 0, "took": 0})

    def test_the_later_answer_wins(self):
        self.assertEqual(self.out["later"], {"server": {"box": 3, "due": 90}, "here": {"box": 3, "due": 90}})

    def test_a_server_that_is_down_is_reported(self):
        self.assertEqual(self.out["down"], 503)

    def test_a_code_is_read_the_way_a_person_types_it(self):
        self.assertEqual(self.out["codes"], {"typed": "K7QM2XRA9DFE", "ol": "011100000000", "short": None, "u": None, "shown": "K7QM-2XRA-9DFE", "fresh": True})

    def test_qr_codes_grow_with_the_link(self):
        self.assertEqual([q["size"] for q in self.out["qr"]], [21, 33, 41])
        self.assertTrue(all(q["corner"] == "1111111" and q["same"] for q in self.out["qr"]))
        self.assertEqual(self.out["long"], "refused")


if __name__ == "__main__":
    unittest.main()
