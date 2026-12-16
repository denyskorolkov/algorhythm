from collections import deque


def num_islands(grid):
    rows, cols = len(grid), len(grid[0])
    seen, count = set(), 0
    for start in ((r, c) for r in range(rows) for c in range(cols) if grid[r][c] == 1):
        if start in seen:
            continue
        count += 1
        seen.add(start)
        queue = deque([start])
        while queue:
            r, c = queue.popleft()
            for nr, nc in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
                if 0 <= nr < rows and 0 <= nc < cols and grid[nr][nc] == 1 and (nr, nc) not in seen:
                    seen.add((nr, nc))
                    queue.append((nr, nc))
    return count
