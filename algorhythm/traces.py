"""Real algorithm runs recorded frame by frame, for the player on the page.

Every pattern has a run where its invariant holds. Some also have a run on the input
its antimarker warns about: same code, broken invariant, wrong answer.

frame = { say: text, ok: does the invariant hold, mem: [title, [items]], ...view fields }
views: row (cells, ptr, win, out, hot) · lines (intervals) · grid (hot, seen) · graph (on, done, wait)
"""
from collections import deque
from itertools import combinations


class Run:
    def __init__(self, view, title, **static):
        self.data = {"view": view, "title": title, **static, "frames": []}

    def add(self, say, ok=True, mem=None, **fields):
        self.data["frames"].append({"say": say, "ok": ok, **({"mem": mem} if mem else {}), **fields})

    def end(self, got, want, anti=None):
        self.data |= {"got": str(got), "want": str(want), **({"anti": anti} if anti else {})}
        return self.data


def hash_map():
    nums, target = [3, 8, 2, 7, 4], 9
    run = Run("row", f"Two Sum, цель {target}", cells=nums)
    seen = {}
    for i, x in enumerate(nums):
        mem = ["память: число → индекс", [f"{k} → {v}" for k, v in seen.items()]]
        if target - x in seen:
            run.add(f"x = {x}. Есть ли в памяти {target - x}? Да, индекс {seen[target - x]}.", mem=mem,
                    ptr={"i": i}, hot=[seen[target - x], i])
            return run.end([seen[target - x], i], [2, 3])
        run.add(f"x = {x}. Есть ли в памяти {target - x}? Нет, запоминаем {x}.", mem=mem, ptr={"i": i})
        seen[x] = i


def prefix_sum():
    nums, k = [3, 4, -2, 5, 2], 7
    run = Run("row", f"Сколько кусков с суммой {k}", cells=nums)
    seen, prefix, total = {0: 1}, 0, 0
    for i, x in enumerate(nums):
        prefix += x
        add = seen.get(prefix - k, 0)
        total += add
        run.add(f"prefix = {prefix}. Встречался ли {prefix - k}? "
                + (f"Да, нашли кусок. Всего {total}." if add else "Нет."),
                mem=["префиксы: значение → раз", [f"{a} → {b}" for a, b in seen.items()]],
                ptr={"i": i}, win=[0, i])
        seen[prefix] = seen.get(prefix, 0) + 1
    want = sum(sum(nums[a:b]) == k for a, b in combinations(range(len(nums) + 1), 2))
    return run.end(total, want)


def prefix_update():
    nums = [2, 5, 1, 3]
    run = Run("row", "Префиксы посчитаны, а массив изменился", cells=nums)
    pre = [0]
    for x in nums:
        pre.append(pre[-1] + x)
    mem = ["префиксы", [str(p) for p in pre]]
    run.add(f"Сумма с 1 по 3: {pre[4]} − {pre[1]} = {pre[4] - pre[1]}. Верно.", mem=mem, win=[1, 3])
    nums = [2, 9, 1, 3]
    run.add("Пришёл update: nums[1] = 9. Все префиксы правее устарели.", ok=False, mem=mem, cells=nums, hot=[1])
    run.add(f"Та же сумма по старым префиксам: {pre[4] - pre[1]}. А в массиве уже {sum(nums[1:])}.",
            ok=False, mem=mem, cells=nums, win=[1, 3])
    return run.end(pre[4] - pre[1], sum(nums[1:]), "prefix-update")


def stack():
    t = [21, 19, 18, 22, 20, 25]
    run = Run("row", "Сколько дней ждать тепла", cells=t)
    res, wait = [0] * len(t), []
    show = lambda: ["ждут ответа (значения убывают)", [f"{t[j]}°" for j in wait]]
    for i, x in enumerate(t):
        popped = []
        while wait and t[wait[-1]] < x:
            j = wait.pop()
            res[j] = i - j
            popped.append(j)
        wait.append(i)
        run.add(f"{x}°. " + ("Ответили: " + ", ".join(f"{t[j]}° ждал {res[j]}" for j in popped) + "."
                             if popped else "Никому не ответил, сам встал ждать."),
                mem=show(), ptr={"i": i}, hot=popped)
    want = [next((j - i for j in range(i + 1, len(t)) if t[j] > t[i]), 0) for i in range(len(t))]
    return run.end(res, want)


