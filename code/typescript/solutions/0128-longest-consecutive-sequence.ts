function longestConsecutive(nums: number[]): number {
  const values = new Set(nums);
  let best = 0;
  for (const x of values) {
    if (!values.has(x - 1)) {
      let end = x;
      while (values.has(end)) end++;
      best = Math.max(best, end - x);
    }
  }
  return best;
}
