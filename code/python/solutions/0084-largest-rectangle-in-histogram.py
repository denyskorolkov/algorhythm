def largest_rectangle_area(heights):
    waiting = []
    best = 0
    for i, height in enumerate(heights + [0]):
        while waiting and heights[waiting[-1]] >= height:
            h = heights[waiting.pop()]
            left = waiting[-1] + 1 if waiting else 0
            best = max(best, h * (i - left))
        waiting.append(i)
    return best
