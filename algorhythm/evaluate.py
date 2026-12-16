"""Measure everything the page claims and store it in kb/evidence.json.

Votes are learned on 3/4 of the corpus; the scores below come from the unseen 1/4.
A hit means: the pattern we put first (or in the top three) is among the problem's real tags.
"""
import json

from . import kb, knobs, shapes
from .detect import detect, rules
from .learn import labelled, learn, split_by
from .mine import is_dev


def hits(rows, table, keys=None):
    first = three = 0
    for r in rows:
        order = detect(r["text"], table, keys)["order"]
        first += order[0] in r["truth"]
        three += bool(set(order[:3]) & r["truth"])
    return round(first / len(rows), 3), round(three / len(rows), 3)


def simplify(dev, hold, table, steps=24):
    """Greedy: add the one marker that helps most, again and again. How few are enough?"""
    pool, chosen, curve = set(table["votes"]), [], []
    prior, votes = table["prior"], table["votes"]
    state = [(r["truth"], set(r["found"]), dict(prior)) for r in dev]

    def quality(extra=None):
        good = 0
        for truth, found, score in state:
            add = votes[extra] if extra in found else {}
            order = sorted(score, key=lambda p: (-(score[p] + add.get(p, 0)), prior[p], p))[:3]
            good += (order[0] in truth) + bool(set(order) & truth)
        return good

    curve.append({"key": None, "hold": hits(hold, table, keys=set())})
    while pool and len(chosen) < steps:
        best = max(sorted(pool), key=quality)
        pool.discard(best)
        chosen.append(best)
        for _, found, score in state:
            if best in found:
                for p, v in votes[best].items():
                    score[p] += v
        curve.append({"key": best, "hold": hits(hold, table, keys=set(chosen))})
    return curve


def antimarker_evidence(rows, table):
    """Among problems where `from` is suggested: how do both patterns change when the phrase is there?"""
    out = {}
    share = lambda rs, p: round(sum(p in r["truth"] for r in rs) / len(rs), 3) if rs else None
    for a in kb.antimarkers():
        yes, no = split_by(a, rows, table["votes"])
        out[a["id"]] = {"n": len(yes), "from": [share(no, a["from"]), share(yes, a["from"])],
                        "to": [share(no, a["to"]), share(yes, a["to"])]}
    return out


def anti_effect(dev, hold, table):
    """Only problems where an antimarker fired: first place and top three, without and with it."""
    parts = []
    for fold in range(4):                                    # cross-validation inside the 3/4
        train = [r for r in dev if r["id"] // 4 % 4 != fold]
        parts.append(("dev", learn(train), [r for r in dev if r["id"] // 4 % 4 == fold]))
    parts.append(("unseen", table, hold))
    _, _, anti = rules()
    saved, out = list(anti), {}
    for name, t, rows in parts:
        fired = [r for r in rows if detect(r["text"], t)["anti"]]
        with_ = hits(fired, t)
        anti[:] = []
        without = hits(fired, t)
        anti[:] = saved
        cell = out.setdefault(name, {"n": 0, "without": [0, 0], "with": [0, 0]})
        cell["n"] += len(fired)
        for i in (0, 1):
            cell["without"][i] += round(without[i] * len(fired))
            cell["with"][i] += round(with_[i] * len(fired))
    return out


def main():
    rows = labelled()
    dev = [r for r in rows if is_dev(r)]
    hold = [r for r in rows if not is_dev(r)]
    table = learn(dev)
    common = sorted(table["base"], key=table["base"].get, reverse=True)
    evidence = {
        "problems": len(rows), "trained": len(dev), "unseen": len(hold),
        "guess": [round(sum(common[0] in r["truth"] for r in hold) / len(hold), 3),
                  round(sum(bool(set(common[:3]) & r["truth"]) for r in hold) / len(hold), 3)],
        "score": hits(hold, table),
        "silent": round(sum(not r["found"] for r in hold) / len(hold), 3),
        "curve": simplify(dev, hold, table),
        "anti": antimarker_evidence(rows, table),
    }
    evidence["anti_rows"] = anti_effect(dev, hold, table)
    evidence["knobs"] = {"dev": knobs.score(dev), "unseen": knobs.score(hold)}
    evidence["engines"] = {name: {"whole": knobs.whole(name), "unseen": knobs.score(hold, name, usual=False)} for name in kb.labels()}
    evidence["shapes"] = {"dev": shapes.score(dev), "unseen": shapes.score(hold)}
    (kb.KB / "evidence.json").write_text(json.dumps(evidence, ensure_ascii=False, indent=1))
    print({k: v for k, v in evidence.items() if k not in ("curve", "anti")})
    for step, c in enumerate(evidence["curve"]):
        print(step, c["key"], c["hold"])


if __name__ == "__main__":
    main()
