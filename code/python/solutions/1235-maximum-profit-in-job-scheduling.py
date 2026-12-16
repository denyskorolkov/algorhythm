from bisect import bisect_right


def job_scheduling(start, end, profit):
    ends, best = [0], [0]
    for e, s, p in sorted(zip(end, start, profit)):
        before = best[bisect_right(ends, s) - 1]
        ends.append(e)
        best.append(max(best[-1], before + p))
    return best[-1]
