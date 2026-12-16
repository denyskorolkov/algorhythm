def three_sum(nums):
    nums.sort()
    found = set()
    for i, x in enumerate(nums):
        left, right = i + 1, len(nums) - 1
        while left < right:
            total = x + nums[left] + nums[right]
            if total < 0:
                left += 1
            elif total > 0:
                right -= 1
            else:
                found.add((x, nums[left], nums[right]))
                left += 1
    return [list(three) for three in found]
