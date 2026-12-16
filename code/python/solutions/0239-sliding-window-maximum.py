from collections import deque


def max_sliding_window(nums, k):
    waiting, result = deque(), []
    for i, x in enumerate(nums):
        while waiting and nums[waiting[-1]] <= x:
            waiting.pop()
        waiting.append(i)
        if waiting[0] == i - k:
            waiting.popleft()
        if i >= k - 1:
            result.append(nums[waiting[0]])
    return result
