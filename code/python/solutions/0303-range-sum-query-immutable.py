from itertools import accumulate


class NumArray:
    def __init__(self, nums):
        self.prefix = list(accumulate(nums, initial=0))

    def sum_range(self, left, right):
        return self.prefix[right + 1] - self.prefix[left]
