class NumArray {
  private nums: number[];
  private tree: number[];

  constructor(nums: number[]) {
    this.nums = nums.map(() => 0);
    this.tree = [0, ...this.nums];
    for (const [i, x] of nums.entries()) this.update(i, x);
  }

  update(index: number, value: number): void {
    const change = value - this.nums[index];
    this.nums[index] = value;
    for (let i = index + 1; i < this.tree.length; i += i & -i) this.tree[i] += change;
  }

  sumRange(left: number, right: number): number {
    return this.prefix(right + 1) - this.prefix(left);
  }

  private prefix(end: number): number {
    let total = 0;
    for (let i = end; i > 0; i -= i & -i) total += this.tree[i];
    return total;
  }
}
