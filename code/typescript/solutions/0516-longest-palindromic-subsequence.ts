function longestPalindromeSubseq(s: string): number {
  const saved: number[][] = Array.from(s, () => []);

  function best(left: number, right: number): number {
    if (left >= right) return left === right ? 1 : 0;
    saved[left][right] ??= s[left] === s[right]
      ? 2 + best(left + 1, right - 1)
      : Math.max(best(left + 1, right), best(left, right - 1));
    return saved[left][right];
  }

  return best(0, s.length - 1);
}
