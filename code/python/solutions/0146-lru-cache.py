from collections import OrderedDict


class LRUCache:
    def __init__(self, capacity):
        self.capacity = capacity
        self.order = OrderedDict()

    def get(self, key):
        if key not in self.order:
            return -1
        self.order.move_to_end(key)
        return self.order[key]

    def put(self, key, value):
        self.order[key] = value
        self.order.move_to_end(key)
        if len(self.order) > self.capacity:
            self.order.popitem(last=False)
