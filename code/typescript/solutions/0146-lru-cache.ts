class LRUCache {
  private capacity: number;
  private order = new Map<number, number>();

  constructor(capacity: number) {
    this.capacity = capacity;
  }

  get(key: number): number {
    const value = this.order.get(key);
    if (value === undefined) return -1;
    this.order.delete(key);
    this.order.set(key, value);
    return value;
  }

  put(key: number, value: number): void {
    this.order.delete(key);
    this.order.set(key, value);
    if (this.order.size > this.capacity) {
      const [oldest] = this.order.keys();
      this.order.delete(oldest);
    }
  }
}
