def merge(intervals):
    intervals.sort()
    kept = []
    for start, end in intervals:
        if kept and start <= kept[-1][1]:
            kept[-1][1] = max(kept[-1][1], end)
        else:
            kept.append([start, end])
    return kept
