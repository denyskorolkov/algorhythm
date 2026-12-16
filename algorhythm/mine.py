"""Find candidate markers: phrases far more common in one pattern than overall."""
import re
import sys
from collections import Counter

from . import corpus

TAGS = {
    "hash": {"Hash Table"}, "prefix": {"Prefix Sum"}, "stack": {"Stack", "Monotonic Stack"},
    "linked": {"Linked List"}, "two-pointers": {"Two Pointers"}, "window": {"Sliding Window"},
    "binary-search": {"Binary Search"}, "bfs": {"Breadth-First Search"},
    "dfs": {"Depth-First Search"}, "topo": {"Topological Sort"},
    "backtracking": {"Backtracking"}, "matrix": {"Matrix"}, "dp": {"Dynamic Programming"},
    "heap": {"Heap (Priority Queue)"},
}


def statement(text):
    """Statement + constraints, without the examples (they are data, not wording)."""
    head, _, rest = text.partition("Example 1")
    _, _, limits = rest.partition("Constraints:")
    return head + "\n" + limits


def grams(text, top=4):
    words = re.findall(r"[a-z][a-z'\-]*|\d+|[<=>-]+", statement(text).lower())
    return {" ".join(words[i:i + n]) for n in range(1, top + 1) for i in range(len(words) - n + 1)}


def is_dev(row):
    """3/4 of the corpus is for looking at; every 4th problem stays unseen until the final score."""
    return row["id"] % 4 != 0


def mine(min_count=6, top=45):
    rows = [r for r in corpus.load() if is_dev(r)]
    docs = [(set(r["tags"]), grams(r["text"])) for r in rows]
    total = Counter(g for _, gs in docs for g in gs)
    for pattern, tags in TAGS.items():
        inside = [gs for t, gs in docs if t & tags]
        base = len(inside) / len(docs)
        hits = Counter(g for gs in inside for g in gs)
        scored = []
        for g, k in hits.items():
            if k < min_count:
                continue
            precision = (k + base * 4) / (total[g] + 4)     # shrink rare phrases to the base rate
            scored.append((precision / base * (k ** 0.35), k, total[g], g))
        scored.sort(reverse=True)
        print(f"\n## {pattern}  base {base:.1%}  n={len(inside)}")
        shown = []
        for _, k, n, g in scored:
            if any(g in s or s in g for s in shown):
                continue
            shown.append(g)
            print(f"{k}/{n} {g}", end=" | ")
            if len(shown) >= top:
                break
        print()


if __name__ == "__main__":
    mine(top=int(sys.argv[1]) if len(sys.argv) > 1 else 45)
