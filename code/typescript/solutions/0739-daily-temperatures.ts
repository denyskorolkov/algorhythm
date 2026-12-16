function dailyTemperatures(temperatures: number[]): number[] {
  const answer = temperatures.map(() => 0);
  const waiting: number[] = [];
  for (const [i, t] of temperatures.entries()) {
    while (waiting.length && temperatures[waiting.at(-1)!] < t) {
      const j = waiting.pop()!;
      answer[j] = i - j;
    }
    waiting.push(i);
  }
  return answer;
}
