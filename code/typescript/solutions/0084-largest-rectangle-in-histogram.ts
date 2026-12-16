function largestRectangleArea(heights: number[]): number {
  const waiting: number[] = [];
  let best = 0;
  for (const [i, height] of [...heights, 0].entries()) {
    while (waiting.length && heights[waiting.at(-1)!] >= height) {
      const h = heights[waiting.pop()!];
      const left = waiting.length ? waiting.at(-1)! + 1 : 0;
      best = Math.max(best, h * (i - left));
    }
    waiting.push(i);
  }
  return best;
}
