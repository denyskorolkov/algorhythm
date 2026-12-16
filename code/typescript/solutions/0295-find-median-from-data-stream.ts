class MedianFinder {
  private low = new PriorityQueue<number>((a, b) => b - a);
  private high = new PriorityQueue<number>((a, b) => a - b);

  addNum(num: number): void {
    if (this.low.size() === this.high.size()) {
      this.high.enqueue(num);
      this.low.enqueue(this.high.dequeue()!);
    } else {
      this.low.enqueue(num);
      this.high.enqueue(this.low.dequeue()!);
    }
  }

  findMedian(): number {
    if (this.low.size() > this.high.size()) return this.low.front()!;
    return (this.low.front()! + this.high.front()!) / 2;
  }
}
