from math import ceil


def min_eating_speed(piles, h):
    lo, hi = 1, max(piles)
    while lo < hi:
        speed = (lo + hi) // 2
        if sum(ceil(pile / speed) for pile in piles) <= h:
            hi = speed
        else:
            lo = speed + 1
    return lo
