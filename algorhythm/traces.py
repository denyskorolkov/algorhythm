"""Real algorithm runs recorded frame by frame, for the player on the page.

Every pattern has a run where its invariant holds. Some also have a run on the input
its antimarker warns about: same code, broken invariant, wrong answer.

There are no words here. A message is (key, args), and the words for the key live in
lang/*/runs.toml, in the section named by `text`.

run   = { text: section, title: message, got and want: message or plain value, frames, ...view fields }
frame = { say: [messages], ok: does the invariant hold, mem: [items], ...view fields }
views: row (cells, ptr, win, out, hot) · lines (intervals) · grid (hot, seen) · graph (on, done, wait)
"""
from collections import deque
from itertools import combinations


def m(key, **args):
    """A message. Args are numbers, strings or lists of messages, never finished phrases."""
    return (key, args) if args else (key,)


class Run:
    def __init__(self, view, text, title=m("title"), **static):
        self.data = {"view": view, "text": text, "title": title, **static, "frames": []}

    def add(self, *say, ok=True, mem=None, **fields):
        self.data["frames"].append({"say": say, "ok": ok, **({"mem": mem} if mem is not None else {}), **fields})

    def end(self, got, want, anti=None):
        plain = lambda v: v if isinstance(v, tuple) else str(v)
        self.data |= {"got": plain(got), "want": plain(want), **({"anti": anti} if anti else {})}
        return self.data


def hash_map():
    nums, target = [3, 8, 2, 7, 4], 9
    run = Run("row", "hash", m("title", target=target), cells=nums)
    seen = {}
    for i, x in enumerate(nums):
        mem, need = [f"{k} → {v}" for k, v in seen.items()], target - x
        if need in seen:
            run.add(m("hit", x=x, need=need, at=seen[need]), mem=mem, ptr={"i": i}, hot=[seen[need], i])
            return run.end([seen[need], i], [2, 3])
        run.add(m("miss", x=x, need=need), mem=mem, ptr={"i": i})
        seen[x] = i


def prefix_sum():
    nums, k = [3, 4, -2, 5, 2], 7
    run = Run("row", "prefix", m("title", k=k), cells=nums)
    seen, prefix, total = {0: 1}, 0, 0
    for i, x in enumerate(nums):
        prefix += x
        add = seen.get(prefix - k, 0)
        total += add
        run.add(m("hit", prefix=prefix, need=prefix - k, total=total) if add else m("miss", prefix=prefix, need=prefix - k),
                mem=[f"{a} → {b}" for a, b in seen.items()], ptr={"i": i}, win=[0, i])
        seen[prefix] = seen.get(prefix, 0) + 1
    want = sum(sum(nums[a:b]) == k for a, b in combinations(range(len(nums) + 1), 2))
    return run.end(total, want)


def prefix_update():
    nums = [2, 5, 1, 3]
    run = Run("row", "prefix-update", cells=nums)
    pre = [0]
    for x in nums:
        pre.append(pre[-1] + x)
    mem = [str(p) for p in pre]
    run.add(m("before", a=pre[4], b=pre[1], sum=pre[4] - pre[1]), mem=mem, win=[1, 3])
    nums = [2, 9, 1, 3]
    run.add(m("update"), ok=False, mem=mem, cells=nums, hot=[1])
    run.add(m("after", old=pre[4] - pre[1], now=sum(nums[1:])), ok=False, mem=mem, cells=nums, win=[1, 3])
    return run.end(pre[4] - pre[1], sum(nums[1:]), "prefix-update")


def stack():
    t = [21, 19, 18, 22, 20, 25]
    run = Run("row", "stack", cells=t)
    res, wait = [0] * len(t), []
    for i, x in enumerate(t):
        popped = []
        while wait and t[wait[-1]] < x:
            j = wait.pop()
            res[j] = i - j
            popped.append(j)
        wait.append(i)
        run.add(m("answers", x=x, who=[m("waited", t=t[j], days=res[j]) for j in popped]) if popped else m("waits", x=x),
                mem=[f"{t[j]}°" for j in wait], ptr={"i": i}, hot=popped)
    want = [next((j - i for j in range(i + 1, len(t)) if t[j] > t[i]), 0) for i in range(len(t))]
    return run.end(res, want)


