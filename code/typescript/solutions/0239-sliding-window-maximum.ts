function maxSlidingWindow(nums: number[], k: number): number[] {
  const waiting: number[] = [], result: number[] = [];
  let first = 0;
  for (const [i, x] of nums.entries()) {
    while (waiting.length > first && nums[waiting.at(-1)!] <= x) waiting.pop();
    waiting.push(i);
    if (waiting[first] === i - k) first++;
    if (i >= k - 1) result.push(nums[waiting[first]]);
  }
  return result;
}
