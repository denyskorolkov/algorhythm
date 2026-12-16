function climbStairs(n: number): number {
  let before = 1, now = 1;
  for (let step = 1; step < n; step++) {
    [before, now] = [now, before + now];
  }
  return now;
}