def intervals():
    src = sorted([[1, 4], [3, 6], [8, 10], [9, 12], [14, 15]])
    run = Run("lines", "intervals", lines=src, span=16)
    kept = []
    for i, (s, e) in enumerate(src):
        if kept and s <= kept[-1][1]:
            kept[-1][1] = max(kept[-1][1], e)
            say = m("merge", new=str([s, e]), last=str(kept[-1]))
        else:
            kept.append([s, e])
            say = m("keep", new=str([s, e]))
        run.add(say, mem=[str(k) for k in kept], on=i, kept=[k[:] for k in kept])
    return run.end(kept, [[1, 6], [8, 12], [14, 15]])


def intervals_weighted():
    jobs = sorted([[1, 4, 2], [2, 9, 10], [5, 8, 3], [10, 13, 4]], key=lambda j: j[1])
    run = Run("lines", "intervals-weighted", lines=jobs, span=14)
    end, total, kept = 0, 0, []
    apart = lambda c: all(a[1] <= b[0] for a, b in zip(c, c[1:]))
    best = lambda js: max(sum(j[2] for j in c) for n in range(len(js) + 1) for c in combinations(js, n) if apart(c))
    for i, (s, e, p) in enumerate(jobs):
        ok = s >= end
        if ok:
            end, total = e, total + p
            kept.append([s, e])
        could = best(jobs[:i + 1])
        run.add(m("take", new=str([s, e]), total=total) if ok else m("skip", new=str([s, e]), price=p),
                *([] if total == could else [m("better", best=could)]),
                ok=total == could, mem=[str(k) for k in kept], on=i, kept=[k[:] for k in kept])
    return run.end(total, best(jobs), "intervals-weighted")


