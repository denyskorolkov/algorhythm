"""LeetCode number -> slug, for every problem the base mentions. Written once to kb/links.json."""
import json

from . import corpus, kb

NOT_IN_CORPUS = {155: "min-stack", 146: "lru-cache", 303: "range-sum-query-immutable", 253: "meeting-rooms-ii",
                 141: "linked-list-cycle", 138: "copy-list-with-random-pointer"}


def main():
    known = {r["id"]: r["slug"] for r in corpus.load()} | NOT_IN_CORPUS
    known |= {p["lc"]: p["slug"] for p in kb.problems()}
    wanted = sorted({n for p in kb.patterns().values() for n in p["lc"]}
                    | {r["lc"] for r in json.loads((kb.KB / "branches.json").read_text()).values()})
    missing = [n for n in wanted if n not in known]
    assert not missing, missing
    (kb.KB / "links.json").write_text(json.dumps({n: known[n] for n in wanted}, indent=0))
    print(len(wanted), "links")


if __name__ == "__main__":
    main()
