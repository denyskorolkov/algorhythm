function subarraysWithKDistinct(nums: number[], k: number): number {
  function atMost(limit: number): number {
    const inside = new Map<number, number>();
    let left = 0, total = 0;
    for (const [right, x] of nums.entries()) {
      inside.set(x, (inside.get(x) ?? 0) + 1);
      while (inside.size > limit) {
        const rest = inside.get(nums[left])! - 1;
        if (rest) inside.set(nums[left], rest);
        else inside.delete(nums[left]);
        left++;
      }
      total += right - left + 1;
    }
    return total;
  }

  return atMost(k) - atMost(k - 1);
}
