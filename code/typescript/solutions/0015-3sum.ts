function threeSum(nums: number[]): number[][] {
  nums.sort((a, b) => a - b);
  const found: number[][] = [];
  for (const [i, x] of nums.entries()) {
    if (i && x === nums[i - 1]) continue;
    let left = i + 1, right = nums.length - 1;
    while (left < right) {
      const total = x + nums[left] + nums[right];
      if (total < 0) {
        left++;
      } else if (total > 0) {
        right--;
      } else {
        found.push([x, nums[left], nums[right]]);
        left++;
        while (left < right && nums[left] === nums[left - 1]) left++;
      }
    }
  }
  return found;
}
