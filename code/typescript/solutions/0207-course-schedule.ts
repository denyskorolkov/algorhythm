function canFinish(n: number, prerequisites: number[][]): boolean {
  const unmet: number[] = Array(n).fill(0);
  const opens: number[][] = unmet.map(() => []);
  for (const [course, before] of prerequisites) {
    unmet[course]++;
    opens[before].push(course);
  }
  const ready = [...unmet.keys()].filter((course) => unmet[course] === 0);
  for (const course of ready) {
    for (const next of opens[course]) {
      unmet[next]--;
      if (unmet[next] === 0) ready.push(next);
    }
  }
  return ready.length === n;
}