def intervals():
    src = sorted([[1, 4], [3, 6], [8, 10], [9, 12], [14, 15]])
    run = Run("lines", "Слить пересекающиеся отрезки", lines=src, span=16)
    kept = []
    for i, (s, e) in enumerate(src):
        if kept and s <= kept[-1][1]:
            kept[-1][1] = max(kept[-1][1], e)
            say = f"[{s}, {e}] начался до конца последнего. Сливаем: {kept[-1]}."
        else:
            kept.append([s, e])
            say = f"[{s}, {e}] ни с кем не пересёкся. Сохраняем отдельно."
        run.add(say, mem=["сохранённые", [str(k) for k in kept]], on=i, kept=[k[:] for k in kept])
    return run.end(kept, [[1, 6], [8, 12], [14, 15]])


def intervals_weighted():
    jobs = sorted([[1, 4, 2], [2, 9, 10], [5, 8, 3], [10, 13, 4]], key=lambda j: j[1])
    run = Run("lines", "Те же отрезки, но с ценой", lines=jobs, span=14)
    end, total, kept = 0, 0, []
    for i, (s, e, p) in enumerate(jobs):
        ok = s >= end
        if ok:
            end, total = e, total + p
            kept.append([s, e])
        best_yet = max((sum(j[2] for j in c) for n in range(i + 2) for c in combinations(jobs[:i + 1], n)
                        if all(a[1] <= b[0] for a, b in zip(c, c[1:]))), default=0)
        run.add((f"Берём [{s}, {e}]: кончается раньше всех. Итого {total}." if ok
                 else f"[{s}, {e}] за {p} пересекается с взятым. Пропускаем.")
                + ("" if total == best_yet else f" А можно было набрать {best_yet}."),
                ok=total == best_yet, mem=["взяли", [str(k) for k in kept]], on=i, kept=[k[:] for k in kept])
    want = max(sum(j[2] for j in c) for n in range(5) for c in combinations(jobs, n)
               if all(a[1] <= b[0] for a, b in zip(c, c[1:])))
    return run.end(total, want, "intervals-weighted")


