from heapq import heappush, heappushpop


class MedianFinder:
    def __init__(self):
        self.low, self.high = [], []

    def add_num(self, num):
        if len(self.low) == len(self.high):
            heappush(self.low, -heappushpop(self.high, num))
        else:
            heappush(self.high, -heappushpop(self.low, -num))

    def find_median(self):
        if len(self.low) > len(self.high):
            return -self.low[0]
        return (self.high[0] - self.low[0]) / 2
