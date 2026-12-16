function threeSum(nums: number[]): number[][] {
  nums.sort((a, b) => a - b);
  const found = new Map<string, number[]>();
  for (const [i, x] of nums.entries()) {
    let left = i + 1, right = nums.length - 1;
    while (left < right) {
      const total = x + nums[left] + nums[right];
      if (total < 0) {
        left++;
      } else if (total > 0) {
        right--;
      } else {
        const three = [x, nums[left], nums[right]];
        found.set(String(three), three);
        left++;
      }
    }
  }
  return [...found.values()];
}
