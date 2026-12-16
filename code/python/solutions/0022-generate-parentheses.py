def generate_parentheses(n):
    result, path = [], []

    def explore(opened, closed):
        if closed == n:
            result.append("".join(path))
            return
        if opened < n:
            path.append("(")
            explore(opened + 1, closed)
            path.pop()
        if closed < opened:
            path.append(")")
            explore(opened, closed + 1)
            path.pop()

    explore(0, 0)
    return result
