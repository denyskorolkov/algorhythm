def erase_overlap_intervals(intervals):
    intervals.sort(key=lambda pair: pair[1])
    last_end, kept = float("-inf"), 0
    for start, end in intervals:
        if start >= last_end:
            last_end = end
            kept += 1
    return len(intervals) - kept
