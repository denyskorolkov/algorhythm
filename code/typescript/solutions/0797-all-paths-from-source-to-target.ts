function allPaths(graph: number[][]): number[][] {
  const target = graph.length - 1;
  const result: number[][] = [], path = [0];

  function explore(node: number): void {
    if (node === target) {
      result.push([...path]);
      return;
    }
    for (const next of graph[node]) {
      path.push(next);
      explore(next);
      path.pop();
    }
  }

  explore(0);
  return result;
}
