def rob(nums):
    before, now = 0, 0
    for money in nums:
        before, now = now, max(now, before + money)
    return now
