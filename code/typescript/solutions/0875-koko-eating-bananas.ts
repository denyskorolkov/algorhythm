function minEatingSpeed(piles: number[], h: number): number {
  const hours = (speed: number) => piles.reduce((sum, pile) => sum + Math.ceil(pile / speed), 0);
  let lo = 1, hi = Math.max(...piles);
  while (lo < hi) {
    const speed = Math.floor((lo + hi) / 2);
    if (hours(speed) <= h) hi = speed;
    else lo = speed + 1;
  }
  return lo;
}
