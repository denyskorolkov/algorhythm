function rob(nums: number[]): number {
  let before = 0, now = 0;
  for (const money of nums) {
    [before, now] = [now, Math.max(now, before + money)];
  }
  return now;
}
