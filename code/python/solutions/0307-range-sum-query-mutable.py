class NumArray:
    def __init__(self, nums):
        self.nums = [0] * len(nums)
        self.tree = [0] * (len(nums) + 1)
        for i, x in enumerate(nums):
            self.update(i, x)

    def update(self, index, value):
        change = value - self.nums[index]
        self.nums[index] = value
        i = index + 1
        while i < len(self.tree):
            self.tree[i] += change
            i += i & -i

    def sum_range(self, left, right):
        return self._prefix(right + 1) - self._prefix(left)

    def _prefix(self, i):
        total = 0
        while i:
            total += self.tree[i]
            i -= i & -i
        return total