def linked():
    nodes = [1, 2, 3, 4, 5, 6, 7]
    run = Run("row", "Середина списка за один проход", cells=nodes, chain=True)
    slow = fast = 0
    run.add("Оба стоят в начале.", ptr={"slow": 0, "fast": 0})
    while fast + 2 < len(nodes) + 1 and fast + 1 < len(nodes):
        slow, fast = slow + 1, fast + 2
        run.add(f"slow сделал {slow}, fast сделал {fast}: ровно вдвое больше.", ok=fast == 2 * slow,
                ptr={"slow": slow, "fast": fast})
    return run.end(nodes[slow], nodes[len(nodes) // 2])


def _two_sum_sorted(a, target, title, anti=None):
    run = Run("row", title, cells=a)
    real = next(([i, j] for i, j in combinations(range(len(a)), 2) if a[i] + a[j] == target), None)
    l, r, got = 0, len(a) - 1, "нет пары"
    while l < r:
        s, out = a[l] + a[r], [*range(l), *range(r + 1, len(a))]
        ok = real is None or l <= real[0] and real[1] <= r
        if s == target:
            run.add(f"{a[l]} + {a[r]} = {target}. Нашли.", ptr={"l": l, "r": r}, out=out, hot=[l, r])
            got = [l, r]
            break
        move = f"мало, {a[l]} не спасёт ни одна пара" if s < target else f"много, выкидываем {a[r]}"
        run.add(f"{a[l]} + {a[r]} = {s}, {move}.", ok=ok, ptr={"l": l, "r": r}, out=out)
        l, r = (l + 1, r) if s < target else (l, r - 1)
    else:
        run.add("Указатели встретились." + (f" А пара {a[real[0]]} + {a[real[1]]} была, её выкинули раньше." if real else ""),
                ok=real is None, ptr={"l": l, "r": r}, out=[i for i in range(len(a)) if i != l],
                hot=real or [])
    return run.end(got, real or "нет пары", anti)


def two_pointers():
    return _two_sum_sorted([1, 3, 4, 7, 9, 12], 11, "Пара с суммой 11, массив отсортирован")


def two_pointers_unsorted():
    return _two_sum_sorted([4, 9, 2, 7, 1], 13, "Тот же код, но порядка нет. Сумма 13", "pointers-indices")


def window():
    s = "abcadbb"
    run = Run("row", "Самый длинный кусок без повторов", cells=list(s))
    count, l, best = {}, 0, 0
    for r, x in enumerate(s):
        count[x] = count.get(x, 0) + 1
        cut = 0
        while count[x] > 1:
            count[s[l]] -= 1
            l, cut = l + 1, cut + 1
        best = max(best, r - l + 1)
        run.add(f"Добавили {x}. " + (f"Повтор, сузили слева на {cut}. " if cut else "")
                + f"Окно «{s[l:r + 1]}», лучшее {best}.",
                mem=["в окне", sorted(k for k, v in count.items() if v)],
                ptr={"l": l, "r": r}, win=[l, r], out=list(range(l)))
    want = max(b - a for a, b in combinations(range(len(s) + 1), 2) if len(set(s[a:b])) == b - a)
    return run.end(best, want)


def window_negative():
    a, target = [8, -4, 3, 4, 9], 16
    run = Run("row", f"Самый короткий кусок с суммой не меньше {target}, но есть минус", cells=a)
    best = min(j - i for i, j in combinations(range(len(a) + 1), 2) if sum(a[i:j]) >= target)
    good = next([i, j] for i, j in combinations(range(len(a) + 1), 2) if j - i == best and sum(a[i:j]) >= target)
    total = l = 0
    got = len(a) + 1
    for r, x in enumerate(a):
        total += x
        say = f"Добавили {x}, сумма {total}. "
        if x < 0:
            say += "Окно выросло, а сумма упала. "
        while total >= target:
            got = min(got, r - l + 1)
            total -= a[l]
            l += 1
            say += f"Хватает: длина {got}. Сузили, сумма {total}, остановились. "
        run.add(say.strip(), ok=x > 0 and r < len(a) - 1 and all(v > 0 for v in a[:r + 1]),
                mem=["сумма окна", [str(total)]], ptr={"l": l, "r": r}, win=[l, r], out=list(range(l)))
    run.add(f"Дальше сужать код не стал: сумма {total} меньше {target}. Но без −4 она снова стала бы {target}.",
            ok=False, win=[good[0], good[1] - 1], hot=list(range(*good)))
    return run.end(f"длина {got}", f"длина {best}", "window-negative")


def window_subsequence():
    a = [2, 9, 3, 4, 8, 5]
    run = Run("row", "Самая длинная растущая подпоследовательность, но окном", cells=a)
    l = best = 0
    for r in range(len(a)):
        if r and a[r] <= a[r - 1]:
            l = r
        best = max(best, r - l + 1)
        broken = r >= 2
        run.add(f"Окно {a[l:r + 1]}, лучшее {best}."
                + (" 9 разорвала кусок, а пропустить её окно не умеет." if r == 2 else ""),
                ok=not broken, ptr={"l": l, "r": r}, win=[l, r], out=list(range(l)))
    dp = [1] * len(a)
    for i in range(len(a)):
        for j in range(i):
            if a[j] < a[i]:
                dp[i] = max(dp[i], dp[j] + 1)
    run.add("Верный ответ берёт 2, 3, 4, 8 и перешагивает через 9.", ok=False, hot=[0, 2, 3, 4])
    return run.end(best, max(dp), "window-subsequence")


def _search(a, target, title, anti=None):
    run = Run("row", title, cells=a)
    where = a.index(target)
    lo, hi = 0, len(a) - 1
    while lo < hi:
        mid = (lo + hi) // 2
        yes = a[mid] >= target
        ok = lo <= where <= hi
        run.add(f"Середина {a[mid]}: {a[mid]} ≥ {target}? " + ("Да, граница здесь или левее." if yes else "Нет, граница правее."),
                ok=ok, ptr={"lo": lo, "mid": mid, "hi": hi}, win=[lo, hi], out=[*range(lo), *range(hi + 1, len(a))])
        lo, hi = (lo, mid) if yes else (mid + 1, hi)
    found = a[lo] == target
    run.add(f"Остался один кандидат: {a[lo]}. " + ("Это он." if found else f"А {target} мы выкинули вместе с половиной."),
            ok=found, ptr={"lo": lo}, win=[lo, lo], out=[i for i in range(len(a)) if i != lo],
            hot=[lo] if found else [where])
    return run.end(f"индекс {lo}" if found else "не нашли", f"индекс {where}", anti)


def binary_search():
    return _search([2, 5, 8, 12, 16, 23, 38, 45], 23, "Найти 23 в отсортированном массиве")


def binary_unsorted():
    return _search([12, 5, 23, 38, 2, 45, 8, 16], 5, "Тот же код, но порядка нет", "binary-unsorted")


MAZE = ["S..#.", ".#...", "...#.", "##..E"]


def bfs():
    R, C = len(MAZE), len(MAZE[0])
    run = Run("grid", "Кратчайший путь из S в E", grid=[list(r) for r in MAZE])
    layer, seen, steps = [(0, 0)], {(0, 0): 0}, 0
    while layer:
        hit = any(MAZE[r][c] == "E" for r, c in layer)
        run.add(f"Слой {steps}: " + ("здесь выход. Первый приход и есть кратчайший." if hit else f"клеток {len(layer)}."),
                hot=[list(p) for p in layer], seen=[[r, c, d] for (r, c), d in seen.items()])
        if hit:
            return run.end(f"{steps} шагов", "7 шагов")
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
    run = Run("graph", "У дорог разная длина, а BFS считает шаги", nodes=pos, edges=edges)
    run.add("Старт в A. Очередь: A.", on="A", done=[], wait=["A"], mem=["путь → цена", ["A → 0"]])
    run.add("Слой 1: B и C. Для BFS они одинаково близко, а на деле 9 и 2.", ok=False, on="A", done=["A"],
            wait=["B", "C"], mem=["путь → цена", ["A-B → 9", "A-C → 2"]])
    run.add("Слой 2: в D первым пришёл B. Путь принят, цена 10.", ok=False, on="B", done=["A", "B", "D"],
            wait=["C"], mem=["путь → цена", ["A-B-D → 10"]], path=["A", "B", "D"])
    run.add("Путь через C стоит 5, но D уже помечен в seen.", ok=False, on="D", done=["A", "B", "C", "D"],
            wait=[], mem=["путь → цена", ["A-B-D → 10", "A-C-D → 5"]], path=["A", "C", "D"])
    return run.end("цена 10", "цена 5", "bfs-weights")


def dfs():
    pos = {"1": [50, 12], "2": [28, 44], "3": [76, 44], "4": [12, 80], "5": [44, 80]}
    kids = {"1": "23", "2": "45", "3": "", "4": "", "5": ""}
    run = Run("graph", "Глубина дерева", nodes=pos, edges=[[a, b] for a, bs in kids.items() for b in bs])
    depth, stack_ = {}, []

    def go(n):
        stack_.append(n)
        run.add(f"Вошли в {n}. Его ответ ещё неизвестен.", on=n, done=list(depth), wait=stack_[:-1],
                mem=["готовые ответы", [f"{k} → {v}" for k, v in depth.items()]])
        depth[n] = 1 + max([go(k) for k in kids[n]], default=0)
        stack_.pop()
        run.add(f"Вышли из {n}: поддерево посчитано, глубина {depth[n]}.", on=n, done=list(depth), wait=stack_[:],
                mem=["готовые ответы", [f"{k} → {v}" for k, v in depth.items()]])
        return depth[n]

    return run.end(go("1"), 3)


def dfs_shortest():
    pos = {"A": [12, 50], "B": [38, 14], "C": [66, 14], "D": [88, 50], "E": [50, 86]}
    run = Run("graph", "Кратчайший путь из A в D, но вглубь", nodes=pos,
              edges=[["A", "B"], ["B", "C"], ["C", "D"], ["A", "E"], ["E", "D"]])
    for i, (n, say) in enumerate([("A", "Старт в A."), ("B", "Пошли вглубь через B."), ("C", "Ещё глубже, в C."),
                                  ("D", "Пришли в D за 3 шага и обрадовались.")]):
        run.add(say, ok=i < 3, on=n, done=list("ABCD"[:i]), wait=[], path=list("ABCD"[:i + 1]))
    run.add("А через E было 2 шага. Глубина не знает, что её путь длинный.", ok=False, on="E",
            done=list("ABCD"), wait=[], path=["A", "E", "D"])
    return run.end("3 шага", "2 шага", "dfs-shortest")


def _topo(pos, edges, title, names, anti=None, view_edges=None):
    unmet = {n: sum(b == n for _, b in edges) for n in pos}
    run = Run("graph", title, nodes=pos, edges=view_edges or edges, directed=anti is None)
    ready, order = deque(n for n in pos if unmet[n] == 0), []
    say0 = "Свободны от зависимостей: " + (", ".join(ready) or "никто") + "."
    run.add(say0 + ("" if ready else " Очередь пуста с самого начала."), ok=bool(ready), done=[], wait=list(ready),
            mem=["ждёт зависимостей", [f"{n}: {v}" for n, v in unmet.items()]])
    while ready:
        n = ready.popleft()
        order.append(n)
        for a, b in edges:
            if a == n:
                unmet[b] -= 1
                if unmet[b] == 0:
                    ready.append(b)
        run.add(f"Взяли {n}. Теперь готовы: {', '.join(ready) or 'никто'}.", on=n, done=order[:], wait=list(ready),
                mem=["ждёт зависимостей", [f"{k}: {v}" for k, v in unmet.items() if k not in order]])
    return run.end(" → ".join(order) or "пустой порядок", names, anti)


def topo():
    pos = {"носок": [16, 26], "брюки": [16, 78], "ботинок": [52, 50], "шнурок": [86, 50]}
    return _topo(pos, [["носок", "ботинок"], ["брюки", "ботинок"], ["ботинок", "шнурок"]],
                 "В каком порядке одеваться", "носок → брюки → ботинок → шнурок")


def topo_undirected():
    pos = {"A": [16, 50], "B": [50, 18], "C": [84, 50]}
    both = [["A", "B"], ["B", "A"], ["B", "C"], ["C", "B"]]
    return _topo(pos, both, "Дороги без направления", "A, B, C: все связаны", "topo-undirected",
                 [["A", "B"], ["B", "C"]])


def backtracking():
    items = ["a", "b", "c"]
    pos = {"∅": [50, 10], "a": [22, 38], "b": [62, 38], "c": [88, 38],
           "ab": [10, 66], "ac": [36, 66], "bc": [62, 66], "abc": [10, 92]}
    edges = [["∅", "a"], ["∅", "b"], ["∅", "c"], ["a", "ab"], ["a", "ac"], ["b", "bc"], ["ab", "abc"]]
    run = Run("graph", "Все подмножества a, b, c", nodes=pos, edges=edges)
    path, res = [], []
    name = lambda p: "".join(p) or "∅"

    def go(start):
        res.append(name(path))
        run.add(f"Записали {name(path)}.", on=name(path), done=res[:-1], wait=[],
                mem=["path", path[:] or ["пусто"]])
        for i in range(start, len(items)):
            before = path[:]
            path.append(items[i])
            go(i + 1)
            path.pop()
            run.add(f"Отменили {items[i]}. path снова {name(path)}, как до ветки.", ok=path == before,
                    on=name(path), done=res[:], wait=[], mem=["path", path[:] or ["пусто"]])

    go(0)
    return run.end(f"{len(res)} вариантов", "8 вариантов")


def matrix():
    m, n = 3, 4
    grid = [[r * n + c + 1 for c in range(n)] for r in range(m)]
    run = Run("grid", "Спираль: границы сходятся внутрь", grid=grid)
    top, bottom, left, right, out, seen = 0, m - 1, 0, n - 1, [], []

    def side(cells, name):
        out.extend(grid[r][c] for r, c in cells)
        seen.extend([r, c] for r, c in cells)
        run.add(f"{name}: {', '.join(str(grid[r][c]) for r, c in cells)}. Сдвигаем эту границу внутрь.",
                ok=len(seen) == len({tuple(s) for s in seen}), hot=[list(p) for p in cells], seen=seen[:])

    while top <= bottom and left <= right:
        side([(top, c) for c in range(left, right + 1)], "Верхняя строка")
        top += 1
        if top <= bottom:
            side([(r, right) for r in range(top, bottom + 1)], "Правый столбец")
        right -= 1
        if top <= bottom and left <= right:
            side([(bottom, c) for c in range(right, left - 1, -1)], "Нижняя строка")
            bottom -= 1
        if left <= right and top <= bottom:
            side([(r, left) for r in range(bottom, top - 1, -1)], "Левый столбец")
            left += 1
    return run.end(out, [1, 2, 3, 4, 8, 12, 11, 10, 9, 5, 6, 7])


def matrix_simultaneous():
    old = [[0, 1, 0], [0, 1, 0], [0, 1, 0]]
    rule = lambda g, r, c: int((s := sum(g[a][b] for a in range(max(0, r - 1), min(3, r + 2))
                                         for b in range(max(0, c - 1), min(3, c + 2)) if (a, b) != (r, c))) == 3
                               or bool(g[r][c]) and s == 2)
    want = [[rule(old, r, c) for c in range(3)] for r in range(3)]
    run = Run("grid", "Игра «Жизнь», но пишем на месте", grid=old, life=True)
    g = [row[:] for row in old]
    run.add("Три живые клетки столбиком. За ход они должны лечь в строку.", hot=[], seen=[])
    for r in range(3):
        for c in range(3):
            g[r][c] = rule(g, r, c)
        wrong = [[r, c] for c in range(3) if g[r][c] != want[r][c]]
        run.add(f"Строка {r + 1} переписана" + (". Сосед прочёл уже новое значение, клетка неверна." if wrong else "."),
                ok=all(g[a][b] == want[a][b] for a in range(r + 1) for b in range(3)),
                grid=[row[:] for row in g], hot=wrong, seen=[])
    flat = lambda x: " / ".join("".join("■" if v else "·" for v in row) for row in x)
    return run.end(flat(g), flat(want), "matrix-simultaneous")


def dp():
    nums = [2, 7, 9, 3, 1]
    run = Run("row", "Ограбить дома, но не соседние", cells=nums)
    prev2 = prev1 = 0
    table = []
    for i, x in enumerate(nums):
        take, skip = prev2 + x, prev1
        prev2, prev1 = prev1, max(skip, take)
        table.append(prev1)
        run.add(f"Дом {x}: взять = {take}, пропустить = {skip}. Лучшее {prev1}.", ptr={"i": i}, win=[0, i],
                mem=["dp: лучшее на первых i", [str(v) for v in table]])
    want = max(sum(nums[i] for i in c) for k in range(6) for c in combinations(range(5), k)
               if all(b - a > 1 for a, b in zip(c, c[1:])))
    return run.end(prev1, want)


def heap():
    import heapq
    nums, k = [5, 1, 9, 3, 8, 7], 3
    run = Run("row", f"{k} самых больших на лету", cells=nums)
    best = []
    for i, x in enumerate(nums):
        heapq.heappush(best, x)
        gone = heapq.heappop(best) if len(best) > k else None
        run.add(f"Пришло {x}. " + (f"Вылетает слабейший: {gone}." if gone is not None else "Место есть, берём."),
                ok=sorted(best) == sorted(sorted(nums[:i + 1])[-k:]), ptr={"i": i},
                mem=["куча, слабейший первый", [str(v) for v in sorted(best)]])
    return run.end(sorted(best), sorted(sorted(nums)[-k:]))


def design():
    ops = [("put", "a"), ("put", "b"), ("get", "a"), ("put", "c"), ("put", "d"), ("get", "a")]
    run = Run("row", "LRU на 3 места", cells=[f"{o} {k}" for o, k in ops])
    order = []
    for i, (op, key) in enumerate(ops):
        hit = key in order
        if hit:
            order.remove(key)
        order.append(key)
        gone = order.pop(0) if len(order) > 3 else None
        run.add(f"{op} {key}. " + ("Переставили в самые свежие." if hit else "Новый ключ.")
                + (f" Мест нет, вылетает самый давний: {gone}." if gone else ""),
                ptr={"i": i}, mem=["давние → свежие", order[:]])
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
            print(f"{flag} {pattern:13} {r.get('anti', ''):20} {len(r['frames'])} кадров  {r['got']}  |  {r['want']}")
