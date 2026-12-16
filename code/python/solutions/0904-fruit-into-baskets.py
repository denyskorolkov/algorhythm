def total_fruit(fruits):
    inside = {}
    left = best = 0
    for right, fruit in enumerate(fruits):
        inside[fruit] = inside.get(fruit, 0) + 1
        while len(inside) > 2:
            inside[fruits[left]] -= 1
            if not inside[fruits[left]]:
                del inside[fruits[left]]
            left += 1
        best = max(best, right - left + 1)
    return best
