def combination_sum(candidates, target):
    result, path = [], []

    def explore(start, left):
        if left == 0:
            result.append(path[:])
        for i in range(start, len(candidates)):
            if candidates[i] > left:
                continue
            path.append(candidates[i])
            explore(i, left - candidates[i])
            path.pop()

    explore(0, target)
    return result
