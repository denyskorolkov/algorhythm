function numIslands(grid: number[][]): number {
  const seen = grid.map((row) => row.map(() => false));
  let count = 0;
  for (let row = 0; row < grid.length; row++) {
    for (let col = 0; col < grid[0].length; col++) {
      if (grid[row][col] !== 1 || seen[row][col]) continue;
      count++;
      seen[row][col] = true;
      const queue = [[row, col]];
      for (const [r, c] of queue) {
        for (const [nr, nc] of [[r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]]) {
          if (grid[nr]?.[nc] === 1 && !seen[nr][nc]) {
            seen[nr][nc] = true;
            queue.push([nr, nc]);
          }
        }
      }
    }
  }
  return count;
}
