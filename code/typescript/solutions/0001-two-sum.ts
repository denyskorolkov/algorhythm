function twoSum(nums: number[], target: number): number[] {
  const seen = new Map<number, number>();
  for (const [i, x] of nums.entries()) {
    const before = seen.get(target - x);
    if (before !== undefined) return [before, i];
    seen.set(x, i);
  }
  return [];
}
