def length_of_longest_substring(s):
    last = {}
    left = best = 0
    for right, char in enumerate(s):
        if last.get(char, -1) >= left:
            left = last[char] + 1
        last[char] = right
        best = max(best, right - left + 1)
    return best
