from heapq import heappop, heappush


def find_kth_largest(nums, k):
    best = []
    for x in nums:
        heappush(best, x)
        if len(best) > k:
            heappop(best)
    return best[0]
