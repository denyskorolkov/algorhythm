def kth_smallest(matrix, k):
    def not_above(value):
        count, col = 0, len(matrix) - 1
        for row in matrix:
            while col >= 0 and row[col] > value:
                col -= 1
            count += col + 1
        return count

    lo, hi = matrix[0][0], matrix[-1][-1]
    while lo < hi:
        mid = (lo + hi) // 2
        if not_above(mid) >= k:
            hi = mid
        else:
            lo = mid + 1
    return lo
