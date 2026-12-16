function findKthLargest(nums: number[], k: number): number {
  const best = new PriorityQueue<number>((a, b) => a - b);
  for (const x of nums) {
    best.enqueue(x);
    if (best.size() > k) best.dequeue();
  }
  return best.front()!;
}
