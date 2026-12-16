class NumArray {
  private prefix = [0];

  constructor(nums: number[]) {
    for (const [i, x] of nums.entries()) this.prefix.push(this.prefix[i] + x);
  }

  sumRange(left: number, right: number): number {
    return this.prefix[right + 1] - this.prefix[left];
  }
}
