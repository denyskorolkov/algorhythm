function checkInclusion(s: string, p: string): boolean {
  const missing = new Map<string, number>();
  for (const c of p) missing.set(c, (missing.get(c) ?? 0) + 1);
  let left = 0;
  for (let right = 0; right < s.length; right++) {
    missing.set(s[right], (missing.get(s[right]) ?? 0) - 1);
    while (missing.get(s[right])! < 0) {
      missing.set(s[left], missing.get(s[left])! + 1);
      left++;
    }
    if (right - left + 1 === p.length) return true;
  }
  return false;
}
