from collections import Counter
from heapq import heappop, heappush


def top_k_frequent(nums, k):
    best = []
    for value, count in Counter(nums).items():
        heappush(best, (count, value))
        if len(best) > k:
            heappop(best)
    return [value for _, value in best]
