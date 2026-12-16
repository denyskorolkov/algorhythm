def product_except_self(nums):
    result = [1] * len(nums)
    prefix = suffix = 1
    for i in range(len(nums)):
        result[i] *= prefix
        prefix *= nums[i]
        result[~i] *= suffix
        suffix *= nums[~i]
    return result
