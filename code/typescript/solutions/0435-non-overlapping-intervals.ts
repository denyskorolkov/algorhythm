function eraseOverlapIntervals(intervals: number[][]): number {
  intervals.sort((a, b) => a[1] - b[1]);
  let lastEnd = -Infinity, kept = 0;
  for (const [start, end] of intervals) {
    if (start >= lastEnd) {
      lastEnd = end;
      kept++;
    }
  }
  return intervals.length - kept;
}
