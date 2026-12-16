function combinationSum(candidates: number[], target: number): number[][] {
  const result: number[][] = [], path: number[] = [];

  function explore(start: number, left: number): void {
    if (left === 0) result.push([...path]);
    for (let i = start; i < candidates.length; i++) {
      if (candidates[i] <= left) {
        path.push(candidates[i]);
        explore(i, left - candidates[i]);
        path.pop();
      }
    }
  }

  explore(0, target);
  return result;
}
