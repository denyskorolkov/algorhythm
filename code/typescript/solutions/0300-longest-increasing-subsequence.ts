function lengthOfLis(nums: number[]): number {
  const best: number[] = [];
  for (const x of nums) {
    best.push(1 + Math.max(0, ...best.filter((_, j) => nums[j] < x)));
  }
  return Math.max(0, ...best);
}
