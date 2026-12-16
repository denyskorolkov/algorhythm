function orangesRotting(grid: number[][]): number {
  let layer: number[][] = [], fresh = 0, minutes = 0;
  for (const [r, row] of grid.entries()) {
    for (const [c, cell] of row.entries()) {
      if (cell === 2) layer.push([r, c]);
      if (cell === 1) fresh++;
    }
  }
  while (layer.length && fresh) {
    const next: number[][] = [];
    for (const [r, c] of layer) {
      for (const [nr, nc] of [[r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]]) {
        if (grid[nr]?.[nc] === 1) {
          grid[nr][nc] = 2;
          fresh--;
          next.push([nr, nc]);
        }
      }
    }
    layer = next;
    minutes++;
  }
  return fresh ? -1 : minutes;
}
