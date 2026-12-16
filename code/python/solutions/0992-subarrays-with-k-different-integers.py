def subarrays_with_k_distinct(nums, k):
    def at_most(limit):
        inside = {}
        left = total = 0
        for right, x in enumerate(nums):
            inside[x] = inside.get(x, 0) + 1
            while len(inside) > limit:
                inside[nums[left]] -= 1
                if not inside[nums[left]]:
                    del inside[nums[left]]
                left += 1
            total += right - left + 1
        return total

    return at_most(k) - at_most(k - 1)
