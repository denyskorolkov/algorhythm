function subsets(nums: number[]): number[][] {
  const result: number[][] = [], path: number[] = [];

  function explore(start: number): void {
    result.push([...path]);
    for (let i = start; i < nums.length; i++) {
      path.push(nums[i]);
      explore(i + 1);
      path.pop();
    }
  }

  explore(0);
  return result;
}
