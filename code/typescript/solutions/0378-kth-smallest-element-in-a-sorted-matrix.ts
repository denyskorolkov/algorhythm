function kthSmallest(matrix: number[][], k: number): number {
  const n = matrix.length;
  const notAbove = (value: number) => {
    let count = 0, col = n - 1;
    for (const row of matrix) {
      while (col >= 0 && row[col] > value) col--;
      count += col + 1;
    }
    return count;
  };

  let lo = matrix[0][0], hi = matrix[n - 1][n - 1];
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (notAbove(mid) >= k) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}
