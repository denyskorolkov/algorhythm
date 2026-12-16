function productExceptSelf(nums: number[]): number[] {
  const n = nums.length;
  const result: number[] = Array(n).fill(1);
  let prefix = 1, suffix = 1;
  for (let i = 0, j = n - 1; i < n; i++, j--) {
    result[i] *= prefix;
    prefix *= nums[i];
    result[j] *= suffix;
    suffix *= nums[j];
  }
  return result;
}
