from collections import Counter


def check_inclusion(s, p):
    k = len(p)
    missing = Counter(p)
    for right, char in enumerate(s):
        missing[char] -= 1
        if right >= k:
            missing[s[right - k]] += 1
        if right >= k - 1 and not any(missing.values()):
            return True
    return False
