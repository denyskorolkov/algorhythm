def game_of_life(board):
    rows, cols = len(board), len(board[0])

    def neighbors(r, c):
        return sum(board[nr][nc] for nr in range(max(0, r - 1), min(rows, r + 2))
                   for nc in range(max(0, c - 1), min(cols, c + 2)) if (nr, nc) != (r, c))

    return [[int(neighbors(r, c) == 3 or (board[r][c] and neighbors(r, c) == 2)) for c in range(cols)]
            for r in range(rows)]
