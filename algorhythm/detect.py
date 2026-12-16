"""The whole detector. Three moves: find phrases, add their votes, apply redirects."""
import re
from functools import cache

from . import kb


@cache
def rules():
    return (kb.compiled(kb.markers()), kb.votes(),
            [(a, re.compile(a["re"], re.I | re.A)) for a in kb.antimarkers()])


def detect(text, table=None, keys=None):
    markers, learned, anti = rules()
    table = table or learned
    score = dict(table["prior"])                                     # common patterns start higher

    found = [k for k, rx in markers.items() if (keys is None or k in keys) and rx.search(text)]
    for k in found:                                                  # 1. markers vote
        for pattern, vote in table["votes"].get(k, {}).items():
            score[pattern] += vote

    suggested = {p for k in found for p in table["votes"].get(k, {})}
    fired = [a for a, rx in anti                                     # 2. antimarkers redirect
             if a["from"] in suggested and (not a["need"] or set(a["need"]) & set(found))
             and rx.search(text)]
    for a in fired:
        if a["from"] != a["to"]:
            minus, plus = table["anti"][a["id"]]
            score[a["from"]] += minus
            score[a["to"]] += plus

    # 3. highest wins; on a tie, the one the text argued for beats the one that is merely common
    order = sorted(score, key=lambda p: (-score[p], table["prior"][p], p))
    return {"order": order, "score": score, "found": found, "anti": [a["id"] for a in fired]}
