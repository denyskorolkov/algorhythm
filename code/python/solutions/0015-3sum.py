def three_sum(nums):
    nums.sort()
    found = []
    for i, x in enumerate(nums):
        if i and x == nums[i - 1]:
            continue
        left, right = i + 1, len(nums) - 1
        while left < right:
            total = x + nums[left] + nums[right]
            if total < 0:
                left += 1
            elif total > 0:
                right -= 1
            else:
                found.append([x, nums[left], nums[right]])
                left += 1
                while left < right and nums[left] == nums[left - 1]:
                    left += 1
    return found
