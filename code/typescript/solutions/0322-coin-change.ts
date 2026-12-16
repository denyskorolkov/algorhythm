function coinChange(coins: number[], amount: number): number {
  const best = [0];
  for (let total = 1; total <= amount; total++) {
    best[total] = Infinity;
    for (const c of coins) {
      if (c <= total) best[total] = Math.min(best[total], best[total - c] + 1);
    }
  }
  return best[amount] < Infinity ? best[amount] : -1;
}
