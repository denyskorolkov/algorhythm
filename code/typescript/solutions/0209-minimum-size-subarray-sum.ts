function minSubarrayLen(nums: number[], target: number): number {
  let left = 0, total = 0, best = nums.length + 1;
  for (const [right, x] of nums.entries()) {
    total += x;
    while (total >= target) {
      best = Math.min(best, right - left + 1);
      total -= nums[left];
      left++;
    }
  }
  return best <= nums.length ? best : 0;
}
