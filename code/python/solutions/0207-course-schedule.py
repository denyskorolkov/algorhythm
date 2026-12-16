from collections import defaultdict, deque


def can_finish(n, prerequisites):
    unmet = [0] * n
    opens = defaultdict(list)
    for course, before in prerequisites:
        unmet[course] += 1
        opens[before].append(course)
    ready = deque(c for c in range(n) if unmet[c] == 0)
    taken = 0
    while ready:
        taken += 1
        for nxt in opens[ready.popleft()]:
            unmet[nxt] -= 1
            if unmet[nxt] == 0:
                ready.append(nxt)
    return taken == n
