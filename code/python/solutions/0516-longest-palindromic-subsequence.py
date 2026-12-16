from functools import cache


def longest_palindrome_subseq(s):
    @cache
    def best(left, right):
        if left >= right:
            return int(left == right)
        if s[left] == s[right]:
            return 2 + best(left + 1, right - 1)
        return max(best(left + 1, right), best(left, right - 1))

    return best(0, len(s) - 1)
