function gameOfLife(board: number[][]): number[][] {
  const neighbors = (row: number, col: number) => {
    let alive = -board[row][col];
    for (let r = row - 1; r <= row + 1; r++) {
      for (let c = col - 1; c <= col + 1; c++) alive += board[r]?.[c] ?? 0;
    }
    return alive;
  };

  return board.map((line, row) => line.map((cell, col) => {
    const alive = neighbors(row, col);
    return alive === 3 || (cell && alive === 2) ? 1 : 0;
  }));
}