def linked():
    nodes = [1, 2, 3, 4, 5, 6, 7]
    run = Run("row", "linked", cells=nodes, chain=True)
    slow = fast = 0
    run.add(m("start"), ptr={"slow": 0, "fast": 0})
    while fast + 2 < len(nodes) + 1 and fast + 1 < len(nodes):
        slow, fast = slow + 1, fast + 2
        run.add(m("step", slow=slow, fast=fast), ok=fast == 2 * slow, ptr={"slow": slow, "fast": fast})
    return run.end(nodes[slow], nodes[len(nodes) // 2])


def _two_sum_sorted(a, target, title, anti=None):
    run = Run("row", "two-pointers", m(title, target=target), cells=a)
    real = next(([i, j] for i, j in combinations(range(len(a)), 2) if a[i] + a[j] == target), None)
    l, r, got = 0, len(a) - 1, m("none")
    while l < r:
        s, out = a[l] + a[r], [*range(l), *range(r + 1, len(a))]
        ok = real is None or l <= real[0] and real[1] <= r
        if s == target:
            run.add(m("found", a=a[l], b=a[r], target=target), ptr={"l": l, "r": r}, out=out, hot=[l, r])
            got = [l, r]
            break
        run.add(m("low" if s < target else "high", a=a[l], b=a[r], sum=s), ok=ok, ptr={"l": l, "r": r}, out=out)
        l, r = (l + 1, r) if s < target else (l, r - 1)
    else:
        run.add(m("met"), *([m("lost", a=a[real[0]], b=a[real[1]])] if real else []),
                ok=real is None, ptr={"l": l, "r": r}, out=[i for i in range(len(a)) if i != l], hot=real or [])
    return run.end(got, real or m("none"), anti)


def two_pointers():
    return _two_sum_sorted([1, 3, 4, 7, 9, 12], 11, "title")


def two_pointers_unsorted():
    return _two_sum_sorted([4, 9, 2, 7, 1], 13, "title-unsorted", "pointers-indices")


def window():
    s = "abcadbb"
    run = Run("row", "window", cells=list(s))
    count, l, best = {}, 0, 0
    for r, x in enumerate(s):
        count[x] = count.get(x, 0) + 1
        cut = 0
        while count[x] > 1:
            count[s[l]] -= 1
            l, cut = l + 1, cut + 1
        best = max(best, r - l + 1)
        run.add(m("add", x=x), *([m("shrink", cut=cut)] if cut else []), m("now", piece=s[l:r + 1], best=best),
                mem=sorted(k for k, v in count.items() if v), ptr={"l": l, "r": r}, win=[l, r], out=list(range(l)))
    want = max(b - a for a, b in combinations(range(len(s) + 1), 2) if len(set(s[a:b])) == b - a)
    return run.end(best, want)


def window_negative():
    a, target = [8, -4, 3, 4, 9], 16
    run = Run("row", "window-negative", m("title", target=target), cells=a)
    best = min(j - i for i, j in combinations(range(len(a) + 1), 2) if sum(a[i:j]) >= target)
    good = next([i, j] for i, j in combinations(range(len(a) + 1), 2) if j - i == best and sum(a[i:j]) >= target)
    total = l = 0
    got = len(a) + 1
    for r, x in enumerate(a):
        total += x
        say = [m("add", x=x, total=total)]
        if x < 0:
            say.append(m("drop"))
        while total >= target:
            got = min(got, r - l + 1)
            total -= a[l]
            l += 1
            say.append(m("enough", length=got, total=total))
        run.add(*say, ok=x > 0 and r < len(a) - 1 and all(v > 0 for v in a[:r + 1]),
                mem=[str(total)], ptr={"l": l, "r": r}, win=[l, r], out=list(range(l)))
    run.add(m("stop", total=total, target=target), ok=False, win=[good[0], good[1] - 1], hot=list(range(*good)))
    return run.end(m("length", n=got), m("length", n=best), "window-negative")


def window_subsequence():
    a = [2, 9, 3, 4, 8, 5]
    run = Run("row", "window-subsequence", cells=a)
    l = best = 0
    for r in range(len(a)):
        if r and a[r] <= a[r - 1]:
            l = r
        best = max(best, r - l + 1)
        run.add(m("now", piece=str(a[l:r + 1]), best=best), *([m("torn")] if r == 2 else []),
                ok=r < 2, ptr={"l": l, "r": r}, win=[l, r], out=list(range(l)))
    dp = [1] * len(a)
    for i in range(len(a)):
        for j in range(i):
            if a[j] < a[i]:
                dp[i] = max(dp[i], dp[j] + 1)
    run.add(m("right"), ok=False, hot=[0, 2, 3, 4])
    return run.end(best, max(dp), "window-subsequence")


def _search(a, target, title, anti=None):
    run = Run("row", "binary-search", m(title, target=target), cells=a)
    where = a.index(target)
    lo, hi = 0, len(a) - 1
    while lo < hi:
        mid = (lo + hi) // 2
        yes = a[mid] >= target
        run.add(m("yes" if yes else "no", mid=a[mid], target=target), ok=lo <= where <= hi,
                ptr={"lo": lo, "mid": mid, "hi": hi}, win=[lo, hi], out=[*range(lo), *range(hi + 1, len(a))])
        lo, hi = (lo, mid) if yes else (mid + 1, hi)
    found = a[lo] == target
    run.add(m("found", x=a[lo]) if found else m("lost", x=a[lo], target=target),
            ok=found, ptr={"lo": lo}, win=[lo, lo], out=[i for i in range(len(a)) if i != lo],
            hot=[lo] if found else [where])
    return run.end(m("index", i=lo) if found else m("none"), m("index", i=where), anti)


def binary_search():
    return _search([2, 5, 8, 12, 16, 23, 38, 45], 23, "title")


def binary_unsorted():
    return _search([12, 5, 23, 38, 2, 45, 8, 16], 5, "title-unsorted", "binary-unsorted")


MAZE = ["S..#.", ".#...", "...#.", "##..E"]


def bfs():
    R, C = len(MAZE), len(MAZE[0])
    run = Run("grid", "bfs", grid=[list(r) for r in MAZE])
    layer, seen, steps = [(0, 0)], {(0, 0): 0}, 0
    while layer:
        hit = any(MAZE[r][c] == "E" for r, c in layer)
        run.add(m("exit", layer=steps) if hit else m("layer", layer=steps, count=len(layer)),
                hot=[list(p) for p in layer], seen=[[r, c, d] for (r, c), d in seen.items()])
        if hit:
            return run.end(m("steps", n=steps), m("steps", n=7))
        nxt = []
        for r, c in layer:
            for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                p = (r + dr, c + dc)
                if 0 <= p[0] < R and 0 <= p[1] < C and MAZE[p[0]][p[1]] != "#" and p not in seen:
                    seen[p] = steps + 1
                    nxt.append(p)
        layer, steps = nxt, steps + 1


def bfs_weights():
    pos = {"A": [12, 50], "B": [50, 16], "C": [50, 84], "D": [88, 50]}
    edges = [["A", "B", 9], ["B", "D", 1], ["A", "C", 2], ["C", "D", 3]]
    run = Run("graph", "bfs-weights", nodes=pos, edges=edges)
    run.add(m("start"), on="A", done=[], wait=["A"], mem=["A → 0"])
    run.add(m("layer1"), ok=False, on="A", done=["A"], wait=["B", "C"], mem=["A-B → 9", "A-C → 2"])
    run.add(m("layer2"), ok=False, on="B", done=["A", "B", "D"], wait=["C"], mem=["A-B-D → 10"], path=["A", "B", "D"])
    run.add(m("late"), ok=False, on="D", done=["A", "B", "C", "D"], wait=[], mem=["A-B-D → 10", "A-C-D → 5"],
            path=["A", "C", "D"])
    return run.end(m("price", n=10), m("price", n=5), "bfs-weights")


def dfs():
    pos = {"1": [50, 12], "2": [28, 44], "3": [76, 44], "4": [12, 80], "5": [44, 80]}
    kids = {"1": "23", "2": "45", "3": "", "4": "", "5": ""}
    run = Run("graph", "dfs", nodes=pos, edges=[[a, b] for a, bs in kids.items() for b in bs])
    depth, stack_ = {}, []
    ready = lambda: [f"{k} → {v}" for k, v in depth.items()]

    def go(n):
        stack_.append(n)
        run.add(m("enter", node=n), on=n, done=list(depth), wait=stack_[:-1], mem=ready())
        depth[n] = 1 + max([go(k) for k in kids[n]], default=0)
        stack_.pop()
        run.add(m("leave", node=n, depth=depth[n]), on=n, done=list(depth), wait=stack_[:], mem=ready())
        return depth[n]

    return run.end(go("1"), 3)


def dfs_shortest():
    pos = {"A": [12, 50], "B": [38, 14], "C": [66, 14], "D": [88, 50], "E": [50, 86]}
    run = Run("graph", "dfs-shortest", nodes=pos,
              edges=[["A", "B"], ["B", "C"], ["C", "D"], ["A", "E"], ["E", "D"]])
    for i, (n, say) in enumerate([("A", "start"), ("B", "deep"), ("C", "deeper"), ("D", "arrived")]):
        run.add(m(say), ok=i < 3, on=n, done=list("ABCD"[:i]), wait=[], path=list("ABCD"[:i + 1]))
    run.add(m("shorter"), ok=False, on="E", done=list("ABCD"), wait=[], path=["A", "E", "D"])
    return run.end(m("steps", n=3), m("steps", n=2), "dfs-shortest")


def _topo(pos, edges, title, want, anti=None, view_edges=None):
    """Node ids are plain words: `names` in lang/*/runs.toml says how to write them."""
    unmet = {n: sum(b == n for _, b in edges) for n in pos}
    run = Run("graph", "topo", title, nodes=pos, edges=view_edges or edges, directed=anti is None)
    ready, order = deque(n for n in pos if unmet[n] == 0), []
    run.add(m("free", who=list(ready)) if ready else m("stuck"), ok=bool(ready), done=[], wait=list(ready),
            mem=[f"{n}: {v}" for n, v in unmet.items()])
    while ready:
        n = ready.popleft()
        order.append(n)
        for a, b in edges:
            if a == n:
                unmet[b] -= 1
                if unmet[b] == 0:
                    ready.append(b)
        run.add(m("take", node=n, ready=list(ready)) if ready else m("take-last", node=n), on=n, done=order[:],
                wait=list(ready), mem=[f"{k}: {v}" for k, v in unmet.items() if k not in order])
    return run.end(" → ".join(order) or m("no-order"), want, anti)


def topo():
    pos = {"socks": [16, 26], "pants": [16, 78], "shoes": [52, 50], "laces": [86, 50]}
    return _topo(pos, [["socks", "shoes"], ["pants", "shoes"], ["shoes", "laces"]], m("title"),
                 "socks → pants → shoes → laces")


def topo_undirected():
    pos = {"A": [16, 50], "B": [50, 18], "C": [84, 50]}
    both = [["A", "B"], ["B", "A"], ["B", "C"], ["C", "B"]]
    return _topo(pos, both, m("title-undirected"), m("all-linked"), "topo-undirected", [["A", "B"], ["B", "C"]])


def backtracking():
    items = ["a", "b", "c"]
    pos = {"∅": [50, 10], "a": [22, 38], "b": [62, 38], "c": [88, 38],
           "ab": [10, 66], "ac": [36, 66], "bc": [62, 66], "abc": [10, 92]}
    edges = [["∅", "a"], ["∅", "b"], ["∅", "c"], ["a", "ab"], ["a", "ac"], ["b", "bc"], ["ab", "abc"]]
    run = Run("graph", "backtracking", nodes=pos, edges=edges)
    path, res = [], []
    name = lambda p: "".join(p) or "∅"

    def go(start):
        res.append(name(path))
        run.add(m("write", path=name(path)), on=name(path), done=res[:-1], wait=[], mem=path[:] or ["∅"])
        for i in range(start, len(items)):
            before = path[:]
            path.append(items[i])
            go(i + 1)
            path.pop()
            run.add(m("undo", x=items[i], path=name(path)), ok=path == before,
                    on=name(path), done=res[:], wait=[], mem=path[:] or ["∅"])

    go(0)
    return run.end(m("variants", n=len(res)), m("variants", n=8))


def matrix():
    rows, cols = 3, 4
    grid = [[r * cols + c + 1 for c in range(cols)] for r in range(rows)]
    run = Run("grid", "matrix", grid=grid)
    top, bottom, left, right, out, seen = 0, rows - 1, 0, cols - 1, [], []

    def side(cells, name):
        out.extend(grid[r][c] for r, c in cells)
        seen.extend([r, c] for r, c in cells)
        run.add(m(name, cells=[grid[r][c] for r, c in cells]),
                ok=len(seen) == len({tuple(s) for s in seen}), hot=[list(p) for p in cells], seen=seen[:])

    while top <= bottom and left <= right:
        side([(top, c) for c in range(left, right + 1)], "top")
        top += 1
        if top <= bottom:
            side([(r, right) for r in range(top, bottom + 1)], "right")
        right -= 1
        if top <= bottom and left <= right:
            side([(bottom, c) for c in range(right, left - 1, -1)], "bottom")
            bottom -= 1
        if left <= right and top <= bottom:
            side([(r, left) for r in range(bottom, top - 1, -1)], "left")
            left += 1
    return run.end(out, [1, 2, 3, 4, 8, 12, 11, 10, 9, 5, 6, 7])


def matrix_simultaneous():
    old = [[0, 1, 0], [0, 1, 0], [0, 1, 0]]
    rule = lambda g, r, c: int((s := sum(g[a][b] for a in range(max(0, r - 1), min(3, r + 2))
                                         for b in range(max(0, c - 1), min(3, c + 2)) if (a, b) != (r, c))) == 3
                               or bool(g[r][c]) and s == 2)
    want = [[rule(old, r, c) for c in range(3)] for r in range(3)]
    run = Run("grid", "matrix-simultaneous", grid=old, life=True)
    g = [row[:] for row in old]
    run.add(m("start"), hot=[], seen=[])
    for r in range(3):
        for c in range(3):
            g[r][c] = rule(g, r, c)
        wrong = [[r, c] for c in range(3) if g[r][c] != want[r][c]]
        run.add(m("row-wrong" if wrong else "row", row=r + 1),
                ok=all(g[a][b] == want[a][b] for a in range(r + 1) for b in range(3)),
                grid=[row[:] for row in g], hot=wrong, seen=[])
    flat = lambda x: " / ".join("".join("■" if v else "·" for v in row) for row in x)
    return run.end(flat(g), flat(want), "matrix-simultaneous")


def dp():
    nums = [2, 7, 9, 3, 1]
    run = Run("row", "dp", cells=nums)
    prev2 = prev1 = 0
    table = []
    for i, x in enumerate(nums):
        take, skip = prev2 + x, prev1
        prev2, prev1 = prev1, max(skip, take)
        table.append(prev1)
        run.add(m("house", x=x, take=take, skip=skip, best=prev1), ptr={"i": i}, win=[0, i], mem=[str(v) for v in table])
    want = max(sum(nums[i] for i in c) for k in range(6) for c in combinations(range(5), k)
               if all(b - a > 1 for a, b in zip(c, c[1:])))
    return run.end(prev1, want)


def heap():
    import heapq
    nums, k = [5, 1, 9, 3, 8, 7], 3
    run = Run("row", "heap", m("title", k=k), cells=nums)
    best = []
    for i, x in enumerate(nums):
        heapq.heappush(best, x)
        gone = heapq.heappop(best) if len(best) > k else None
        run.add(m("full", x=x, gone=gone) if gone is not None else m("room", x=x),
                ok=sorted(best) == sorted(sorted(nums[:i + 1])[-k:]), ptr={"i": i}, mem=[str(v) for v in sorted(best)])
    return run.end(sorted(best), sorted(sorted(nums)[-k:]))


def design():
    ops = [("put", "a"), ("put", "b"), ("get", "a"), ("put", "c"), ("put", "d"), ("get", "a")]
    run = Run("row", "design", cells=[f"{o} {k}" for o, k in ops])
    order = []
    for i, (op, key) in enumerate(ops):
        hit = key in order
        if hit:
            order.remove(key)
        order.append(key)
        gone = order.pop(0) if len(order) > 3 else None
        run.add(m("fresh" if hit else "new", op=f"{op} {key}"), *([m("evict", gone=gone)] if gone else []),
                ptr={"i": i}, mem=order[:])
    return run.end(order, ["c", "d", "a"])


GOOD = {"hash": hash_map, "prefix": prefix_sum, "stack": stack, "intervals": intervals, "linked": linked,
        "two-pointers": two_pointers, "window": window, "binary-search": binary_search, "bfs": bfs, "dfs": dfs,
        "topo": topo, "backtracking": backtracking, "matrix": matrix, "dp": dp, "heap": heap, "design": design}
BROKEN = {"prefix": [prefix_update], "intervals": [intervals_weighted], "two-pointers": [two_pointers_unsorted],
          "window": [window_negative, window_subsequence], "binary-search": [binary_unsorted], "bfs": [bfs_weights],
          "dfs": [dfs_shortest], "topo": [topo_undirected], "matrix": [matrix_simultaneous]}


def build():
    return {p: [GOOD[p]()] + [f() for f in BROKEN.get(p, [])] for p in GOOD}


if __name__ == "__main__":
    for pattern, runs in build().items():
        for r in runs:
            flag = "ok " if r["got"] == r["want"] else "BAD"
            print(f"{flag} {pattern:13} {r.get('anti', ''):20} {len(r['frames'])} frames  {r['got']}  |  {r['want']}")
