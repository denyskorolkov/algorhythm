function topKFrequent(nums: number[], k: number): number[] {
  const counts = new Map<number, number>();
  for (const x of nums) counts.set(x, (counts.get(x) ?? 0) + 1);
  const best = new PriorityQueue<number>((a, b) => counts.get(a)! - counts.get(b)!);
  for (const value of counts.keys()) {
    best.enqueue(value);
    if (best.size() > k) best.dequeue();
  }
  const result: number[] = [];
  while (!best.isEmpty()) result.push(best.dequeue()!);
  return result;
}
