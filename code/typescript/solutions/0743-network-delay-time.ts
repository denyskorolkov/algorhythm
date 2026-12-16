function networkDelayTime(times: number[][], n: number, k: number): number {
  const roads: number[][][] = Array.from({ length: n + 1 }, () => []);
  for (const [from, to, time] of times) roads[from].push([to, time]);
  const heap = new PriorityQueue<number[]>((a, b) => a[0] - b[0]);
  const done = new Map<number, number>();
  heap.enqueue([0, k]);
  while (!heap.isEmpty()) {
    const [time, node] = heap.dequeue()!;
    if (done.has(node)) continue;
    done.set(node, time);
    for (const [next, more] of roads[node]) {
      if (!done.has(next)) heap.enqueue([time + more, next]);
    }
  }
  return done.size === n ? Math.max(...done.values()) : -1;
}
