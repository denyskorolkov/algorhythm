"""Real LeetCode statements with topic tags, used only to MEASURE markers.

The texts stay in .cache/ (git-ignored): they are not ours to republish.
Nothing from here ends up in the page, only counts do.
"""
import ast
import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

CACHE = Path(__file__).resolve().parent.parent / ".cache" / "corpus.json"
API = "https://datasets-server.huggingface.co/rows?"
DATASET = "newfacade/LeetCodeDataset"
SPLITS = {"train": 2641, "test": 228}


def _page(split, offset, length=100):
    q = urllib.parse.urlencode(dict(dataset=DATASET, config="default", split=split,
                                    offset=offset, length=length))
    for attempt in range(6):
        try:
            with urllib.request.urlopen(API + q, timeout=60) as r:
                return json.load(r)["rows"]
        except OSError:
            time.sleep(3 * (attempt + 1))
    raise RuntimeError(f"dataset API did not answer for {split}@{offset}")


def fetch():
    rows = []
    for split, total in SPLITS.items():
        for offset in range(0, total, 100):
            for item in _page(split, offset):
                r = item["row"]
                tags = r["tags"]
                rows.append({
                    "id": int(r["question_id"]),
                    "slug": r["task_id"],
                    "difficulty": r["difficulty"],
                    "tags": ast.literal_eval(tags) if isinstance(tags, str) else tags,
                    "text": r["problem_description"].replace("\xa0", " "),
                })
            print(f"{split} {min(offset + 100, total)}/{total}", flush=True)
    rows.sort(key=lambda r: r["id"])
    CACHE.parent.mkdir(exist_ok=True)
    CACHE.write_text(json.dumps(rows, ensure_ascii=False))
    return rows


def load():
    return json.loads(CACHE.read_text()) if CACHE.exists() else fetch()


if __name__ == "__main__":
    print(len(fetch()), "problems cached")
