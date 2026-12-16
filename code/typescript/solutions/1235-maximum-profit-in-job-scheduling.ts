function jobScheduling(start: number[], end: number[], profit: number[]): number {
  const jobs = start.map((from, i) => [from, end[i], profit[i]]);
  jobs.sort((a, b) => a[1] - b[1]);
  const ends = [0], best = [0];
  for (const [from, to, gain] of jobs) {
    let lo = 0, hi = ends.length - 1;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (ends[mid] <= from) lo = mid;
      else hi = mid - 1;
    }
    ends.push(to);
    best.push(Math.max(best.at(-1)!, best[lo] + gain));
  }
  return best.at(-1)!;
}
