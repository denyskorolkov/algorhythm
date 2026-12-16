"""Count votes on real problems and write them to kb/votes.json.

A vote is the rounded log2 of how many times a marker raises the odds of a pattern:
+1 means twice as likely, +2 four times, +3 eight times, and so on up to +5.
Only pluses: cross-validation showed that minuses add nothing.
"""
import json
import math
import re

from . import corpus, kb
from .mine import TAGS, is_dev

CAP = 5
SMOOTH = 3
MIN_SUPPORT = 3        # a pattern must share at least this many problems with a marker

# The corpus has no "Intervals" tag, so these are labelled by hand.
INTERVALS = set("""
merge-intervals insert-interval non-overlapping-intervals interval-list-intersections
minimum-number-of-arrows-to-burst-balloons car-pooling remove-covered-intervals
video-stitching maximum-number-of-events-that-can-be-attended
maximum-number-of-events-that-can-be-attended-ii two-best-non-overlapping-events
divide-intervals-into-minimum-number-of-groups describe-the-painting teemo-attacking
count-days-without-meetings check-if-grid-can-be-cut-into-sections
points-that-intersect-with-cars maximum-profit-in-job-scheduling
minimum-interval-to-include-each-query find-right-interval
count-ways-to-group-overlapping-ranges set-intersection-size-at-least-two
minimum-number-of-taps-to-open-to-water-a-garden partition-labels summary-ranges
maximum-population-year number-of-flowers-in-full-bloom determine-if-two-events-have-conflict
minimum-time-to-complete-all-tasks meeting-rooms meeting-rooms-ii employee-free-time
""".split())

# The corpus has no class-design problems at all, so this vote is set by hand.
BY_HAND = {"design": {"design": 3}}

PATTERNS = [*TAGS, "intervals"]
ANTI_CAP = 2
ANTI_BY_THEORY = (-1, 2)     # used when the corpus has too few examples to count


def labelled():
    """Corpus rows that carry at least one of our patterns, with markers already found."""
    rules = kb.compiled(kb.markers())
    out = []
    for r in corpus.load():
        truth = {p for p, tags in TAGS.items() if tags & set(r["tags"])}
        if r["slug"] in INTERVALS:
            truth.add("intervals")
        if truth:
            found = [k for k, rx in rules.items() if rx.search(r["text"])]
            out.append({**r, "truth": truth, "found": found})
    return out


def learn(rows):
    n = len(rows)
    base = {p: sum(p in r["truth"] for r in rows) / n for p in PATTERNS}
    floor = min(base.values())
    prior = {p: round(math.log2(base[p] / floor)) for p in PATTERNS}
    votes, seen = {}, {}
    for key, marker in kb.markers().items():
        hit = [r for r in rows if key in r["found"]]
        votes[key], seen[key] = {}, {"n": len(hit), "share": {}}
        for p in marker["for"]:
            if p not in base:
                continue
            both = sum(p in r["truth"] for r in hit)
            chance = (both + SMOOTH * base[p]) / (len(hit) + SMOOTH)
            vote = min(CAP, round(math.log2(max(chance, 1e-3) / base[p])))
            if vote > 0 and both >= MIN_SUPPORT:
                votes[key][p] = vote
                seen[key]["share"][p] = round(both / len(hit), 3)
        if key in BY_HAND:
            votes[key], seen[key]["share"] = dict(BY_HAND[key]), {}
    return {"prior": prior | {"design": 0},
            "base": {p: round(v, 4) for p, v in base.items()},
            "votes": votes, "seen": seen, "anti": anti_strength(rows, votes)}


def split_by(anti, rows, votes):
    """Problems where `from` is suggested, split by whether the cancelling phrase is there."""
    rx = re.compile(anti["re"], re.I | re.A)
    context = [r for r in rows
               if (not anti["need"] or set(anti["need"]) & set(r["found"]))
               and any(anti["from"] in votes.get(k, {}) for k in r["found"])]
    return ([r for r in context if rx.search(r["text"])],
            [r for r in context if not rx.search(r["text"])])


def anti_strength(rows, votes):
    """How much each antimarker takes from `from` and gives to `to`, in the same log2 votes."""
    out = {}
    for a in kb.antimarkers():
        yes, no = split_by(a, rows, votes)

        def shift(p):
            before = (sum(p in r["truth"] for r in no) + .5) / (len(no) + 1)
            after = (sum(p in r["truth"] for r in yes) + SMOOTH * before) / (len(yes) + SMOOTH)
            return round(math.log2(after / before))

        out[a["id"]] = ANTI_BY_THEORY if len(yes) < MIN_SUPPORT else (
            max(-ANTI_CAP, min(0, shift(a["from"]))), min(ANTI_CAP, max(0, shift(a["to"]))))
    return out


def main():
    rows = [r for r in labelled() if is_dev(r)]
    table = learn(rows)
    table["trained_on"] = len(rows)
    (kb.KB / "votes.json").write_text(json.dumps(table, ensure_ascii=False, indent=1))
    for key, v in table["votes"].items():
        print(f"{key:15} n={table['seen'][key]['n']:4}  {v}")
    print("prior", table["prior"])
    print("anti", table["anti"])


if __name__ == "__main__":
    main()
