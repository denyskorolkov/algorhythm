function totalFruit(fruits: number[]): number {
  const inside = new Map<number, number>();
  let left = 0, best = 0;
  for (const [right, fruit] of fruits.entries()) {
    inside.set(fruit, (inside.get(fruit) ?? 0) + 1);
    while (inside.size > 2) {
      const rest = inside.get(fruits[left])! - 1;
      if (rest) inside.set(fruits[left], rest);
      else inside.delete(fruits[left]);
      left++;
    }
    best = Math.max(best, right - left + 1);
  }
  return best;
}
