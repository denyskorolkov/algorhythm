from collections import defaultdict
from heapq import heappop, heappush


def network_delay_time(times, n, k):
    roads = defaultdict(list)
    for a, b, time in times:
        roads[a].append((b, time))
    heap, done = [(0, k)], {}
    while heap:
        time, node = heappop(heap)
        if node in done:
            continue
        done[node] = time
        for nb, more in roads[node]:
            if nb not in done:
                heappush(heap, (time + more, nb))
    return max(done.values()) if len(done) == n else -1
